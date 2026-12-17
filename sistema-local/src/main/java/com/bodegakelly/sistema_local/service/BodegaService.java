package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.AbonoFiadoDTO;
import com.bodegakelly.sistema_local.dto.CompraAbastecimientoDTO;
import com.bodegakelly.sistema_local.dto.DashboardResumenDTO;
import com.bodegakelly.sistema_local.dto.VentaRequestDTO;
import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.model.DetalleVenta;
import com.bodegakelly.sistema_local.model.HistorialCompra;
import com.bodegakelly.sistema_local.model.MovimientoFiado;
import com.bodegakelly.sistema_local.model.MovimientoFiado.TipoMovimiento;
import com.bodegakelly.sistema_local.model.Producto;
import com.bodegakelly.sistema_local.model.Venta;
import com.bodegakelly.sistema_local.model.Venta.MetodoPago;
import com.bodegakelly.sistema_local.repository.ClienteFiadoRepository;
import com.bodegakelly.sistema_local.repository.HistorialCompraRepository;
import com.bodegakelly.sistema_local.repository.MovimientoFiadoRepository;
import com.bodegakelly.sistema_local.repository.ProductoRepository;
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

    private final ProductoRepository productoRepo;
    private final HistorialCompraRepository historialCompraRepo;
    private final VentaRepository ventaRepo;
    private final ClienteFiadoRepository clienteFiadoRepo;
    private final MovimientoFiadoRepository movimientoFiadoRepo;
    private final UsuarioActualHelper usuarioActualHelper;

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
            Producto producto = productoRepo.findById(item.getProductoId())
                    .orElseThrow(() -> new IllegalArgumentException("Producto no encontrado ID: " + item.getProductoId()));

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
                    d.put("productoNombre", det.getProducto() != null ? det.getProducto().getNombre() : "Producto");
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

    @Transactional
    public Producto registrarCompraAbastecimiento(CompraAbastecimientoDTO dto) {
        if (dto == null || dto.getProductoId() == null) {
            throw new IllegalArgumentException("Debe indicar el producto a abastecer.");
        }

        Producto producto = productoRepo.findById(dto.getProductoId())
                .orElseThrow(() -> new IllegalArgumentException("Producto no encontrado."));

        BigDecimal cantidadComprada = safeBigDecimal(dto.getCantidadComprada());
        if (cantidadComprada.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("La cantidad comprada debe ser mayor a cero.");
        }

        BigDecimal costoUnitario = safeBigDecimal(dto.getCostoUnitarioCompra());
        BigDecimal precioVentaNuevo = safeBigDecimal(dto.getPrecioVentaNuevo());
        if (costoUnitario.compareTo(BigDecimal.ZERO) < 0 || precioVentaNuevo.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Los costos y precios de venta no pueden ser negativos.");
        }

        BigDecimal stockActual = safeBigDecimal(producto.getStockActual());
        producto.setStockActual(stockActual.add(cantidadComprada));
        producto.setCostoCompraActual(costoUnitario);
        producto.setPrecioVentaActual(precioVentaNuevo);
        Producto actualizado = productoRepo.save(producto);

        HistorialCompra historial = new HistorialCompra();
        historial.setProducto(actualizado);
        historial.setCantidadComprada(cantidadComprada);
        historial.setCostoUnitarioCompra(costoUnitario);
        historial.setPrecioVentaNuevo(precioVentaNuevo);
        historial.setProveedor(dto.getProveedor());
        historialCompraRepo.save(historial);

        return actualizado;
    }

    @Transactional
    public ClienteFiado registrarAbonoFiado(AbonoFiadoDTO dto) {
        if (dto == null || dto.getClienteId() == null) {
            throw new IllegalArgumentException("Debe indicar el cliente del abono.");
        }

        ClienteFiado cliente = clienteFiadoRepo.findById(dto.getClienteId())
                .orElseThrow(() -> new IllegalArgumentException("Cliente no encontrado."));

        BigDecimal montoAbono = safeBigDecimal(dto.getMonto());
        if (montoAbono.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("El monto del abono debe ser mayor a cero.");
        }

        BigDecimal saldoActual = safeBigDecimal(cliente.getSaldoActual());
        if (saldoActual.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException("El cliente '" + cliente.getNombre() + "' no tiene saldo pendiente.");
        }

        if (montoAbono.compareTo(saldoActual) > 0) {
            throw new IllegalArgumentException(
                    "El abono (S/ " + montoAbono + ") no puede superar el saldo pendiente (S/ " + saldoActual + ")."
            );
        }

        BigDecimal nuevoSaldo = saldoActual.subtract(montoAbono);
        cliente.setSaldoActual(nuevoSaldo);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado clienteActualizado = clienteFiadoRepo.save(cliente);

        MovimientoFiado mov = new MovimientoFiado();
        mov.setCliente(clienteActualizado);
        mov.setTipoMovimiento(TipoMovimiento.ABONO);
        mov.setTipo("ABONO");
        mov.setMonto(montoAbono);
        mov.setNota(dto.getNota() != null && !dto.getNota().isBlank() ? dto.getNota().trim() : "Abono a cuenta");
        mov.setFechaMovimiento(LocalDateTime.now());
        mov.setRegistradoPor(usuarioActualHelper.obtenerNombreRegistrador());
        mov.setRolRegistrador(usuarioActualHelper.obtenerRolRegistrador());
        movimientoFiadoRepo.save(mov);

        return clienteActualizado;
    }

    private BigDecimal safeBigDecimal(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }
}