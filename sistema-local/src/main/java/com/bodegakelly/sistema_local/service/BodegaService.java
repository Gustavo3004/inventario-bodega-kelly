package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.DashboardResumenDTO;
import com.bodegakelly.sistema_local.dto.VentaRequestDTO;
import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.model.DetalleVenta;
import com.bodegakelly.sistema_local.model.MovimientoFiado;
import com.bodegakelly.sistema_local.model.MovimientoFiado.TipoMovimiento;
import com.bodegakelly.sistema_local.model.ProductoVariante;
import com.bodegakelly.sistema_local.model.Venta;
import com.bodegakelly.sistema_local.model.Venta.MetodoPago;
import com.bodegakelly.sistema_local.repository.ClienteFiadoRepository;
import com.bodegakelly.sistema_local.repository.MovimientoFiadoRepository;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.bodegakelly.sistema_local.repository.VentaRepository;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BodegaService {

    private final ProductoVarianteRepository productoRepo;
    private final VentaRepository ventaRepo;
    private final ClienteFiadoRepository clienteFiadoRepo;
    private final MovimientoFiadoRepository movimientoFiadoRepo;
    private final UsuarioActualHelper usuarioActualHelper;
    private final AuditoriaService auditoriaService;

    @Transactional(readOnly = true)
    public DashboardResumenDTO obtenerResumenHoy() {
        LocalDateTime inicioDia = LocalDate.now().atStartOfDay();
        LocalDateTime finDia = LocalDate.now().atTime(LocalTime.MAX);

        BigDecimal ventasHoy = safeBigDecimal(ventaRepo.sumarVentasPorRango(inicioDia, finDia));
        BigDecimal gananciaHoy = safeBigDecimal(ventaRepo.sumarGananciasPorRango(inicioDia, finDia));
        BigDecimal totalFiados = safeBigDecimal(clienteFiadoRepo.sumarTotalDeudasEnLaCalle());
        int stockBajo = productoRepo.findProductosConStockBajo().size();

        return new DashboardResumenDTO(ventasHoy, gananciaHoy, totalFiados, stockBajo);
    }

    @Transactional
    public Venta registrarVenta(VentaRequestDTO request) {
        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("La venta debe contener al menos un producto.");
        }

        MetodoPago metodo = request.getMetodoPago() != null ? request.getMetodoPago() : MetodoPago.EFECTIVO;
        String usuarioReg = usuarioActualHelper.obtenerNombreRegistrador();
        String rolReg = usuarioActualHelper.obtenerRolRegistrador();

        Venta venta = new Venta();
        venta.setFechaVenta(LocalDateTime.now());
        venta.setMetodoPago(metodo);
        venta.setRegistradoPor(usuarioReg);
        venta.setRolRegistrador(rolReg);

        ClienteFiado cliente = null;
        if (metodo == MetodoPago.FIADO) {
            if (request.getClienteFiadoId() == null) {
                throw new IllegalArgumentException("Debe seleccionar un cliente para registrar un fiado.");
            }
            cliente = clienteFiadoRepo.bloquearPorId(request.getClienteFiadoId())
                    .orElseThrow(() -> new IllegalArgumentException("Cliente de fiado no encontrado."));
            if (Boolean.FALSE.equals(cliente.getActivo())) {
                throw new IllegalArgumentException("El cliente seleccionado está inactivo.");
            }
            venta.setClienteFiado(cliente);
        }

        BigDecimal totalVenta = BigDecimal.ZERO;
        BigDecimal gananciaNetaTotal = BigDecimal.ZERO;
        List<DetalleVenta> detalles = new ArrayList<>();

        for (VentaRequestDTO.ItemVentaDTO item : request.getItems()) {
            ProductoVariante producto = productoRepo.bloquearPorId(item.getProductoId())
                    .orElseThrow(() -> new IllegalArgumentException("ProductoVariante no encontrado ID: " + item.getProductoId()));

            if (Boolean.FALSE.equals(producto.getActivo())) {
                throw new IllegalArgumentException("El producto '" + producto.getNombre() + "' está inactivo.");
            }

            BigDecimal cantidad = safeBigDecimal(item.getCantidad());
            if (cantidad.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("La cantidad debe ser mayor a 0 para: " + producto.getNombre());
            }

            if (item.getPrecioUnitario() != null && item.getPrecioUnitario().signum() < 0) {
                throw new IllegalArgumentException("El precio no puede ser negativo: " + producto.getNombre());
            }
            BigDecimal stockActual = safeBigDecimal(producto.getStockActual());
            if (stockActual.compareTo(cantidad) < 0) {
                throw new IllegalArgumentException(
                        "Stock insuficiente para '" + producto.getNombre() + "'. Disponible: " + stockActual
                );
            }

            producto.setStockActual(stockActual.subtract(cantidad));
            productoRepo.save(producto);

            BigDecimal precioMomento = item.getPrecioUnitario() != null
                    ? safeBigDecimal(item.getPrecioUnitario())
                    : safeBigDecimal(producto.getPrecioVentaActual());
            BigDecimal costoMomento = safeBigDecimal(producto.getCostoCompraActual());
            BigDecimal subtotal = precioMomento.multiply(cantidad);
            BigDecimal gananciaItem = precioMomento.subtract(costoMomento).multiply(cantidad);

            DetalleVenta detalle = new DetalleVenta();
            detalle.setVenta(venta);
            detalle.setProducto(producto);
            detalle.setCantidad(cantidad);
            detalle.setCostoUnitarioMomento(costoMomento);
            detalle.setPrecioUnitarioMomento(precioMomento);
            detalle.setSubtotal(subtotal);
            detalle.setGananciaItem(gananciaItem);

            detalles.add(detalle);
            totalVenta = totalVenta.add(subtotal);
            gananciaNetaTotal = gananciaNetaTotal.add(gananciaItem);
        }

        venta.setTotalVenta(totalVenta);
        venta.setGananciaNeta(gananciaNetaTotal);
        venta.setDetalles(detalles);

        Venta ventaGuardada = ventaRepo.save(venta);

        if (metodo == MetodoPago.FIADO && cliente != null) {
            BigDecimal saldoActual = safeBigDecimal(cliente.getSaldoActual());
            BigDecimal nuevaDeuda = saldoActual.add(totalVenta);
            if (cliente.getLimiteCredito() != null && nuevaDeuda.compareTo(cliente.getLimiteCredito()) > 0) {
                throw new IllegalArgumentException("El monto excede el límite de crédito del cliente (S/ "
                        + cliente.getLimiteCredito() + ").");
            }
            cliente.setSaldoActual(nuevaDeuda);
            cliente.setFechaActualizacion(LocalDateTime.now());
            clienteFiadoRepo.save(cliente);

            String resumenProductos = detalles.stream()
                    .map(d -> d.getCantidad().stripTrailingZeros().toPlainString() + "x " + d.getProducto().getNombre())
                    .collect(Collectors.joining(", "));

            MovimientoFiado mov = new MovimientoFiado();
            mov.setCliente(cliente);
            mov.setVenta(ventaGuardada);
            mov.setTipoMovimiento(TipoMovimiento.CARGO);
            mov.setTipo("CARGO");
            mov.setMonto(totalVenta);
            mov.setNota(resumenProductos.isBlank() ? "Compra fiada #" + ventaGuardada.getId() : resumenProductos);
            mov.setFechaMovimiento(LocalDateTime.now());
            mov.setRegistradoPor(usuarioReg);
            mov.setRolRegistrador(rolReg);
            movimientoFiadoRepo.save(mov);
        }

        return ventaGuardada;
    }

    // Revierte una venta: devuelve el stock de cada item y, si era fiado,
    // descuenta la deuda y deja un movimiento ABONO para que quede trazado
    // por qué bajó el saldo. No se borra la venta: queda marcada "anulada"
    // para no perder el historial (ni en el resumen del día ni en las deudas).
    @Transactional
    public Venta anularVenta(Long ventaId) {
        Venta venta = ventaRepo.findById(ventaId)
                .orElseThrow(() -> new IllegalArgumentException("Venta no encontrada."));

        if (venta.isAnulada()) {
            throw new IllegalArgumentException("Esta venta ya estaba anulada.");
        }

        if (!venta.getFechaVenta().toLocalDate().isEqual(java.time.LocalDate.now())) {
            throw new IllegalStateException("Solo se pueden anular ventas del día de hoy.");
        }

        for (DetalleVenta detalle : venta.getDetalles()) {
            if (detalle.getProducto() == null) {
                continue;
            }
            ProductoVariante producto = productoRepo.bloquearPorId(detalle.getProducto().getId()).orElse(null);
            if (producto == null) {
                continue;
            }
            BigDecimal stockActual = safeBigDecimal(producto.getStockActual());
            producto.setStockActual(stockActual.add(safeBigDecimal(detalle.getCantidad())));
            productoRepo.save(producto);
        }

        if (venta.getMetodoPago() == MetodoPago.FIADO && venta.getClienteFiado() != null) {
            ClienteFiado cliente = clienteFiadoRepo.bloquearPorId(venta.getClienteFiado().getId()).orElse(null);
            if (cliente != null) {
                BigDecimal saldoActual = safeBigDecimal(cliente.getSaldoActual());
                BigDecimal nuevoSaldo = saldoActual.subtract(safeBigDecimal(venta.getTotalVenta()));
                if (nuevoSaldo.compareTo(BigDecimal.ZERO) < 0) {
                    nuevoSaldo = BigDecimal.ZERO;
                }
                cliente.setSaldoActual(nuevoSaldo);
                cliente.setFechaActualizacion(LocalDateTime.now());
                clienteFiadoRepo.save(cliente);

                MovimientoFiado mov = new MovimientoFiado();
                mov.setCliente(cliente);
                mov.setVenta(venta);
                mov.setTipoMovimiento(TipoMovimiento.ABONO);
                mov.setTipo("ABONO");
                mov.setMonto(venta.getTotalVenta());
                mov.setNota("Reversión por anulación de venta #" + venta.getId());
                mov.setFechaMovimiento(LocalDateTime.now());
                mov.setRegistradoPor(usuarioActualHelper.obtenerNombreRegistrador());
                mov.setRolRegistrador(usuarioActualHelper.obtenerRolRegistrador());
                movimientoFiadoRepo.save(mov);
            }
        }

        venta.setAnulada(true);
        venta.setAnuladaEn(LocalDateTime.now());
        venta.setAnuladaPor(usuarioActualHelper.obtenerNombreRegistrador());
        auditoriaService.registrar("ANULAR_VENTA", "Venta #" + venta.getId() + " (S/ " + venta.getTotalVenta() + ")");
        return ventaRepo.save(venta);
    }

    @Transactional(readOnly = true)
    public Object listarMovimientosConDetalle(Long clienteId) {
        List<MovimientoFiado> movimientos = movimientoFiadoRepo.findByClienteIdOrderByFechaMovimientoDesc(clienteId);
        List<Object> resultado = new ArrayList<>();

        for (MovimientoFiado mov : movimientos) {
            Map<String, Object> itemMov = new LinkedHashMap<>();
            String tipoStr = mov.getTipoMovimiento() != null
                    ? mov.getTipoMovimiento().name()
                    : (mov.getTipo() != null ? mov.getTipo() : "MOV");

            itemMov.put("id", mov.getId());
            itemMov.put("tipo", tipoStr);
            itemMov.put("tipoMovimiento", tipoStr);
            itemMov.put("monto", mov.getMonto());
            itemMov.put("nota", mov.getNota());
            itemMov.put("fechaMovimiento", mov.getFechaMovimiento());
            itemMov.put("registradoPor", mov.getRegistradoPor());
            itemMov.put("rolRegistrador", mov.getRolRegistrador());

            List<Object> itemsDetalle = new ArrayList<>();
            if (mov.getVenta() != null && mov.getVenta().getDetalles() != null) {
                for (DetalleVenta det : mov.getVenta().getDetalles()) {
                    Map<String, Object> d = new LinkedHashMap<>();
                    d.put("productoNombre", det.getProducto() != null ? det.getProducto().getNombre() : "ProductoVariante");
                    d.put("cantidad", det.getCantidad());
                    d.put("precioUnitario", det.getPrecioUnitarioMomento());
                    d.put("subtotal", det.getSubtotal());
                    itemsDetalle.add(d);
                }
            }

            itemMov.put("items", itemsDetalle);
            resultado.add(itemMov);
        }

        return resultado;
    }

    private BigDecimal safeBigDecimal(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }
}