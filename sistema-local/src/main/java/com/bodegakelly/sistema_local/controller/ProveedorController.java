package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.ProveedorRequest;
import com.bodegakelly.sistema_local.model.Proveedor;
import com.bodegakelly.sistema_local.service.ProveedorService;
import com.bodegakelly.sistema_local.service.SseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/proveedores")
@RequiredArgsConstructor
public class ProveedorController {

    private final ProveedorService proveedorService;
    private final SseService sseService;

    @GetMapping
    public List<Proveedor> listar() {
        return proveedorService.listarActivos();
    }

    @PostMapping
    public ResponseEntity<?> crear(@Valid @RequestBody ProveedorRequest request) {
        try {
            Proveedor creado = proveedorService.crear(request);
            sseService.notificar("compras");
            return ResponseEntity.status(HttpStatus.CREATED).body(creado);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> actualizar(@PathVariable Long id, @Valid @RequestBody ProveedorRequest request) {
        try {
            Proveedor actualizado = proveedorService.actualizar(id, request);
            sseService.notificar("compras");
            return ResponseEntity.ok(actualizado);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(@PathVariable Long id) {
        try {
            proveedorService.eliminar(id);
            sseService.notificar("compras");
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}