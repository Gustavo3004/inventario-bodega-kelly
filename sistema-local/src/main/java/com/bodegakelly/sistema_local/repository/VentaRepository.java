package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.Venta;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public interface VentaRepository extends JpaRepository<Venta, Long> {
    List<Venta> findByFechaVentaBetweenOrderByFechaVentaDesc(LocalDateTime inicio, LocalDateTime fin);

    @Query("SELECT COALESCE(SUM(v.totalVenta), 0) FROM Venta v WHERE v.fechaVenta BETWEEN :inicio AND :fin AND v.anulada = false")
    BigDecimal sumarVentasPorRango(@Param("inicio") LocalDateTime inicio, @Param("fin") LocalDateTime fin);

    @Query("SELECT COALESCE(SUM(v.gananciaNeta), 0) FROM Venta v WHERE v.fechaVenta BETWEEN :inicio AND :fin AND v.anulada = false")
    BigDecimal sumarGananciasPorRango(@Param("inicio") LocalDateTime inicio, @Param("fin") LocalDateTime fin);
}
