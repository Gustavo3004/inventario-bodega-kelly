package com.bodegakelly.sistema_local.model;

import jakarta.persistence.*;
import lombok.Data;
import java.time.LocalDateTime;

@Entity
@Table(name = "registro_auditoria")
@Data
public class RegistroAuditoria {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private LocalDateTime fecha = LocalDateTime.now();

    @Column(nullable = false, length = 100)
    private String usuario;

    @Column(length = 30)
    private String rol;

    @Column(nullable = false, length = 60)
    private String accion;

    @Column(length = 300)
    private String detalle;
}
