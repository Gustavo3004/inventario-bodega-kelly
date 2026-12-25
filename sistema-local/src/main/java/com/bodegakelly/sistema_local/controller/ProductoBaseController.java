package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.Marca;
import com.bodegakelly.sistema_local.model.ProductoBase;
import com.bodegakelly.sistema_local.repository.MarcaRepository;
import com.bodegakelly.sistema_local.repository.ProductoBaseRepository;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

// Plantillas de producto (ej. "Inca Kola"), para agrupar sus variantes
// (distintos tamaños/presentaciones). Mismo patrón que MarcaController.
@RestController
@RequestMapping("/api/productos-base")
@RequiredArgsConstructor
public class ProductoBaseController {

    private final ProductoBaseRepository productoBaseRepository;
    private final ProductoVarianteRepository productoVarianteRepository;
    private final MarcaRepository marcaRepository;
    private final SseService sseService;

    @GetMapping
    public List<ProductoBase> listarTodas() {
        return productoBaseRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<?> crear(@RequestBody ProductoBase body) {
        String nombreLimpio = body.getNombreBase() != null ? body.getNombreBase().trim() : "";
        if (nombreLimpio.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "El nombre de la plantilla es obligatorio."));
        }
        boolean yaExiste = productoBaseRepository.findAll().stream()
                .anyMatch(p -> p.getNombreBase().equalsIgnoreCase(nombreLimpio)
                        && marcasIguales(p.getMarca(), body.getMarca()));
        if (yaExiste) {
            return ResponseEntity.badRequest().body(Map.of("message", "Ya existe una plantilla con ese nombre para esa marca."));
        }
        body.setId(null);
        body.setNombreBase(nombreLimpio);
        if (body.getMarca() != null && body.getMarca().getId() != null) {
            Marca marca = marcaRepository.findById(body.getMarca().getId()).orElse(null);
            body.setMarca(marca);
        } else {
            body.setMarca(null);
        }
        ProductoBase guardada = productoBaseRepository.save(body);
        sseService.notificar("productos-base");
        return ResponseEntity.ok(guardada);
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> actualizar(@PathVariable Long id, @RequestBody ProductoBase detalles) {
        String nombreLimpio = detalles.getNombreBase() != null ? detalles.getNombreBase().trim() : "";
        if (nombreLimpio.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "El nombre de la plantilla es obligatorio."));
        }
        return productoBaseRepository.findById(id).<ResponseEntity<?>>map(base -> {
            boolean yaExiste = productoBaseRepository.findAll().stream()
                    .anyMatch(p -> !p.getId().equals(id) && p.getNombreBase().equalsIgnoreCase(nombreLimpio)
                            && marcasIguales(p.getMarca(), detalles.getMarca()));
            if (yaExiste) {
                return ResponseEntity.badRequest().body(Map.of("message", "Ya existe una plantilla con ese nombre para esa marca."));
            }
            base.setNombreBase(nombreLimpio);
            if (detalles.getMarca() != null && detalles.getMarca().getId() != null) {
                base.setMarca(marcaRepository.findById(detalles.getMarca().getId()).orElse(null));
            } else {
                base.setMarca(null);
            }
            ProductoBase actualizada = productoBaseRepository.save(base);
            sseService.notificar("productos-base");
            return ResponseEntity.ok(actualizada);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(@PathVariable Long id) {
        return productoBaseRepository.findById(id).<ResponseEntity<?>>map(base -> {
            long enUso = productoVarianteRepository.countByProducto(base);
            if (enUso > 0) {
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "No se puede eliminar: hay " + enUso + " producto(s) usando esta plantilla."));
            }
            productoBaseRepository.deleteById(id);
            sseService.notificar("productos-base");
            return ResponseEntity.noContent().build();
        }).orElse(ResponseEntity.notFound().build());
    }

    private static boolean marcasIguales(Marca a, Marca b) {
        Long idA = a != null ? a.getId() : null;
        Long idB = b != null ? b.getId() : null;
        return java.util.Objects.equals(idA, idB);
    }
}
