package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.MovimientoFiado;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.time.LocalDateTime;
import java.util.List;

public interface MovimientoFiadoRepository extends JpaRepository<MovimientoFiado, Long> {
    List<MovimientoFiado> findByClienteIdOrderByFechaMovimientoDesc(Long clienteId);

    // Solo las columnas necesarias, de los clientes que hoy deben algo.
    @Query("SELECT m.cliente.id, m.tipoMovimiento, m.monto, m.fechaMovimiento FROM MovimientoFiado m "
            + "WHERE m.cliente.activo = true AND m.cliente.saldoActual > 0 ORDER BY m.fechaMovimiento, m.id")
    List<Object[]> movimientosDeDeudores();
    List<MovimientoFiado> findByFechaMovimientoBetweenOrderByFechaMovimientoDesc(LocalDateTime inicio, LocalDateTime fin);
}