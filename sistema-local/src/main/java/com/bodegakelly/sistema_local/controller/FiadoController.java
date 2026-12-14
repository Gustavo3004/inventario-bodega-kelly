package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.AbonoFiadoDTO;
import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.repository.ClienteFiadoRepository;
import com.bodegakelly.sistema_local.service.BodegaService;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/fiados")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class FiadoController {

    private final ClienteFiadoRepository clienteFiadoRepo;
    private final BodegaService bodegaService;
    private final SseService sseService;

    @GetMapping("/clientes")
    public List<ClienteFiado> listarClientes() {
        return clienteFiadoRepo.findByActivoTrueOrderBySaldoActualDesc();
    }

    @PostMapping("/clientes")
    public ResponseEntity<?> crearCliente(@RequestBody ClienteFiado cliente) {
        if (cliente.getNombre() == null || cliente.getNombre().isBlank()) {
            return ResponseEntity.badRequest().body("El nombre del cliente es obligatorio");
        }

        cliente.setNombre(cliente.getNombre().trim());

        if (cliente.getSaldoActual() == null) {
            cliente.setSaldoActual(BigDecimal.ZERO);
        }

        if (cliente.getActivo() == null) {
            cliente.setActivo(true);
        }

        cliente.setFechaActualizacion(LocalDateTime.now());

        ClienteFiado guardado = clienteFiadoRepo.save(cliente);
        sseService.notificar("fiados");
        return ResponseEntity.ok(guardado);
    }

    @PutMapping("/clientes/{id}")
    public ResponseEntity<?> actualizarCliente(@PathVariable Long id, @RequestBody ClienteFiado datos) {
        return clienteFiadoRepo.findById(id).map(cliente -> {
            if (datos.getNombre() == null || datos.getNombre().isBlank()) {
                return ResponseEntity.badRequest().body("El nombre del cliente es obligatorio");
            }

            cliente.setNombre(datos.getNombre().trim());
            cliente.setTelefono(datos.getTelefono() != null && !datos.getTelefono().isBlank()
                    ? datos.getTelefono().trim()
                    : null);
            cliente.setReferencia(datos.getReferencia() != null && !datos.getReferencia().isBlank()
                    ? datos.getReferencia().trim()
                    : null);
            cliente.setLimiteCredito(datos.getLimiteCredito());
            cliente.setFechaActualizacion(LocalDateTime.now());

            ClienteFiado actualizado = clienteFiadoRepo.save(cliente);
            sseService.notificar("fiados");
            return ResponseEntity.ok(actualizado);
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @DeleteMapping("/clientes/{id}")
    public ResponseEntity<?> eliminarCliente(@PathVariable Long id) {
        return clienteFiadoRepo.findById(id).map(cliente -> {
            BigDecimal saldo = cliente.getSaldoActual() != null ? cliente.getSaldoActual() : BigDecimal.ZERO;
            if (saldo.compareTo(BigDecimal.ZERO) > 0) {
                return ResponseEntity.badRequest().body("No se puede eliminar un cliente con deuda pendiente (S/ " + saldo + ").");
            }

            cliente.setActivo(false);
            cliente.setFechaActualizacion(LocalDateTime.now());
            clienteFiadoRepo.save(cliente);
            sseService.notificar("fiados");
            return ResponseEntity.ok().build();
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }

    @GetMapping("/clientes/{id}/movimientos")
    public Object listarMovimientos(@PathVariable Long id) {
        return bodegaService.listarMovimientosConDetalle(id);
    }

    @PostMapping("/abonar")
    public ResponseEntity<?> registrarAbono(@RequestBody AbonoFiadoDTO dto) {
        try {
            ClienteFiado actualizado = bodegaService.registrarAbonoFiado(dto);
            sseService.notificar("fiados");
            return ResponseEntity.ok(actualizado);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}