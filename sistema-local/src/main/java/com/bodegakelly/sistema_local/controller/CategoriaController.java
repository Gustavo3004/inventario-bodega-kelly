package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.Categoria;
import com.bodegakelly.sistema_local.repository.CategoriaRepository;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/categorias")
@RequiredArgsConstructor
public class CategoriaController {

    private final CategoriaRepository categoriaRepository;
    private final ProductoVarianteRepository productoRepository;
    private final SseService sseService;

    @GetMapping
    public List<Categoria> listarTodas() {
        return categoriaRepository.findAll();
    }

    @PostMapping
    public ResponseEntity<Categoria> crear(@RequestBody Categoria categoria) {
        categoria.setId(null);
        Categoria guardada = categoriaRepository.save(categoria);
        sseService.notificar("categorias");
        return ResponseEntity.ok(guardada);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Categoria> actualizar(@PathVariable Long id, @RequestBody Categoria detalles) {
        return categoriaRepository.findById(id).map(cat -> {
            cat.setNombre(detalles.getNombre());
            cat.setCategoriaPadre(detalles.getCategoriaPadre());
            Categoria actualizada = categoriaRepository.save(cat);
            sseService.notificar("categorias");
            return ResponseEntity.ok(actualizada);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(@PathVariable Long id) {
        return categoriaRepository.findById(id).<ResponseEntity<?>>map(categoria -> {
            long enUso = productoRepository.countByCategoria(categoria);
            if (enUso > 0) {
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "No se puede eliminar: hay " + enUso + " producto(s) en esta categoría."));
            }
            categoriaRepository.deleteById(id);
            sseService.notificar("categorias");
            return ResponseEntity.noContent().build();
        }).orElse(ResponseEntity.notFound().build());
    }
}