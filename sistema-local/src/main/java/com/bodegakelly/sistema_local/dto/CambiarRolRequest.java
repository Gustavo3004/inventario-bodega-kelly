package com.bodegakelly.sistema_local.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class CambiarRolRequest {
    @NotBlank(message = "Debe indicar el rol")
    private String rol;
}
