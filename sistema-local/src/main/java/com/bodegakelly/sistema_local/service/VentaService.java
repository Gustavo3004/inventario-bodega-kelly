package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.VentaRequestDTO;
import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.model.DetalleVenta;
import com.bodegakelly.sistema_local.model.MovimientoFiado;
import com.bodegakelly.sistema_local.model.MovimientoFiado.TipoMovimiento;
import com.bodegakelly.sistema_local.model.Producto;
import com.bodegakelly.sistema_local.model.Venta;
import com.bodegakelly.sistema_local.model.Venta.MetodoPago;
import com.bodegakelly.sistema_local.repository.ClienteFiadoRepository;
import com.bodegakelly.sistema_local.repository.MovimientoFiadoRepository;
import com.bodegakelly.sistema_local.repository.ProductoRepository;
import com.bodegakelly.sistema_local.repository.VentaRepository;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class VentaService {

    private final ProductoRepository productoRepo;
    private final VentaRepository ventaRepo;
    private final ClienteFiadoRepository clienteFiadoRepo;
    private final MovimientoFiadoRepository movimientoFiadoRepo;
    private final UsuarioActualHelper usuarioActualHelper;

    protected void asignarAuditoria(Venta venta) {
        if (venta != null) {
            venta.setRegistradoPor(usuarioActualHelper.obtenerNombreRegistrador());
            venta.setRolRegistrador(usuarioActualHelper.obtenerRolRegistrador());
        }
    }

    @Transactional
    public Venta registrarVenta(VentaRequestDTO request) {
        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("La venta debe contener al menos un producto.");
        }

        MetodoPago metodo = request.getMetodoPago() != null ? request.getMetodoPago() : MetodoPago.EFECTIVO;

        Venta venta = new Venta();
        venta.setFechaVenta(LocalDateTime.now());
        venta.setMetodoPago(metodo);
        asignarAuditoria(venta);

        ClienteFiado cliente = null;
        if (metodo == MetodoPago.FIADO) {
            if (request.getClienteFiadoId() == null) {
                throw new IllegalArgumentException("Debe seleccionar un cliente para registrar un fiado.");
            }
            cliente = clienteFiadoRepo.findById(request.getClienteFiadoId())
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
            if (item.getProductoId() == null) {
                throw new IllegalArgumentException("Producto inválido en el detalle de venta.");
            }

            Producto producto = productoRepo.findById(item.getProductoId())
                    .orElseThrow(() -> new IllegalArgumentException("Producto no encontrado ID: " + item.getProductoId()));

            if (Boolean.FALSE.equals(producto.getActivo())) {
                throw new IllegalArgumentException("El producto '" + producto.getNombre() + "' está inactivo.");
            }

            BigDecimal cantidad = safeBigDecimal(item.getCantidad());
            if (cantidad.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("La cantidad debe ser mayor a 0 para: " + producto.getNombre());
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
            if (precioMomento.compareTo(BigDecimal.ZERO) <= 0) {
                throw new IllegalArgumentException("El precio de venta debe ser mayor a 0 para: " + producto.getNombre());
            }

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
            mov.setRegistradoPor(venta.getRegistradoPor());
            mov.setRolRegistrador(venta.getRolRegistrador());
            movimientoFiadoRepo.save(mov);
        }

        return ventaGuardada;
    }

    private BigDecimal safeBigDecimal(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }
}