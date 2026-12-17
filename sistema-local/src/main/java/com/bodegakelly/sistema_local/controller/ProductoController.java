package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.Producto;
import com.bodegakelly.sistema_local.repository.ProductoRepository;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/productos")
@RequiredArgsConstructor
public class ProductoController {

    private final ProductoRepository productoRepository;
    private final SseService sseService;

    @GetMapping
    public List<Producto> listarTodos() {
        return productoRepository.findByActivoTrue();
    }

    @GetMapping("/todos")
    public List<Producto> listarAbsolutamenteTodos() {
        return productoRepository.findAll();
    }

    @GetMapping("/activos")
    public List<Producto> listarActivos() {
        return productoRepository.findByActivoTrue();
    }

    @GetMapping("/stock-bajo")
    public List<Producto> listarStockBajo() {
        return productoRepository.findProductosConStockBajo();
    }

    @GetMapping("/{id}")
    public ResponseEntity<Producto> obtenerPorId(@PathVariable Long id) {
        return productoRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<Producto> crear(@RequestBody Producto producto) {
        if (hayNegativos(producto.getPrecioVentaActual(), producto.getCostoCompraActual(),
                producto.getCostoPaquete(), producto.getStockActual(), producto.getStockMinimo())) {
            return ResponseEntity.badRequest().build();
        }
        producto.setId(null);
        if (producto.getActivo() == null) {
            producto.setActivo(true);
        }
        producto.setFechaActualizacion(LocalDateTime.now());
        Producto guardado = productoRepository.save(producto);
        sseService.notificar("productos");
        return ResponseEntity.ok(guardado);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Producto> actualizar(@PathVariable Long id, @RequestBody Producto detalles) {
        if (hayNegativos(detalles.getPrecioVentaActual(), detalles.getCostoCompraActual(),
                detalles.getCostoPaquete(), detalles.getStockActual(), detalles.getStockMinimo())) {
            return ResponseEntity.badRequest().build();
        }
        return productoRepository.findById(id).map(producto -> {
            if (detalles.getNombre() != null && !detalles.getNombre().isBlank()) {
                producto.setNombre(detalles.getNombre().trim());
            }
            if (detalles.getCodigoBarras() != null) {
                producto.setCodigoBarras(detalles.getCodigoBarras());
            }
            if (detalles.getCategoria() != null) {
                producto.setCategoria(detalles.getCategoria());
            }
            if (detalles.getUnidadMedida() != null) {
                producto.setUnidadMedida(detalles.getUnidadMedida());
            }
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
            Producto actualizado = productoRepository.save(producto);
            sseService.notificar("productos");
            return ResponseEntity.ok(actualizado);
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/{id}/precio-stock")
    public ResponseEntity<Producto> actualizarPrecioYStock(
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
            Producto actualizado = productoRepository.save(producto);
            sseService.notificar("productos");
            return ResponseEntity.ok(actualizado);
        }).orElse(ResponseEntity.notFound().build());
    }

    private static boolean hayNegativos(BigDecimal... valores) {
        for (BigDecimal valor : valores) {
            if (valor != null && valor.signum() < 0) return true;
        }
        return false;
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        return productoRepository.findById(id).map(producto -> {
            producto.setActivo(false);
            producto.setFechaActualizacion(LocalDateTime.now());
            productoRepository.save(producto);
            sseService.notificar("productos");
            return ResponseEntity.noContent().<Void>build();
        }).orElse(ResponseEntity.notFound().build());
    }
}