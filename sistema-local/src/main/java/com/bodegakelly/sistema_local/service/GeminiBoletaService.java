package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.BoletaLecturaDTO;
import com.bodegakelly.sistema_local.model.Producto;
import com.bodegakelly.sistema_local.repository.ProductoRepository;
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
import java.text.Normalizer;
import java.util.Base64;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class GeminiBoletaService {

    private static final Set<String> TIPOS_PERMITIDOS = Set.of(
            "image/jpeg", "image/png", "image/webp", "application/pdf"
    );
    private static final long MAX_BYTES = 10L * 1024 * 1024; // 10 MB

    private final ProductoRepository productoRepository;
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
                - Si la compra es por paquete/caja/docena/plancha, indica unidadesPorPresentacion y presentacion acorde; si es por unidad suelta, usa unidadesPorPresentacion = 1 y presentacion = "UNIDAD".
                - Si un dato no es legible o no aparece en la boleta rudimentaria, usa null sin inventar.
                - No agregues texto fuera del JSON.
                """;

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
                                        Map.of("text", prompt)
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
            RestClient client = RestClient.create();
            rawResponse = client.post()
                    .uri(url)
                    .header("x-goog-api-key", apiKey.trim())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
        } catch (RestClientResponseException e) {
            throw new IllegalStateException(
                    "Error de Gemini (" + e.getStatusCode().value() + "): " + e.getResponseBodyAsString(), e
            );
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

        List<Producto> activos = productoRepository.findByActivoTrue();

        for (BoletaLecturaDTO.ItemBoletaLeidoDTO item : dto.getItems()) {
            int cantPres = (item.getCantidadPresentacion() != null && item.getCantidadPresentacion().compareTo(BigDecimal.ZERO) > 0)
                    ? item.getCantidadPresentacion().max(BigDecimal.ONE).intValue()
                    : 1;
            int unidPorPres = (item.getUnidadesPorPresentacion() != null && item.getUnidadesPorPresentacion() > 0)
                    ? item.getUnidadesPorPresentacion()
                    : 1;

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

            Producto match = buscarMejorCoincidencia(item.getDescripcionBoleta(), activos);
            if (match != null) {
                item.setProductoSugeridoId(match.getId());
                item.setProductoSugeridoNombre(match.getNombre());
            }
        }
    }

    private Producto buscarMejorCoincidencia(String descripcion, List<Producto> productos) {
        String descNorm = normalizar(descripcion);
        if (descNorm.isBlank()) return null;

        Producto mejor = null;
        int mejorPuntaje = 0;

        for (Producto p : productos) {
            String prodNorm = normalizar(p.getNombre());
            if (prodNorm.isBlank()) continue;

            if (descNorm.contains(prodNorm) || prodNorm.contains(descNorm)) {
                int puntaje = prodNorm.length() + 10;
                if (puntaje > mejorPuntaje) {
                    mejorPuntaje = puntaje;
                    mejor = p;
                }
            } else {
                String[] tokens = prodNorm.split("\\s+");
                int coincidencias = 0;
                for (String t : tokens) {
                    if (t.length() >= 3 && descNorm.contains(t)) {
                        coincidencias++;
                    }
                }
                if (coincidencias >= 2 && coincidencias > mejorPuntaje) {
                    mejorPuntaje = coincidencias;
                    mejor = p;
                }
            }
        }
        return mejor;
    }

    private String normalizar(String s) {
        if (s == null) return "";
        return Normalizer.normalize(s, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9\\s]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }
}