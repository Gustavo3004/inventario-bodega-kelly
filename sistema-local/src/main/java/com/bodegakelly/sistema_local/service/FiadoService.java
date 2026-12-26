package com.bodegakelly.sistema_local.service;

import com.bodegakelly.sistema_local.dto.AbonoFiadoDTO;
import com.bodegakelly.sistema_local.dto.RegistroFiadoDTO;
import com.bodegakelly.sistema_local.model.ClienteFiado;
import com.bodegakelly.sistema_local.model.MovimientoFiado;
import com.bodegakelly.sistema_local.repository.ClienteFiadoRepository;
import com.bodegakelly.sistema_local.repository.MovimientoFiadoRepository;
import com.bodegakelly.sistema_local.security.UsuarioActualHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class FiadoService {

    private final ClienteFiadoRepository clienteFiadoRepo;
    private final MovimientoFiadoRepository movimientoFiadoRepo;
    private final UsuarioActualHelper usuarioActualHelper;
    private final BodegaService bodegaService;

    public FiadoService(
            ClienteFiadoRepository clienteFiadoRepo,
            MovimientoFiadoRepository movimientoFiadoRepo,
            UsuarioActualHelper usuarioActualHelper,
            BodegaService bodegaService
    ) {
        this.clienteFiadoRepo = clienteFiadoRepo;
        this.movimientoFiadoRepo = movimientoFiadoRepo;
        this.usuarioActualHelper = usuarioActualHelper;
        this.bodegaService = bodegaService;
    }

    protected void asignarAuditoria(MovimientoFiado movimiento) {
        if (movimiento != null) {
            movimiento.setRegistradoPor(usuarioActualHelper.obtenerNombreRegistrador());
            movimiento.setRolRegistrador(usuarioActualHelper.obtenerRolRegistrador());
        }
    }

    @Transactional(readOnly = true)
    public List<ClienteFiado> listarClientesActivos() {
        return clienteFiadoRepo.findByActivoTrueOrderBySaldoActualDesc();
    }

    /**
     * Fecha desde la que cada deudor no paga: su último abono o, si no ha abonado
     * desde que empezó la deuda actual, el primer fiado de esa deuda.
     */
    @Transactional(readOnly = true)
    public Map<Long, LocalDateTime> sinPagarDesde() {
        Map<Long, BigDecimal> saldos = new HashMap<>();
        Map<Long, LocalDateTime> desde = new HashMap<>();
        for (Object[] fila : movimientoFiadoRepo.movimientosDeDeudores()) {
            Long cliente = (Long) fila[0];
            boolean abono = fila[1] == MovimientoFiado.TipoMovimiento.ABONO;
            BigDecimal monto = (BigDecimal) fila[2];
            LocalDateTime fecha = (LocalDateTime) fila[3];
            BigDecimal saldo = saldos.merge(cliente, abono ? monto.negate() : monto, BigDecimal::add);
            if (saldo.signum() <= 0) {
                desde.remove(cliente);
            } else if (abono) {
                desde.put(cliente, fecha);
            } else {
                desde.putIfAbsent(cliente, fecha);
            }
        }
        return desde;
    }

    public record MovimientoDelDia(Long id, String tipo, BigDecimal monto, String nota, String cliente, LocalDateTime fecha) {}

    @Transactional(readOnly = true)
    public List<MovimientoDelDia> movimientosDeHoy() {
        LocalDateTime inicio = LocalDate.now().atStartOfDay();
        return movimientoFiadoRepo
                .findByFechaMovimientoBetweenOrderByFechaMovimientoDesc(inicio, inicio.plusDays(1).minusNanos(1))
                .stream()
                .map(m -> new MovimientoDelDia(m.getId(), m.getTipoMovimiento().name(), m.getMonto(), m.getNota(),
                        m.getCliente().getNombre(), m.getFechaMovimiento()))
                .toList();
    }

    @Transactional
    public ClienteFiado crearCliente(ClienteFiado cliente) {
        if (cliente == null || cliente.getNombre() == null || cliente.getNombre().isBlank()) {
            throw new IllegalArgumentException("El nombre del cliente es obligatorio");
        }

        if (cliente.getLimiteCredito() != null && cliente.getLimiteCredito().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("El límite de crédito no puede ser negativo");
        }

        cliente.setId(null);
        cliente.setNombre(cliente.getNombre().trim());
        cliente.setTelefono(normalizarTextoOpcional(cliente.getTelefono()));
        cliente.setReferencia(normalizarTextoOpcional(cliente.getReferencia()));
        cliente.setSaldoActual(BigDecimal.ZERO);
        cliente.setActivo(cliente.getActivo() != null ? cliente.getActivo() : true);
        cliente.setFechaActualizacion(LocalDateTime.now());

        return clienteFiadoRepo.save(cliente);
    }

    @Transactional
    public Optional<ClienteFiado> actualizarCliente(Long id, ClienteFiado datos) {
        return clienteFiadoRepo.findById(id).map(cliente -> {
            if (datos.getNombre() == null || datos.getNombre().isBlank()) {
                throw new IllegalArgumentException("El nombre del cliente es obligatorio");
            }

            if (datos.getLimiteCredito() != null && datos.getLimiteCredito().compareTo(BigDecimal.ZERO) < 0) {
                throw new IllegalArgumentException("El límite de crédito no puede ser negativo");
            }

            cliente.setNombre(datos.getNombre().trim());
            cliente.setTelefono(normalizarTextoOpcional(datos.getTelefono()));
            cliente.setReferencia(normalizarTextoOpcional(datos.getReferencia()));
            cliente.setLimiteCredito(datos.getLimiteCredito());
            cliente.setFechaActualizacion(LocalDateTime.now());

            return clienteFiadoRepo.save(cliente);
        });
    }

    @Transactional
    public Optional<Boolean> eliminarCliente(Long id) {
        return clienteFiadoRepo.findById(id).map(cliente -> {
            BigDecimal saldo = cliente.getSaldoActual() != null ? cliente.getSaldoActual() : BigDecimal.ZERO;
            if (saldo.compareTo(BigDecimal.ZERO) > 0) {
                throw new IllegalArgumentException(
                        "No se puede eliminar un cliente con deuda pendiente (S/ " + saldo + ")."
                );
            }

            cliente.setActivo(false);
            cliente.setFechaActualizacion(LocalDateTime.now());
            clienteFiadoRepo.save(cliente);
            return true;
        });
    }

    @Transactional(readOnly = true)
    public Object listarMovimientos(Long clienteId) {
        return bodegaService.listarMovimientosConDetalle(clienteId);
    }

    @Transactional
    public ClienteFiado registrarFiadoDirecto(RegistroFiadoDTO dto) {
        if (dto == null || dto.getClienteId() == null) {
            throw new IllegalArgumentException("El cliente es obligatorio para registrar el fiado");
        }

        if (dto.getMonto() == null || dto.getMonto().compareTo(new BigDecimal("0.01")) < 0) {
            throw new IllegalArgumentException("El monto del fiado debe ser de al menos S/ 0.01");
        }

        ClienteFiado cliente = clienteFiadoRepo.bloquearPorId(dto.getClienteId())
                .orElseThrow(() -> new IllegalArgumentException("Cliente de fiado no encontrado"));

        if (Boolean.FALSE.equals(cliente.getActivo())) {
            throw new IllegalStateException("El cliente '" + cliente.getNombre() + "' está inactivo");
        }

        BigDecimal saldoActual = cliente.getSaldoActual() != null ? cliente.getSaldoActual() : BigDecimal.ZERO;
        BigDecimal nuevoSaldo = saldoActual.add(dto.getMonto());

        if (cliente.getLimiteCredito() != null && nuevoSaldo.compareTo(cliente.getLimiteCredito()) > 0) {
            throw new IllegalArgumentException(
                    "El fiado supera el límite de crédito de S/ " + cliente.getLimiteCredito()
            );
        }

        cliente.setSaldoActual(nuevoSaldo);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado clienteGuardado = clienteFiadoRepo.save(cliente);

        MovimientoFiado movimiento = new MovimientoFiado();
        movimiento.setCliente(clienteGuardado);
        movimiento.setTipoMovimiento(MovimientoFiado.TipoMovimiento.CARGO);
        movimiento.setMonto(dto.getMonto());
        String notaLimpia = normalizarTextoOpcional(dto.getNota());
        movimiento.setNota(notaLimpia != null ? notaLimpia : "Fiado directo");
        movimiento.setFechaMovimiento(LocalDateTime.now());
        asignarAuditoria(movimiento);
        movimientoFiadoRepo.save(movimiento);

        return clienteGuardado;
    }

    @Transactional
    public ClienteFiado registrarAbono(AbonoFiadoDTO dto) {
        if (dto == null || dto.getClienteId() == null) {
            throw new IllegalArgumentException("El cliente es obligatorio para registrar el abono");
        }

        if (dto.getMonto() == null || dto.getMonto().compareTo(new BigDecimal("0.01")) < 0) {
            throw new IllegalArgumentException("El monto del abono debe ser de al menos S/ 0.01");
        }

        ClienteFiado cliente = clienteFiadoRepo.bloquearPorId(dto.getClienteId())
                .orElseThrow(() -> new IllegalArgumentException("Cliente de fiado no encontrado"));

        if (Boolean.FALSE.equals(cliente.getActivo())) {
            throw new IllegalStateException("El cliente '" + cliente.getNombre() + "' está inactivo");
        }

        BigDecimal saldoActual = cliente.getSaldoActual() != null ? cliente.getSaldoActual() : BigDecimal.ZERO;
        if (saldoActual.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException("El cliente '" + cliente.getNombre() + "' no tiene saldo pendiente");
        }

        if (dto.getMonto().compareTo(saldoActual) > 0) {
            throw new IllegalArgumentException(
                    "El abono (S/ " + dto.getMonto() + ") no puede superar el saldo pendiente (S/ " + saldoActual + ")"
            );
        }

        BigDecimal nuevoSaldo = saldoActual.subtract(dto.getMonto());
        cliente.setSaldoActual(nuevoSaldo);
        cliente.setFechaActualizacion(LocalDateTime.now());
        ClienteFiado clienteGuardado = clienteFiadoRepo.save(cliente);

        MovimientoFiado movimiento = new MovimientoFiado();
        movimiento.setCliente(clienteGuardado);
        movimiento.setTipoMovimiento(MovimientoFiado.TipoMovimiento.ABONO);
        movimiento.setMonto(dto.getMonto());
        movimiento.setNota(normalizarTextoOpcional(dto.getNota()) != null ? normalizarTextoOpcional(dto.getNota()) : "Abono");
        movimiento.setFechaMovimiento(LocalDateTime.now());
        asignarAuditoria(movimiento);
        movimientoFiadoRepo.save(movimiento);

        return clienteGuardado;
    }

    @Transactional
    public void eliminarMovimiento(Long movimientoId) {
        MovimientoFiado mov = movimientoFiadoRepo.findById(movimientoId)
                .orElseThrow(() -> new IllegalArgumentException("Movimiento de fiado no encontrado"));

        if (!mov.getFechaMovimiento().toLocalDate().isEqual(java.time.LocalDate.now())) {
            throw new IllegalStateException("Solo se pueden eliminar movimientos del día de hoy.");
        }

        // Si el movimiento vino de una venta (ej. se cobro "Fiado" desde Vender),
        // borrarlo aqui solo quitaria la deuda sin anular la venta ni devolver el
        // stock, dejando todo descuadrado. En ese caso hay que anular la venta
        // (eso si revierte stock y saldo correctamente) y no este movimiento suelto.
        if (mov.getVenta() != null) {
            throw new IllegalArgumentException(
                    "Este movimiento viene de una venta. Anula la venta (no el movimiento) " +
                            "para que se revierta bien el stock y el saldo."
            );
        }

        ClienteFiado cliente = mov.getCliente() != null
                ? clienteFiadoRepo.bloquearPorId(mov.getCliente().getId()).orElse(null)
                : null;
        if (cliente != null && mov.getMonto() != null) {
            BigDecimal saldoActual = cliente.getSaldoActual() != null ? cliente.getSaldoActual() : BigDecimal.ZERO;
            BigDecimal monto = mov.getMonto();

            if (mov.getTipoMovimiento() == MovimientoFiado.TipoMovimiento.ABONO) {
                cliente.setSaldoActual(saldoActual.add(monto));
            } else {
                BigDecimal nuevoSaldo = saldoActual.subtract(monto);
                cliente.setSaldoActual(nuevoSaldo.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : nuevoSaldo);
            }
            cliente.setFechaActualizacion(LocalDateTime.now());
            clienteFiadoRepo.save(cliente);
        }

        movimientoFiadoRepo.delete(mov);
    }

    private String normalizarTextoOpcional(String valor) {
        if (valor == null || valor.isBlank()) {
            return null;
        }
        return valor.trim();
    }
}