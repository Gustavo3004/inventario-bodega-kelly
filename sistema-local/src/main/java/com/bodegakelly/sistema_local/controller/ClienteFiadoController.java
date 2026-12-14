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
    public ClienteFiado crear(@RequestBody ClienteFiado cliente) {
        if (cliente.getSaldoActual() == null) cliente.setSaldoActual(BigDecimal.ZERO);
        cliente.setActivo(true);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado guardado = clienteRepo.save(cliente);
        sseService.notificar("fiados");
        return guardado;
    }

    @GetMapping("/{clienteId}/movimientos")
    public List<MovimientoFiado> historial(@PathVariable Long clienteId) {
        return movimientoRepo.findByClienteIdOrderByFechaMovimientoDesc(clienteId);
    }

    @PostMapping("/{clienteId}/cargos")
    @Transactional
    public ResponseEntity<?> registrarCargo(@PathVariable Long clienteId, @RequestBody Map<String, Object> body) {
        ClienteFiado cliente = clienteRepo.findById(clienteId)
                .orElseThrow(() -> new RuntimeException("Cliente no encontrado"));

        BigDecimal monto = new BigDecimal(body.get("monto").toString());
        String nota = body.get("nota") != null && !body.get("nota").toString().isBlank()
                ? body.get("nota").toString()
                : "Fiado directo en mostrador";

        MovimientoFiado mov = new MovimientoFiado();
        mov.setCliente(cliente);
        mov.setTipo("CARGO");
        mov.setMonto(monto);
        mov.setNota(nota);
        mov.setFechaMovimiento(LocalDateTime.now());
        movimientoRepo.save(mov);

        cliente.setSaldoActual(cliente.getSaldoActual().add(monto));
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado actualizado = clienteRepo.save(cliente);
        sseService.notificar("fiados");

        return ResponseEntity.ok(actualizado);
    }

    @PostMapping("/{clienteId}/abonos")
    @Transactional
    public ResponseEntity<?> registrarAbono(@PathVariable Long clienteId, @RequestBody Map<String, Object> body) {
        ClienteFiado cliente = clienteRepo.findById(clienteId)
                .orElseThrow(() -> new RuntimeException("Cliente no encontrado"));

        BigDecimal monto = new BigDecimal(body.get("monto").toString());
        String nota = body.get("nota") != null && !body.get("nota").toString().isBlank()
                ? body.get("nota").toString()
                : "Abono a cuenta";

        MovimientoFiado mov = new MovimientoFiado();
        mov.setCliente(cliente);
        mov.setTipo("ABONO");
        mov.setMonto(monto);
        mov.setNota(nota);
        mov.setFechaMovimiento(LocalDateTime.now());
        movimientoRepo.save(mov);

        BigDecimal nuevoSaldo = cliente.getSaldoActual().subtract(monto);
        cliente.setSaldoActual(nuevoSaldo.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : nuevoSaldo);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado actualizado = clienteRepo.save(cliente);
        sseService.notificar("fiados");

        return ResponseEntity.ok(actualizado);
    }
}