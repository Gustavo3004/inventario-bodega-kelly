package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.BoletaLecturaDTO;
import com.bodegakelly.sistema_local.model.ProductoVariante;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
@lombok.extern.slf4j.Slf4j
public class GeminiBoletaService {

    private static final Set<String> TIPOS_PERMITIDOS = Set.of(
            "image/jpeg", "image/png", "image/webp", "application/pdf"
    );
    private static final long MAX_BYTES = 10L * 1024 * 1024; // 10 MB

    private final ProductoVarianteRepository productoRepository;
    private final ObjectMapper objectMapper;

    @Value("${app.gemini.api-key:}")
    private String apiKey;

    @Value("${app.gemini.model:gemini-3.5-flash-lite}")
    private String model;

    public BoletaLecturaDTO leerBoleta(MultipartFile archivo) {
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("Falta configurar GEMINI_API_KEY en el servidor.");
        }
        if (archivo == null || archivo.isEmpty()) {
            throw new IllegalArgumentException("Debes adjuntar una foto o archivo de la boleta.");
        }
        if (archivo.getSize() > MAX_BYTES) {
            throw new IllegalArgumentException("El archivo supera el límite permitido de 10 MB.");
        }

        String contentType = archivo.getContentType();
        if (contentType == null || !TIPOS_PERMITIDOS.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Formato no soportado. Usa JPG, PNG, WEBP o PDF.");
        }

        String base64Data;
        try {
            base64Data = Base64.getEncoder().encodeToString(archivo.getBytes());
        } catch (IOException e) {
            throw new IllegalStateException("No se pudo leer el archivo subido.", e);
        }

        String prompt = """
                Eres un asistente para una bodega en Perú. Analiza esta boleta o comprobante de compra mayorista (puede ser impreso, foto o manuscrito simple con pocos datos).
                Devuelve ÚNICAMENTE un JSON válido con esta estructura exacta:
                {
                  "tipoDocumento": "BOLETA | FACTURA | NOTA_CREDITO | GUIA | DESCONOCIDO",
                  "proveedorNombre": "string o null",
                  "numeroComprobante": "string o null",
                  "fechaEmision": "YYYY-MM-DD o null",
                  "moneda": "PEN",
                  "totalBoleta": number o null,
                  "items": [
                    {
                      "descripcionBoleta": "string",
                      "productoSugeridoId": number o null,
                      "cantidadPresentacion": number,
                      "presentacion": "UNIDAD | PAQUETE | CAJA | DOCENA | PLANCHA",
                      "unidadesPorPresentacion": number,
                      "costoPresentacion": number,
                      "costoUnitarioEstimado": number,
                      "subtotalLinea": number
                    }
                  ]
                }
                Reglas:
                - Si la boleta indica explícitamente que la compra es por paquete/caja/docena/plancha (ej. "X12", "CAJA", "DOCENA"), indica unidadesPorPresentacion y presentacion acorde.
                - Si la boleta indica explícitamente que es una unidad suelta (sin ninguna mención de empaque múltiple y el precio es coherente con una unidad), usa unidadesPorPresentacion = 1 y presentacion = "UNIDAD".
                - OJO: muchas boletas mayoristas no aclaran si el "1" de la cantidad es 1 unidad suelta o 1 caja/display completo (ej. una caja de helados o golosinas). Si no hay ninguna pista textual de cuántas unidades trae esa línea y el precio parece demasiado alto para una sola unidad del producto, deja unidadesPorPresentacion en null en vez de asumir 1 — el sistema completará ese dato usando el tamaño de empaque ya conocido del producto en el catálogo.
                - Si un dato no es legible o no aparece en la boleta rudimentaria, usa null sin inventar.
                - subtotalLinea es el importe realmente cobrado en esa línea, ya con descuentos. Si salió gratis, usa 0.
                - totalBoleta es el total final impreso en la boleta.
                - productoSugeridoId: el id del CATÁLOGO que sea la misma marca, sabor y tamaño. Las boletas abrevian
                  (ejemplo: "KR 1.700 LT KOLITA X 6 UND" es la bebida Kolita de 1.7L; 0.625 ML significa 625 ml).
                  "X 6 UND" indica unidadesPorPresentacion = 6. Si no estás seguro o el tamaño no coincide, usa null.
                - No agregues texto fuera del JSON.
                """;

        String catalogo = productoRepository.findByActivoTrue().stream()
                .map(p -> p.getId() + "|" + p.getNombre())
                .collect(java.util.stream.Collectors.joining("\n"));

        Map<String, Object> body = Map.of(
                "contents", List.of(
                        Map.of(
                                "parts", List.of(
                                        Map.of(
                                                "inlineData", Map.of(
                                                        "mimeType", contentType,
                                                        "data", base64Data
                                                )
                                        ),
                                        Map.of("text", prompt + "\nCATÁLOGO (id|nombre):\n" + catalogo)
                                )
                        )
                ),
                "generationConfig", Map.of(
                        "responseMimeType", "application/json",
                        "temperature", 0.1
                )
        );

        String url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent";

