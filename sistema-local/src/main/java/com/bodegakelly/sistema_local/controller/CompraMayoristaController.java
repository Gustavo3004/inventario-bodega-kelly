package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.BoletaLecturaDTO;
import com.bodegakelly.sistema_local.dto.CompraMayoristaRequest;
import com.bodegakelly.sistema_local.dto.CompraMayoristaResponse;
import com.bodegakelly.sistema_local.service.CompraMayoristaService;
import com.bodegakelly.sistema_local.service.GeminiBoletaService;
import com.bodegakelly.sistema_local.service.SseService;
import com.bodegakelly.sistema_local.security.BoletaScanRateLimiter;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.security.core.Authentication;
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
    private final com.bodegakelly.sistema_local.service.BoletaArchivoService boletaArchivoService;
    private final BoletaScanRateLimiter boletaScanRateLimiter;

    @PostMapping(value = "/boleta-archivo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> subirBoleta(@RequestParam("archivo") MultipartFile archivo) {
        try {
            return ResponseEntity.ok(Map.of("nombre", boletaArchivoService.guardar(archivo)));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/boleta-archivo/{nombre}")
    public ResponseEntity<org.springframework.core.io.Resource> verBoleta(@PathVariable String nombre) {
        java.nio.file.Path ruta = boletaArchivoService.buscar(nombre);
        if (ruta == null) return ResponseEntity.notFound().build();
        var recurso = new org.springframework.core.io.FileSystemResource(ruta);
        return ResponseEntity.ok()
                .contentType(org.springframework.http.MediaTypeFactory.getMediaType(recurso)
                        .orElse(MediaType.APPLICATION_OCTET_STREAM))
                .body(recurso);
    }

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
    public ResponseEntity<?> leerBoleta(@RequestParam("archivo") MultipartFile archivo, Authentication authentication) {
        String usuario = authentication != null ? authentication.getName() : "anonimo";
        if (!boletaScanRateLimiter.permitido(usuario)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("message", "Demasiadas lecturas de boleta seguidas. Espera unos minutos e inténtalo otra vez."));
        }
        try {
            BoletaLecturaDTO lectura = geminiBoletaService.leerBoleta(archivo);
            return ResponseEntity.ok(lectura);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}