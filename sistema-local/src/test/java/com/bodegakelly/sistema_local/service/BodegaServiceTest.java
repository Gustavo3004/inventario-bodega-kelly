package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.VentaRequestDTO;
import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.model.ProductoVariante;
import com.bodegakelly.sistema_local.model.Venta;
import com.bodegakelly.sistema_local.model.Venta.MetodoPago;
import com.bodegakelly.sistema_local.repository.ClienteFiadoRepository;
import com.bodegakelly.sistema_local.repository.MovimientoFiadoRepository;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.bodegakelly.sistema_local.repository.VentaRepository;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BodegaServiceTest {

    @Mock
    private ProductoVarianteRepository productoRepo;

    @Mock
    private VentaRepository ventaRepo;

    @Mock
    private ClienteFiadoRepository clienteFiadoRepo;

    @Mock
    private MovimientoFiadoRepository movimientoFiadoRepo;

    @Mock
    private UsuarioActualHelper usuarioActualHelper;

    @InjectMocks
    private BodegaService bodegaService;

    private ProductoVariante crearProducto(long id, String nombre, String stock, String precio, String costo) {
        ProductoVariante p = new ProductoVariante();
        p.setId(id);
        p.setNombre(nombre);
        p.setStockActual(new BigDecimal(stock));
        p.setPrecioVentaActual(new BigDecimal(precio));
        p.setCostoCompraActual(new BigDecimal(costo));
        p.setActivo(true);
        return p;
    }

    private VentaRequestDTO.ItemVentaDTO item(long productoId, String cantidad) {
        VentaRequestDTO.ItemVentaDTO i = new VentaRequestDTO.ItemVentaDTO();
        i.setProductoId(productoId);
        i.setCantidad(new BigDecimal(cantidad));
        return i;
    }

    @Test
    void registrarVenta_sinItems_lanzaExcepcion() {
        VentaRequestDTO request = new VentaRequestDTO();
        request.setItems(List.of());

        assertThatThrownBy(() -> bodegaService.registrarVenta(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("al menos un producto");
    }

    @Test
    void registrarVenta_stockInsuficiente_lanzaExcepcionYNoGuardaNada() {
        ProductoVariante producto = crearProducto(1L, "Coca Cola 500ml", "3", "3.50", "2.00");
        when(productoRepo.bloquearPorId(1L)).thenReturn(Optional.of(producto));

        VentaRequestDTO request = new VentaRequestDTO();
        request.setMetodoPago(MetodoPago.EFECTIVO);
        request.setItems(List.of(item(1L, "10")));

        assertThatThrownBy(() -> bodegaService.registrarVenta(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Stock insuficiente");

        verify(productoRepo, never()).save(any());
    }

    @Test
    void registrarVenta_productoInactivo_lanzaExcepcion() {
        ProductoVariante producto = crearProducto(1L, "Galleta", "10", "1.00", "0.50");
        producto.setActivo(false);
        when(productoRepo.bloquearPorId(1L)).thenReturn(Optional.of(producto));

        VentaRequestDTO request = new VentaRequestDTO();
        request.setItems(List.of(item(1L, "1")));

        assertThatThrownBy(() -> bodegaService.registrarVenta(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("inactivo");
    }

    @Test
    void registrarVenta_descuentaStockYCalculaGananciaCorrectamente() {
        ProductoVariante producto = crearProducto(1L, "Arroz 1kg", "10", "5.00", "3.00");
        when(productoRepo.bloquearPorId(1L)).thenReturn(Optional.of(producto));
        when(usuarioActualHelper.obtenerNombreRegistrador()).thenReturn("kelly");
        when(usuarioActualHelper.obtenerRolRegistrador()).thenReturn("ADMIN");
        when(ventaRepo.save(any(Venta.class))).thenAnswer(inv -> inv.getArgument(0));

        VentaRequestDTO request = new VentaRequestDTO();
        request.setMetodoPago(MetodoPago.EFECTIVO);
        request.setItems(List.of(item(1L, "2")));

        Venta venta = bodegaService.registrarVenta(request);

        assertThat(producto.getStockActual()).isEqualByComparingTo("8");
        assertThat(venta.getTotalVenta()).isEqualByComparingTo("10.00");
        assertThat(venta.getGananciaNeta()).isEqualByComparingTo("4.00");
        verify(productoRepo).save(producto);
    }

    @Test
    void registrarVenta_fiadoExcedeLimiteDeCredito_lanzaExcepcion() {
        ProductoVariante producto = crearProducto(1L, "Aceite 1L", "10", "10.00", "7.00");
        when(productoRepo.bloquearPorId(1L)).thenReturn(Optional.of(producto));

        ClienteFiado cliente = new ClienteFiado();
        cliente.setId(1L);
        cliente.setActivo(true);
        cliente.setSaldoActual(new BigDecimal("95.00"));
        cliente.setLimiteCredito(new BigDecimal("100.00"));
        when(clienteFiadoRepo.bloquearPorId(1L)).thenReturn(Optional.of(cliente));

        VentaRequestDTO request = new VentaRequestDTO();
        request.setMetodoPago(MetodoPago.FIADO);
        request.setClienteFiadoId(1L);
        request.setItems(List.of(item(1L, "1")));

        assertThatThrownBy(() -> bodegaService.registrarVenta(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("excede el límite de crédito");
    }

    @Test
    void registrarVenta_clienteFiadoInactivo_lanzaExcepcion() {
        ClienteFiado cliente = new ClienteFiado();
        cliente.setId(1L);
        cliente.setActivo(false);
        when(clienteFiadoRepo.bloquearPorId(1L)).thenReturn(Optional.of(cliente));

        VentaRequestDTO request = new VentaRequestDTO();
        request.setMetodoPago(MetodoPago.FIADO);
        request.setClienteFiadoId(1L);
        request.setItems(List.of(item(1L, "1")));

        assertThatThrownBy(() -> bodegaService.registrarVenta(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("inactivo");
    }
}
