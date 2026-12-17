package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.BoletaLecturaDTO;
import com.bodegakelly.sistema_local.dto.CompraMayoristaRequest;
import com.bodegakelly.sistema_local.dto.CompraMayoristaResponse;
import com.bodegakelly.sistema_local.service.CompraMayoristaService;
import com.bodegakelly.sistema_local.service.GeminiBoletaService;
import com.bodegakelly.sistema_local.service.SseService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/compras-mayoristas")
@RequiredArgsConstructor
public class CompraMayoristaController {

    private final CompraMayoristaService compraMayoristaService;
    private final GeminiBoletaService geminiBoletaService;
    private final SseService sseService;

    @GetMapping
    public List<CompraMayoristaResponse> listar() {
        return compraMayoristaService.listar();
    }

    @PostMapping
    public ResponseEntity<?> registrar(@Valid @RequestBody CompraMayoristaRequest request) {
        try {
            CompraMayoristaResponse creada = compraMayoristaService.registrar(request);
            sseService.notificar("compras");
            sseService.notificar("productos");
            return ResponseEntity.status(HttpStatus.CREATED).body(creada);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> eliminar(@PathVariable Long id) {
        try {
            compraMayoristaService.eliminar(id);
            sseService.notificar("compras");
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping(value = "/leer-boleta", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> leerBoleta(@RequestParam("archivo") MultipartFile archivo) {
        try {
            BoletaLecturaDTO lectura = geminiBoletaService.leerBoleta(archivo);
            return ResponseEntity.ok(lectura);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}