package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.AbonoFiadoDTO;
import com.bodegakelly.sistema_local.dto.RegistroFiadoDTO;
import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.service.FiadoService;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/fiados")
@RequiredArgsConstructor
public class FiadoController {

    private final FiadoService fiadoService;
    private final SseService sseService;

    @GetMapping("/clientes")
    public List<ClienteFiado> listarClientes() {
        return fiadoService.listarClientesActivos();
    }

    // Por cliente con deuda: desde cuándo no paga.
    @GetMapping("/sin-pagar-desde")
    public Map<Long, LocalDateTime> sinPagarDesde() {
        return fiadoService.sinPagarDesde();
    }

    @GetMapping("/hoy")
    public List<FiadoService.MovimientoDelDia> movimientosDeHoy() {
        return fiadoService.movimientosDeHoy();
    }

    @PostMapping("/clientes")
    public ResponseEntity<?> crearCliente(@RequestBody ClienteFiado cliente) {
        try {
            ClienteFiado guardado = fiadoService.crearCliente(cliente);
            sseService.notificar("fiados");
            return ResponseEntity.ok(guardado);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PutMapping("/clientes/{id}")
    public ResponseEntity<?> actualizarCliente(@PathVariable Long id, @RequestBody ClienteFiado datos) {
        try {
            return fiadoService.actualizarCliente(id, datos)
                    .map(actualizado -> {
                        sseService.notificar("fiados");
                        return ResponseEntity.ok((Object) actualizado);
                    })
                    .orElseGet(() -> ResponseEntity.notFound().build());
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @DeleteMapping("/clientes/{id}")
    public ResponseEntity<?> eliminarCliente(@PathVariable Long id) {
        try {
            return fiadoService.eliminarCliente(id)
                    .map(v -> {
                        sseService.notificar("fiados");
                        return ResponseEntity.ok().build();
                    })
                    .orElseGet(() -> ResponseEntity.notFound().build());
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @GetMapping("/clientes/{id}/movimientos")
    public Object listarMovimientos(@PathVariable Long id) {
        return fiadoService.listarMovimientos(id);
    }

    @PostMapping("/registrar")
    public ResponseEntity<?> registrarFiado(@RequestBody RegistroFiadoDTO dto) {
        try {
            ClienteFiado actualizado = fiadoService.registrarFiadoDirecto(dto);
            sseService.notificar("fiados");
            return ResponseEntity.ok(actualizado);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PostMapping("/abonar")
    public ResponseEntity<?> registrarAbono(@RequestBody AbonoFiadoDTO dto) {
        try {
            ClienteFiado actualizado = fiadoService.registrarAbono(dto);
            sseService.notificar("fiados");
            return ResponseEntity.ok(actualizado);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @DeleteMapping("/movimientos/{movimientoId}")
    public ResponseEntity<?> eliminarMovimiento(@PathVariable Long movimientoId) {
        try {
            fiadoService.eliminarMovimiento(movimientoId);
            sseService.notificar("fiados");
            return ResponseEntity.ok().build();
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}