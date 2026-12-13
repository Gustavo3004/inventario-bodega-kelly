package com.bodegakelly.sistema_local.dto;

import java.math.BigDecimal;

public record DetalleCompraItemRequest(
        Long productoId,
        String producto,
        Integer unidades,
        BigDecimal costoPaquete
) {}