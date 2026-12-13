package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.MovimientoFiado;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.LocalDateTime;
import java.util.List;

public interface MovimientoFiadoRepository extends JpaRepository<MovimientoFiado, Long> {
    List<MovimientoFiado> findByClienteIdOrderByFechaMovimientoDesc(Long clienteId);
    List<MovimientoFiado> findByFechaMovimientoBetweenOrderByFechaMovimientoDesc(LocalDateTime inicio, LocalDateTime fin);
}