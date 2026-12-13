package com.bodegakelly.sistema_local.repository;

import com.bodegakelly.sistema_local.model.CompraMayorista;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CompraMayoristaRepository extends JpaRepository<CompraMayorista, Long> {
    List<CompraMayorista> findAllByOrderByIdDesc();
}