        String rawResponse;
        try {
            var fabrica = new org.springframework.http.client.SimpleClientHttpRequestFactory();
            fabrica.setConnectTimeout(java.time.Duration.ofSeconds(10));
            fabrica.setReadTimeout(java.time.Duration.ofSeconds(60));
            RestClient client = RestClient.builder().requestFactory(fabrica).build();
            rawResponse = client.post()
                    .uri(url)
                    .header("x-goog-api-key", apiKey.trim())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
        } catch (RestClientResponseException e) {
            int codigo = e.getStatusCode().value();
            log.warn("Gemini respondió {}: {}", codigo, e.getResponseBodyAsString());
            throw new IllegalStateException(
                    codigo == 429
                            ? "La IA alcanzó su límite de uso. Espera un momento e inténtalo otra vez."
                            : "La IA no pudo leer la boleta (error " + codigo + "). Inténtalo otra vez.", e
            );
        } catch (org.springframework.web.client.RestClientException e) {
            log.warn("No se pudo conectar con Gemini: {}", e.getMessage());
            throw new IllegalStateException("La IA no respondió. Revisa el internet e inténtalo otra vez.", e);
        }

        BoletaLecturaDTO resultado = parsearRespuestaGemini(rawResponse);
        completarCalculosYSugerencias(resultado);
        return resultado;
    }

    private BoletaLecturaDTO parsearRespuestaGemini(String rawResponse) {
        try {
            JsonNode root = objectMapper.readTree(rawResponse);
            JsonNode textNode = root.path("candidates")
                    .path(0)
                    .path("content")
                    .path("parts")
                    .path(0)
                    .path("text");

            if (textNode.isMissingNode() || textNode.asText().isBlank()) {
                throw new IllegalStateException("Gemini no devolvió contenido legible para la boleta.");
            }

            String jsonLimpio = textNode.asText().trim();
            if (jsonLimpio.startsWith("```")) {
                jsonLimpio = jsonLimpio.replaceAll("^```[a-zA-Z]*\\s*", "").replaceAll("\\s*```$", "").trim();
            }

            return objectMapper.readValue(jsonLimpio, BoletaLecturaDTO.class);
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo interpretar la respuesta estructurada de Gemini.", e);
        }
    }

    private void completarCalculosYSugerencias(BoletaLecturaDTO dto) {
        if (dto.getTipoDocumento() == null || dto.getTipoDocumento().isBlank()) {
            dto.setTipoDocumento("DESCONOCIDO");
        }
        if (dto.getMoneda() == null || dto.getMoneda().isBlank()) {
            dto.setMoneda("PEN");
        }
        if (dto.getItems() == null) return;

        List<ProductoVariante> activos = productoRepository.findByActivoTrue();

        for (BoletaLecturaDTO.ItemBoletaLeidoDTO item : dto.getItems()) {
            int cantPres = (item.getCantidadPresentacion() != null && item.getCantidadPresentacion().compareTo(BigDecimal.ZERO) > 0)
                    ? item.getCantidadPresentacion().max(BigDecimal.ONE).intValue()
                    : 1;

            ProductoVariante match = activos.stream()
                    .filter(p -> p.getId().equals(item.getProductoSugeridoId()))
                    .filter(p -> compartenPalabra(item.getDescripcionBoleta(), p.getNombre()))
                    .findFirst()
                    .orElse(null);
            item.setProductoSugeridoId(match != null ? match.getId() : null);
            item.setProductoSugeridoNombre(match != null ? match.getNombre() : null);

            int unidPorPres;
            if (item.getUnidadesPorPresentacion() != null && item.getUnidadesPorPresentacion() > 0) {
                unidPorPres = item.getUnidadesPorPresentacion();
            } else if (match != null && match.getUnidadesPaquete() != null && match.getUnidadesPaquete() > 1) {
                unidPorPres = match.getUnidadesPaquete();
            } else {
                unidPorPres = 1;
            }

            item.setUnidadesPorPresentacion(unidPorPres);
            if (item.getPresentacion() == null || item.getPresentacion().isBlank()) {
                item.setPresentacion(unidPorPres > 1 ? "PAQUETE" : "UNIDAD");
            }

            if (item.getCostoPresentacion() != null && item.getCostoPresentacion().compareTo(BigDecimal.ZERO) > 0) {
                if (item.getCostoUnitarioEstimado() == null) {
                    BigDecimal costoUnit = item.getCostoPresentacion()
                            .divide(BigDecimal.valueOf(unidPorPres), 4, RoundingMode.HALF_UP);
                    item.setCostoUnitarioEstimado(costoUnit);
                }
                if (item.getSubtotalLinea() == null) {
                    item.setSubtotalLinea(
                            item.getCostoPresentacion().multiply(BigDecimal.valueOf(cantPres)).setScale(2, RoundingMode.HALF_UP)
                    );
                }
            }
        }
    }

    private boolean compartenPalabra(String descripcion, String nombre) {
        var palabras = new java.util.HashSet<>(palabras(descripcion));
        palabras.retainAll(palabras(nombre));
        return !palabras.isEmpty();
    }

    private java.util.List<String> palabras(String texto) {
        if (texto == null) return java.util.List.of();
        String limpio = java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT);
        return java.util.Arrays.stream(limpio.split("[^a-z]+"))
                .filter(p -> p.length() >= 3 && !java.util.Set.of("und", "con", "sin", "sabor", "bol", "pack").contains(p))
                .toList();
    }
}
