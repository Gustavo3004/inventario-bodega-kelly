package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.Marca;
import com.bodegakelly.sistema_local.repository.MarcaRepository;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/marcas")
@RequiredArgsConstructor
public class MarcaController {

    private final MarcaRepository marcaRepository;
    private final ProductoVarianteRepository productoRepository;
    private final SseService sseService;

    @GetMapping
    public List<Marca> listarTodas() {
        return marcaRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<?> crear(@RequestBody Marca marca) {
        String nombreLimpio = marca.getNombre() != null ? marca.getNombre().trim() : "";
        if (nombreLimpio.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "El nombre de la marca es obligatorio."));
        }
        boolean yaExiste = marcaRepository.findAll().stream()
                .anyMatch(m -> m.getNombre().equalsIgnoreCase(nombreLimpio));
        if (yaExiste) {
            return ResponseEntity.badRequest().body(Map.of("message", "Ya existe una marca con ese nombre."));
        }
        marca.setId(null);
        marca.setNombre(nombreLimpio);
        Marca guardada = marcaRepository.save(marca);
        sseService.notificar("marcas");
        return ResponseEntity.ok(guardada);
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> actualizar(@PathVariable Long id, @RequestBody Marca detalles) {
        String nombreLimpio = detalles.getNombre() != null ? detalles.getNombre().trim() : "";
        if (nombreLimpio.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "El nombre de la marca es obligatorio."));
        }
        return marcaRepository.findById(id).<ResponseEntity<?>>map(marca -> {
            boolean yaExiste = marcaRepository.findAll().stream()
                    .anyMatch(m -> !m.getId().equals(id) && m.getNombre().equalsIgnoreCase(nombreLimpio));
            if (yaExiste) {
                return ResponseEntity.badRequest().body(Map.of("message", "Ya existe una marca con ese nombre."));
            }
            marca.setNombre(nombreLimpio);
            Marca actualizada = marcaRepository.save(marca);
            sseService.notificar("marcas");
            return ResponseEntity.ok(actualizada);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(@PathVariable Long id) {
        return marcaRepository.findById(id).<ResponseEntity<?>>map(marca -> {
            long enUso = productoRepository.countByMarca(marca);
            if (enUso > 0) {
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "No se puede eliminar: hay " + enUso + " producto(s) con esta marca."));
            }
            marcaRepository.deleteById(id);
            sseService.notificar("marcas");
            return ResponseEntity.noContent().build();
        }).orElse(ResponseEntity.notFound().build());
    }
}
