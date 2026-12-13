package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.Proveedor;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ProveedorRepository extends JpaRepository<Proveedor, Long> {

    List<Proveedor> findByActivoTrueOrderByNombreAsc();

    boolean existsByNombreIgnoreCaseAndActivoTrue(String nombre);

    Optional<Proveedor> findFirstByNombreIgnoreCase(String nombre);
}