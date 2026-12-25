package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.RegistroAuditoria;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface RegistroAuditoriaRepository extends JpaRepository<RegistroAuditoria, Long> {
    List<RegistroAuditoria> findTop200ByOrderByFechaDesc();
}
