package com.bodegakelly.sistema_local.dto;

import lombok.AllArgsConstructor;
import lombok.Data;
import java.math.BigDecimal;

@Data
@AllArgsConstructor
public class DashboardResumenDTO {
    private BigDecimal ventasHoy;
    private BigDecimal gananciaNetaHoy;
    private BigDecimal totalFiadosPorCobrar;
    private int cantidadProductosStockBajo;
}