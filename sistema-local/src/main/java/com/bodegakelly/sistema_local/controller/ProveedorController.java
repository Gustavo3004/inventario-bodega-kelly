package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.Proveedor;
import com.bodegakelly.sistema_local.service.ProveedorService;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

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
    public ResponseEntity<Proveedor> crear(@RequestBody Proveedor request) {
        Proveedor creado = proveedorService.crear(request);
        sseService.notificar("compras");
        return ResponseEntity.status(HttpStatus.CREATED).body(creado);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        proveedorService.eliminar(id);
        sseService.notificar("compras");
        return ResponseEntity.noContent().build();
    }
}