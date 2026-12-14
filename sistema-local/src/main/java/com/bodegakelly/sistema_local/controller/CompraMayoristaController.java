package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.CompraMayoristaRequest;
import com.bodegakelly.sistema_local.dto.CompraMayoristaResponse;
import com.bodegakelly.sistema_local.service.CompraMayoristaService;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/compras-mayoristas")
@RequiredArgsConstructor
public class CompraMayoristaController {

    private final CompraMayoristaService compraMayoristaService;
    private final SseService sseService;

    @GetMapping
    public List<CompraMayoristaResponse> listar() {
        return compraMayoristaService.listar();
    }

    @PostMapping
    public ResponseEntity<CompraMayoristaResponse> registrar(@RequestBody CompraMayoristaRequest request) {
        CompraMayoristaResponse creada = compraMayoristaService.registrar(request);
        sseService.notificar("compras");
        sseService.notificar("productos");
        return ResponseEntity.status(HttpStatus.CREATED).body(creada);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> eliminar(@PathVariable Long id) {
        compraMayoristaService.eliminar(id);
        sseService.notificar("compras");
        return ResponseEntity.noContent().build();
    }
}