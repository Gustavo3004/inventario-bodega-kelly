package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

@RestController
@RequestMapping("/api/sse")
@RequiredArgsConstructor
public class SseController {

    private final SseService sseService;

    // EventSource no puede enviar el token: se pide antes un pase de un solo uso.
    private final Map<String, Instant> pases = new ConcurrentHashMap<>();

    @PostMapping("/ticket")
    public Map<String, String> pedirPase() {
        Instant ahora = Instant.now();
        pases.values().removeIf(vence -> vence.isBefore(ahora));
        String pase = UUID.randomUUID().toString();
        pases.put(pase, ahora.plusSeconds(30));
        return Map.of("ticket", pase);
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<SseEmitter> stream(@RequestParam(required = false) String ticket) {
        Instant vence = ticket == null ? null : pases.remove(ticket);
        if (vence == null || vence.isBefore(Instant.now())) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
        }
        return ResponseEntity.ok(sseService.suscribir());
    }
}
