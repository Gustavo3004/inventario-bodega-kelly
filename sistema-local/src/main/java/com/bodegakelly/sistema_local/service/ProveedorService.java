package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.model.Proveedor;
import com.bodegakelly.sistema_local.repository.ProveedorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class ProveedorService {

    private final ProveedorRepository proveedorRepository;

    @Transactional(readOnly = true)
    public List<Proveedor> listarActivos() {
        return proveedorRepository.findByActivoTrueOrderByNombreAsc();
    }

    @Transactional
    public Proveedor crear(Proveedor request) {
        String nombreLimpio = request.getNombre() == null ? "" : request.getNombre().trim();
        if (nombreLimpio.isEmpty()) {
            throw new IllegalArgumentException("El nombre del proveedor es obligatorio.");
        }

        Optional<Proveedor> existenteOpt = proveedorRepository.findFirstByNombreIgnoreCase(nombreLimpio);
        if (existenteOpt.isPresent()) {
            Proveedor existente = existenteOpt.get();
            if (Boolean.TRUE.equals(existente.getActivo())) {
                throw new IllegalArgumentException("Ya existe un proveedor con ese nombre.");
            }
            // Si estaba eliminado (activo = false), se reactiva y actualiza sus datos
            existente.setNombre(nombreLimpio);
            existente.setTelefono(limpiarOpcional(request.getTelefono()));
            existente.setReferencia(limpiarOpcional(request.getReferencia()));
            existente.setActivo(true);
            return proveedorRepository.save(existente);
        }

        Proveedor proveedor = Proveedor.builder()
                .nombre(nombreLimpio)
                .telefono(limpiarOpcional(request.getTelefono()))
                .referencia(limpiarOpcional(request.getReferencia()))
                .activo(true)
                .build();

        return proveedorRepository.save(proveedor);
    }

    @Transactional
    public Proveedor actualizar(Long id, Proveedor request) {
        Proveedor proveedor = proveedorRepository.findById(id)
                .filter(p -> Boolean.TRUE.equals(p.getActivo()))
                .orElseThrow(() -> new IllegalArgumentException("Proveedor no encontrado."));

        String nombre = request.getNombre() == null ? "" : request.getNombre().trim();
        if (nombre.isEmpty()) {
            throw new IllegalArgumentException("El nombre del proveedor es obligatorio.");
        }
        proveedorRepository.findFirstByNombreIgnoreCase(nombre)
                .filter(otro -> !otro.getId().equals(id))
                .ifPresent(otro -> {
                    throw new IllegalArgumentException("Ya existe un proveedor con ese nombre.");
                });

        String telefono = limpiarOpcional(request.getTelefono());
        String referencia = limpiarOpcional(request.getReferencia());
        if (nombre.length() > 120 || (telefono != null && telefono.length() > 25)
                || (referencia != null && referencia.length() > 160)) {
            throw new IllegalArgumentException("Uno de los datos es demasiado largo.");
        }

        proveedor.setNombre(nombre);
        proveedor.setTelefono(telefono);
        proveedor.setReferencia(referencia);
        return proveedorRepository.save(proveedor);
    }

    @Transactional
    public void eliminar(Long id) {
        Proveedor proveedor = proveedorRepository.findById(id)
                .orElseThrow(() -> new IllegalArgumentException("Proveedor no encontrado con id: " + id));
        proveedor.setActivo(false);
        proveedorRepository.save(proveedor);
    }

    private String limpiarOpcional(String valor) {
        if (valor == null || valor.trim().isEmpty()) {
            return null;
        }
        return valor.trim();
    }
}