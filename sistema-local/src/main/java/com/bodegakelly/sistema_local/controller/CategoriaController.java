package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.Categoria;
import com.bodegakelly.sistema_local.repository.CategoriaRepository;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/categorias")
@RequiredArgsConstructor
public class CategoriaController {

    private final CategoriaRepository categoriaRepository;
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
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        if (!categoriaRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        categoriaRepository.deleteById(id);
        sseService.notificar("categorias");
        return ResponseEntity.noContent().build();
    }
}