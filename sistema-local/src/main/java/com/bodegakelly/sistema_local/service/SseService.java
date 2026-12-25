package com.bodegakelly.sistema_local.service;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class SseService {

    private static final int MAX_CONEXIONES = 100;
    private final List<SseEmitter> emitters = new CopyOnWriteArrayList<>();

    public SseEmitter suscribir() {
        SseEmitter emitter = new SseEmitter(0L);
        // El canal es público (EventSource no envía token): se limita para que nadie agote el servidor.
        while (emitters.size() >= MAX_CONEXIONES) {
            emitters.remove(0).complete();
        }
        emitters.add(emitter);

        emitter.onCompletion(() -> emitters.remove(emitter));
        emitter.onTimeout(() -> emitters.remove(emitter));
        emitter.onError(e -> emitters.remove(emitter));

        try {
            emitter.send(SseEmitter.event().name("conectado").data("ok"));
        } catch (Exception e) {
            emitters.remove(emitter);
        }

        return emitter;
    }

    public void notificar(String evento) {
        // Nunca debe reventar al que llama (ej. guardar un producto): un suscriptor
        // muerto (pestaña cerrada, red cortada) puede tirar cualquier excepción al
        // escribirle (IOException, IllegalStateException, AsyncRequestNotUsableException,
        // etc.), y eso no debe tumbar la operacion real que disparo el aviso.
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().name(evento).data("actualizado"));
            } catch (Exception e) {
                emitters.remove(emitter);
            }
        }
    }

    @Scheduled(fixedDelay = 25000)
    public void enviarHeartbeat() {
        for (SseEmitter emitter : emitters) {
            try {
                emitter.send(SseEmitter.event().name("ping").data("keepalive"));
            } catch (Exception e) {
                emitters.remove(emitter);
            }
        }
    }
}