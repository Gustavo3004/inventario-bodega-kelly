package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.CompraMayoristaRequest;
import com.bodegakelly.sistema_local.dto.DetalleCompraItemRequest;
import com.bodegakelly.sistema_local.model.CompraMayorista;
import com.bodegakelly.sistema_local.model.DetalleCompraMayorista;
import com.bodegakelly.sistema_local.model.ProductoVariante;
import com.bodegakelly.sistema_local.repository.CompraMayoristaRepository;
import com.bodegakelly.sistema_local.repository.ProductoVarianteRepository;
import com.bodegakelly.sistema_local.repository.ProveedorRepository;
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
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CompraMayoristaServiceTest {

    @Mock
    private CompraMayoristaRepository compraRepository;

    @Mock
    private ProveedorRepository proveedorRepository;

    @Mock
    private ProductoVarianteRepository productoRepository;

    @Mock
    private AuditoriaService auditoriaService;

    @InjectMocks
    private CompraMayoristaService compraMayoristaService;

    private ProductoVariante crearProducto(long id, String stock) {
        ProductoVariante p = new ProductoVariante();
        p.setId(id);
        p.setNombre("ProductoVariante " + id);
        p.setStockActual(new BigDecimal(stock));
        p.setActivo(true);
        return p;
    }

    @Test
    void registrar_sinItems_lanzaExcepcion() {
        CompraMayoristaRequest request = new CompraMayoristaRequest(
                null, "Distribuidora X", null, null, null, List.of(), null, null);

        assertThatThrownBy(() -> compraMayoristaService.registrar(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("al menos un producto");
    }

    @Test
    void registrar_archivoBoletaConNombreInvalido_lanzaExcepcion() {
        DetalleCompraItemRequest item = new DetalleCompraItemRequest(1L, "Arroz", 5, new BigDecimal("10.00"));
        CompraMayoristaRequest request = new CompraMayoristaRequest(
                null, "Distribuidora X", null, null, null, List.of(item), "../../etc/passwd", null);

        assertThatThrownBy(() -> compraMayoristaService.registrar(request))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("boleta");
    }

    @Test
    void registrar_sumaStockYRecalculaCostoUnitario() {
        ProductoVariante producto = crearProducto(1L, "5");
        when(productoRepository.bloquearPorId(1L)).thenReturn(Optional.of(producto));
        when(compraRepository.save(any(CompraMayorista.class))).thenAnswer(inv -> inv.getArgument(0));

        DetalleCompraItemRequest item = new DetalleCompraItemRequest(1L, "Arroz 1kg", 10, new BigDecimal("20.00"));
        CompraMayoristaRequest request = new CompraMayoristaRequest(
                null, "Distribuidora X", null, null, null, List.of(item), null, null);

        compraMayoristaService.registrar(request);

        assertThat(producto.getStockActual()).isEqualByComparingTo("15");
        assertThat(producto.getCostoCompraActual()).isEqualByComparingTo("2.00");
        verify(productoRepository).save(producto);
    }

    @Test
    void eliminar_revierteStockSinQuedarNegativo() {
        ProductoVariante productoReal = crearProducto(1L, "3");
        ProductoVariante referenciaEnDetalle = crearProducto(1L, "0");

        DetalleCompraMayorista detalle = DetalleCompraMayorista.builder()
                .producto(referenciaEnDetalle)
                .productoNombre("Arroz 1kg")
                .unidades(10)
                .costoPaquete(new BigDecimal("20.00"))
                .build();

        CompraMayorista compra = CompraMayorista.builder()
                .id(1L)
                .mayorista("Distribuidora X")
                .items(List.of(detalle))
                .build();

        when(compraRepository.findById(1L)).thenReturn(Optional.of(compra));
        when(productoRepository.bloquearPorId(1L)).thenReturn(Optional.of(productoReal));

        compraMayoristaService.eliminar(1L);

        assertThat(productoReal.getStockActual()).isEqualByComparingTo("0");
        verify(compraRepository).delete(compra);
    }
}
