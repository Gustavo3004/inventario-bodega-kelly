package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.ClienteFiado;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.math.BigDecimal;
import java.util.List;

public interface ClienteFiadoRepository extends JpaRepository<ClienteFiado, Long> {

    List<ClienteFiado> findByActivoTrueOrderBySaldoActualDesc();

    @Query("SELECT COALESCE(SUM(c.saldoActual), 0) FROM ClienteFiado c WHERE c.activo = true")
    BigDecimal sumarTotalDeudasEnLaCalle();
}