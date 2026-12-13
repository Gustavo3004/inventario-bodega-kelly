package com.bodegakelly.sistema_local.dto;

import lombok.Data;
import java.math.BigDecimal;

@Data
public class CompraAbastecimientoDTO {
    private Long productoId;
    private BigDecimal cantidadComprada;
    private BigDecimal costoUnitarioCompra;
    private BigDecimal precioVentaNuevo;
    private String proveedor;
}