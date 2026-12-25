package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.dto.DashboardResumenDTO;
import com.bodegakelly.sistema_local.dto.VentaRequestDTO;
import com.bodegakelly.sistema_local.model.Venta;
import com.bodegakelly.sistema_local.repository.VentaRepository;
import com.bodegakelly.sistema_local.service.BodegaService;
import com.bodegakelly.sistema_local.service.SseService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

@RestController
@RequestMapping("/api/ventas")
@RequiredArgsConstructor
public class VentaController {

    private final BodegaService bodegaService;
    private final VentaRepository ventaRepo;
    private final SseService sseService;

    @GetMapping("/resumen-hoy")
    public DashboardResumenDTO obtenerResumenHoy() {
        return bodegaService.obtenerResumenHoy();
    }

    @GetMapping("/hoy")
    public List<Venta> listarVentasHoy() {
        return ventaRepo.findByFechaVentaBetweenOrderByFechaVentaDesc(
                LocalDate.now().atStartOfDay(),
                LocalDate.now().atTime(LocalTime.MAX)
        );
    }

    
    @PostMapping
    public ResponseEntity<?> registrarVenta(@RequestBody VentaRequestDTO request) {
        try {
            Venta guardada = bodegaService.registrarVenta(request);
            sseService.notificar("ventas");
            sseService.notificar("productos");
            if (guardada.getClienteFiado() != null) {
                sseService.notificar("fiados");
            }
            return ResponseEntity.ok(guardada);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<?> anularVenta(@PathVariable Long id) {
        try {
            Venta venta = bodegaService.anularVenta(id);
            sseService.notificar("ventas");
            sseService.notificar("productos");
            if (venta.getClienteFiado() != null) {
                sseService.notificar("fiados");
            }
            return ResponseEntity.ok(venta);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}