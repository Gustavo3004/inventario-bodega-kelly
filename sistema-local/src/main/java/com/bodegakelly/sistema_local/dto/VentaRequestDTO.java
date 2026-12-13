package com.bodegakelly.sistema_local.dto;

import com.bodegakelly.sistema_local.model.Venta.MetodoPago;
import lombok.Data;

import java.math.BigDecimal;
import java.util.List;

@Data
public class VentaRequestDTO {
    private MetodoPago metodoPago;
    private Long clienteFiadoId;
    private List<ItemVentaDTO> items;

    @Data
    public static class ItemVentaDTO {
        private Long productoId;
        private BigDecimal cantidad;
        private BigDecimal precioUnitario;
    }
}