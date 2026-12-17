package com.bodegakelly.sistema_local.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record CompraMayoristaResponse(
        Long id,
        Long proveedorId,
        String mayorista,
        LocalDate fecha,
        String nota,
        BigDecimal total,
        List<DetalleCompraItemResponse> items,
        String archivoBoleta
) {}