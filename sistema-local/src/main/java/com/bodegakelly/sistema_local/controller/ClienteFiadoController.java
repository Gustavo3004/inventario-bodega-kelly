package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.model.MovimientoFiado;
import com.bodegakelly.sistema_local.repository.ClienteFiadoRepository;
import com.bodegakelly.sistema_local.repository.MovimientoFiadoRepository;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/clientes-fiado")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class ClienteFiadoController {

    private final ClienteFiadoRepository clienteRepo;
    private final MovimientoFiadoRepository movimientoRepo;
    private final SseService sseService;

    @GetMapping
    public List<ClienteFiado> listar() {
        return clienteRepo.findByActivoTrueOrderBySaldoActualDesc();
    }

    @PostMapping
    public ResponseEntity<?> crear(@RequestBody ClienteFiado cliente) {
        if (cliente.getNombre() == null || cliente.getNombre().trim().isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("message", "El nombre del cliente es obligatorio"));
        }
        cliente.setNombre(cliente.getNombre().trim());
        if (cliente.getSaldoActual() == null) {
            cliente.setSaldoActual(BigDecimal.ZERO);
        }
        if (cliente.getSaldoActual().compareTo(BigDecimal.ZERO) < 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "El saldo inicial no puede ser negativo"));
        }
        cliente.setActivo(true);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado guardado = clienteRepo.save(cliente);
        sseService.notificar("fiados");
        return ResponseEntity.ok(guardado);
    }

    @GetMapping("/{clienteId}/movimientos")
    public ResponseEntity<?> historial(@PathVariable Long clienteId) {
        if (!clienteRepo.existsById(clienteId)) {
            return ResponseEntity.notFound().build();
        }
        List<MovimientoFiado> movimientos = movimientoRepo.findByClienteIdOrderByFechaMovimientoDesc(clienteId);
        return ResponseEntity.ok(movimientos);
    }

    @PostMapping("/{clienteId}/cargos")
    @Transactional
    public ResponseEntity<?> registrarCargo(@PathVariable Long clienteId, @RequestBody Map<String, Object> body) {
        if (body == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "El cuerpo de la solicitud es obligatorio"));
        }

        ClienteFiado cliente = clienteRepo.findById(clienteId).orElse(null);
        if (cliente == null) {
            return ResponseEntity.notFound().build();
        }

        Object montoRaw = body.get("monto");
        if (montoRaw == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Debe indicar el monto del cargo"));
        }

        BigDecimal monto;
        try {
            monto = new BigDecimal(montoRaw.toString().trim());
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("message", "Monto inválido"));
        }

        if (monto.compareTo(BigDecimal.ZERO) <= 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "El monto debe ser mayor a cero"));
        }

        BigDecimal saldoActual = cliente.getSaldoActual() != null ? cliente.getSaldoActual() : BigDecimal.ZERO;
        BigDecimal nuevoSaldo = saldoActual.add(monto);

        if (cliente.getLimiteCredito() != null && cliente.getLimiteCredito().compareTo(BigDecimal.ZERO) > 0) {
            if (nuevoSaldo.compareTo(cliente.getLimiteCredito()) > 0) {
                return ResponseEntity.badRequest()
                        .body(Map.of("message", "El cargo supera el límite de crédito del cliente"));
            }
        }

        Object notaRaw = body.get("nota");
        String nota = (notaRaw != null && !notaRaw.toString().isBlank())
                ? notaRaw.toString().trim()
                : "Fiado directo en mostrador";

        MovimientoFiado mov = new MovimientoFiado();
        mov.setCliente(cliente);
        mov.setTipo("CARGO");
        mov.setMonto(monto);
        mov.setNota(nota);
        mov.setFechaMovimiento(LocalDateTime.now());
        movimientoRepo.save(mov);

        cliente.setSaldoActual(nuevoSaldo);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado actualizado = clienteRepo.save(cliente);
        sseService.notificar("fiados");

        return ResponseEntity.ok(actualizado);
    }

    @PostMapping("/{clienteId}/abonos")
    @Transactional
    public ResponseEntity<?> registrarAbono(@PathVariable Long clienteId, @RequestBody Map<String, Object> body) {
        if (body == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "El cuerpo de la solicitud es obligatorio"));
        }

        ClienteFiado cliente = clienteRepo.findById(clienteId).orElse(null);
        if (cliente == null) {
            return ResponseEntity.notFound().build();
        }

        Object montoRaw = body.get("monto");
        if (montoRaw == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "Debe indicar el monto del abono"));
        }

        BigDecimal monto;
        try {
            monto = new BigDecimal(montoRaw.toString().trim());
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("message", "Monto inválido"));
        }

        if (monto.compareTo(BigDecimal.ZERO) <= 0) {
            return ResponseEntity.badRequest().body(Map.of("message", "El monto debe ser mayor a cero"));
        }

        Object notaRaw = body.get("nota");
        String nota = (notaRaw != null && !notaRaw.toString().isBlank())
                ? notaRaw.toString().trim()
                : "Abono a cuenta";

        MovimientoFiado mov = new MovimientoFiado();
        mov.setCliente(cliente);
        mov.setTipo("ABONO");
        mov.setMonto(monto);
        mov.setNota(nota);
        mov.setFechaMovimiento(LocalDateTime.now());
        movimientoRepo.save(mov);

        BigDecimal saldoActual = cliente.getSaldoActual() != null ? cliente.getSaldoActual() : BigDecimal.ZERO;
        BigDecimal nuevoSaldo = saldoActual.subtract(monto);
        cliente.setSaldoActual(nuevoSaldo.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : nuevoSaldo);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado actualizado = clienteRepo.save(cliente);
        sseService.notificar("fiados");

        return ResponseEntity.ok(actualizado);
    }
}