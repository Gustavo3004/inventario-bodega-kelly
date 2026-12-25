package com.bodegakelly.sistema_local.controller;

import com.bodegakelly.sistema_local.model.MovimientoFiado;
import com.bodegakelly.sistema_local.model.Venta;
import com.bodegakelly.sistema_local.repository.MovimientoFiadoRepository;
import com.bodegakelly.sistema_local.repository.VentaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/trazabilidad")
@RequiredArgsConstructor
public class TrazabilidadController {

    private static final ZoneId ZONA_PERU = ZoneId.of("America/Lima");

    private final VentaRepository ventaRepository;
    private final MovimientoFiadoRepository movimientoFiadoRepository;

    @GetMapping
    public ResponseEntity<Map<String, Object>> obtenerTrazabilidad(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fecha
    ) {
        LocalDate diaConsulta = fecha != null ? fecha : LocalDate.now(ZONA_PERU);
        LocalDateTime inicio = diaConsulta.atStartOfDay();
        LocalDateTime fin = diaConsulta.atTime(LocalTime.MAX);

        List<Map<String, Object>> ventas = ventaRepository
                .findByFechaVentaBetweenOrderByFechaVentaDesc(inicio, fin)
                .stream()
                .map(this::mapearVenta)
                .toList();

        List<Map<String, Object>> movimientosFiado = movimientoFiadoRepository
                .findByFechaMovimientoBetweenOrderByFechaMovimientoDesc(inicio, fin)
                .stream()
                .map(this::mapearMovimientoFiado)
                .toList();

        Map<String, Object> respuesta = new LinkedHashMap<>();
        respuesta.put("fecha", diaConsulta.toString());
        respuesta.put("ventas", ventas);
        respuesta.put("movimientosFiado", movimientosFiado);

        return ResponseEntity.ok(respuesta);
    }

    private Map<String, Object> mapearVenta(Venta v) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", v.getId());
        item.put("fecha", v.getFechaVenta());
        item.put("metodoPago", v.getMetodoPago() != null ? v.getMetodoPago().name() : "EFECTIVO");
        item.put("total", v.getTotalVenta());
        item.put("gananciaNeta", v.getGananciaNeta());
        item.put("clienteFiado", v.getClienteFiado() != null ? v.getClienteFiado().getNombre() : null);
        item.put("registradoPor", v.getRegistradoPor() != null ? v.getRegistradoPor() : "Sin registro previo");
        item.put("rolRegistrador", v.getRolRegistrador() != null ? v.getRolRegistrador() : "N/A");
        item.put("anulada", v.isAnulada());
        return item;
    }

    private Map<String, Object> mapearMovimientoFiado(MovimientoFiado m) {
        String tipo = m.getTipoMovimiento() != null ? m.getTipoMovimiento().name() : m.getTipo();
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", m.getId());
        item.put("fecha", m.getFechaMovimiento());
        item.put("tipo", tipo);
        item.put("monto", m.getMonto());
        item.put("nota", m.getNota());
        item.put("cliente", m.getCliente() != null ? m.getCliente().getNombre() : "Cliente");
        item.put("registradoPor", m.getRegistradoPor() != null ? m.getRegistradoPor() : "Sin registro previo");
        item.put("rolRegistrador", m.getRolRegistrador() != null ? m.getRolRegistrador() : "N/A");
        return item;
    }
}

