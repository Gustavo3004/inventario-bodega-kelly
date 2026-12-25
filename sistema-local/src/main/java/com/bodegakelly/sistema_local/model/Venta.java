package com.bodegakelly.sistema_local.model;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "ventas")
@Data
public class Venta {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "fecha_venta", nullable = false)
    private LocalDateTime fechaVenta = LocalDateTime.now();

    @Enumerated(EnumType.STRING)
    @Column(name = "metodo_pago", nullable = false)
    private MetodoPago metodoPago = MetodoPago.EFECTIVO;

    @Column(name = "total_venta", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalVenta;

    @Column(name = "ganancia_neta", nullable = false, precision = 10, scale = 2)
    private BigDecimal gananciaNeta;

    @Column(name = "registrado_por", length = 100)
    private String registradoPor;

    @Column(name = "rol_registrador", length = 30)
    private String rolRegistrador;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "cliente_fiado_id")
    private ClienteFiado clienteFiado;

    @OneToMany(mappedBy = "venta", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<DetalleVenta> detalles = new ArrayList<>();

    @Column(nullable = false)
    private boolean anulada = false;

    @Column(name = "anulada_en")
    private LocalDateTime anuladaEn;

    @Column(name = "anulada_por", length = 100)
    private String anuladaPor;

    public enum MetodoPago {
        EFECTIVO, YAPE_PLIN, FIADO
    }
}