package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.ProductoVariante;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/productos")
@RequiredArgsConstructor
public class ProductoController {

    private final ProductoVarianteRepository productoRepository;
    private final SseService sseService;
    private final UsuarioActualHelper usuarioActualHelper;

    @GetMapping
    public List<ProductoVariante> listarTodos() {
        return ocultarCostoSiVisor(productoRepository.findByActivoTrue());
    }

    @GetMapping("/todos")
    public List<ProductoVariante> listarAbsolutamenteTodos() {
        return ocultarCostoSiVisor(productoRepository.findAll());
    }

    @GetMapping("/activos")
    public List<ProductoVariante> listarActivos() {
        return ocultarCostoSiVisor(productoRepository.findByActivoTrue());
    }

    @GetMapping("/stock-bajo")
    public List<ProductoVariante> listarStockBajo() {
        return ocultarCostoSiVisor(productoRepository.findProductosConStockBajo());
    }

    @GetMapping("/{id}")
    public ResponseEntity<ProductoVariante> obtenerPorId(@PathVariable Long id) {
        return productoRepository.findById(id)
                .map(this::ocultarCostoSiVisor)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    private boolean esVisor() {
        return "VISOR".equals(usuarioActualHelper.obtenerRolRegistrador());
    }

    private ProductoVariante ocultarCostoSiVisor(ProductoVariante p) {
        if (p == null || !esVisor()) return p;
        ProductoVariante copia = new ProductoVariante();
        copia.setId(p.getId());
        copia.setNombre(p.getNombre());
        copia.setCodigoBarras(p.getCodigoBarras());
        copia.setImagenUrl(p.getImagenUrl());
        copia.setCategoria(p.getCategoria());
        copia.setMarca(p.getMarca());
        copia.setProducto(p.getProducto());
        copia.setCantidadGramaje(p.getCantidadGramaje());
        copia.setUnidadGramaje(p.getUnidadGramaje());
        copia.setUnidadMedida(p.getUnidadMedida());
        copia.setUnidadesPaquete(p.getUnidadesPaquete());
        copia.setPrecioVentaActual(p.getPrecioVentaActual());
        copia.setStockActual(p.getStockActual());
        copia.setStockMinimo(p.getStockMinimo());
        copia.setActivo(p.getActivo());
        copia.setFechaActualizacion(p.getFechaActualizacion());
        return copia;
    }

    private List<ProductoVariante> ocultarCostoSiVisor(List<ProductoVariante> lista) {
        if (!esVisor()) return lista;
        return lista.stream().map(this::ocultarCostoSiVisor).toList();
    }

    @PostMapping
    public ResponseEntity<?> crear(@RequestBody ProductoVariante producto) {
        String camposNegativos = camposNegativos(producto.getPrecioVentaActual(), producto.getCostoCompraActual(),
                producto.getCostoPaquete(), producto.getPrecioVentaPaquete(), producto.getStockActual(),
                producto.getStockMinimo(), producto.getCantidadGramaje());
        if (!camposNegativos.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Estos valores no pueden ser negativos: " + camposNegativos + "."));
        }
        producto.setId(null);
        if (producto.getActivo() == null) {
            producto.setActivo(true);
        }
        producto.setFechaActualizacion(LocalDateTime.now());
        ProductoVariante guardado = productoRepository.save(producto);
        sseService.notificar("productos");
        return ResponseEntity.ok(guardado);
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> actualizar(@PathVariable Long id, @RequestBody ProductoVariante detalles) {
        String camposNegativos = camposNegativos(detalles.getPrecioVentaActual(), detalles.getCostoCompraActual(),
                detalles.getCostoPaquete(), detalles.getPrecioVentaPaquete(), detalles.getStockActual(),
                detalles.getStockMinimo(), detalles.getCantidadGramaje());
        if (!camposNegativos.isEmpty()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("message", "Estos valores no pueden ser negativos: " + camposNegativos + "."));
        }
        return productoRepository.findById(id).map(producto -> {
            // El nombre ahora SÍ se puede dejar vacío a propósito (cuando una
            // presentación no tiene nada propio más allá de su plantilla y su
            // volumen): igual que marca y código de barras, este endpoint
            // siempre recibe el objeto completo, así que un valor vacío aquí
            // significa "el usuario lo dejó vacío a propósito", no "no tocó
            // este campo".
            producto.setNombre(detalles.getNombre() != null ? detalles.getNombre().trim() : "");
            // Código de barras y marca son opcionales y SÍ se pueden dejar vacíos:
            // este endpoint siempre recibe el objeto completo desde el frontend (nunca
            // un parche parcial), así que un valor null aquí significa "el usuario lo
            // quitó", no "no se tocó este campo".
            producto.setCodigoBarras(detalles.getCodigoBarras());
            if (detalles.getCategoria() != null) {
                producto.setCategoria(detalles.getCategoria());
            }
            producto.setMarca(detalles.getMarca() != null && detalles.getMarca().getId() != null ? detalles.getMarca() : null);
            producto.setProducto(detalles.getProducto() != null && detalles.getProducto().getId() != null ? detalles.getProducto() : null);
            producto.setCantidadGramaje(detalles.getCantidadGramaje());
            producto.setUnidadGramaje(detalles.getUnidadGramaje());
            if (detalles.getUnidadMedida() != null) {
                producto.setUnidadMedida(detalles.getUnidadMedida());
            }
            if (detalles.getUnidadesPaquete() != null) {
                producto.setUnidadesPaquete(detalles.getUnidadesPaquete());
            }
            if (detalles.getCostoPaquete() != null) {
                producto.setCostoPaquete(detalles.getCostoPaquete());
            }
            
            producto.setPrecioVentaPaquete(detalles.getPrecioVentaPaquete());
            if (detalles.getCostoCompraActual() != null) {
                producto.setCostoCompraActual(detalles.getCostoCompraActual());
            }
            if (detalles.getPrecioVentaActual() != null) {
                producto.setPrecioVentaActual(detalles.getPrecioVentaActual());
            }
            if (detalles.getStockActual() != null) {
                producto.setStockActual(detalles.getStockActual());
            }
            if (detalles.getStockMinimo() != null) {
                producto.setStockMinimo(detalles.getStockMinimo());
            }
            if (detalles.getImagenUrl() != null) {
                producto.setImagenUrl(detalles.getImagenUrl());
            }
            if (detalles.getActivo() != null) {
                producto.setActivo(detalles.getActivo());
            }
            producto.setFechaActualizacion(LocalDateTime.now());
            ProductoVariante actualizado = productoRepository.save(producto);
            sseService.notificar("productos");
            return ResponseEntity.ok(actualizado);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/precio-stock")
    public ResponseEntity<ProductoVariante> actualizarPrecioYStock(
            @PathVariable Long id,
            @RequestBody Map<String, BigDecimal> datos) {
        if (hayNegativos(datos.values().toArray(BigDecimal[]::new))) {
            return ResponseEntity.badRequest().build();
        }
        return productoRepository.findById(id).map(producto -> {
            if (datos.containsKey("precioVentaActual") && datos.get("precioVentaActual") != null) {
                producto.setPrecioVentaActual(datos.get("precioVentaActual"));
            }
            if (datos.containsKey("costoCompraActual") && datos.get("costoCompraActual") != null) {
                producto.setCostoCompraActual(datos.get("costoCompraActual"));
            }
            if (datos.containsKey("stockActual") && datos.get("stockActual") != null) {
                producto.setStockActual(datos.get("stockActual"));
            }
            producto.setFechaActualizacion(LocalDateTime.now());
            ProductoVariante actualizado = productoRepository.save(producto);
            sseService.notificar("productos");
            return ResponseEntity.ok(actualizado);
        }).orElse(ResponseEntity.notFound().build());
    }


    private static boolean hayNegativos(BigDecimal... valores) {
        for (BigDecimal valor : valores) {
            if (valor != null && valor.signum() < 0) {
                return true;
            }
        }
        return false;
    }

    private static String camposNegativos(BigDecimal precioVenta, BigDecimal costo, BigDecimal costoPaquete,
            BigDecimal precioVentaPaquete, BigDecimal stock, BigDecimal stockMinimo, BigDecimal cantidadGramaje) {
        LinkedHashMap<String, BigDecimal> valores = new LinkedHashMap<>();
        valores.put("precio de venta", precioVenta);
        valores.put("costo", costo);
        valores.put("costo del paquete", costoPaquete);
        valores.put("precio de venta del paquete", precioVentaPaquete);
        valores.put("stock", stock);
        valores.put("stock mínimo", stockMinimo);
        valores.put("contenido (gramaje)", cantidadGramaje);
        return valores.entrySet().stream()
                .filter(e -> e.getValue() != null && e.getValue().signum() < 0)
                .map(Map.Entry::getKey)
                .collect(Collectors.joining(", "));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        return productoRepository.findById(id).map(producto -> {
            producto.setActivo(false);
            producto.setCodigoBarras(null);
            producto.setFechaActualizacion(LocalDateTime.now());
            productoRepository.save(producto);
            sseService.notificar("productos");
            return ResponseEntity.noContent().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }
}