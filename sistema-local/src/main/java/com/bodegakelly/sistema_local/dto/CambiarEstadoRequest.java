package com.bodegakelly.sistema_local.dto;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class CambiarEstadoRequest {
    @NotNull(message = "Debe indicar el estado 'activo'")
    private Boolean activo;
}
