package com.bodegakelly.sistema_local.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.Data;

@Data
public class ProveedorRequest {
    @NotBlank(message = "El nombre del proveedor es obligatorio")
    @Size(max = 120, message = "El nombre es demasiado largo")
    private String nombre;

    @Size(max = 25, message = "El teléfono es demasiado largo")
    private String telefono;

    @Size(max = 160, message = "La referencia es demasiado larga")
    private String referencia;
}
