package com.bodegakelly.sistema_local.model;

import jakarta.persistence.*;
import lombok.Data;

// La "plantilla" de un producto: el concepto sin tamaño ni presentación
// (ej. "Inca Kola", "Frío Rico Paleta Maracuyá"). Cada ProductoVariante
// (la fila que realmente se vende, con su propio stock y precio) puede
// apuntar opcionalmente a una de estas plantillas para agruparse con sus
// hermanas de otros tamaños.
@Entity
@Table(name = "producto_base")
@Data
public class ProductoBase {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "nombre_base", nullable = false, length = 150)
    private String nombreBase;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "marca_id")
    private Marca marca;
}
