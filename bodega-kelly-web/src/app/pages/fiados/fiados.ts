import { Component, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, debounceTime } from 'rxjs';
import {
  BodegaApiService,
  ClienteFiado,
  MovimientoFiado,
  NuevoClienteFiadoDTO
} from '../../services/bodega-api.service';
import { TiempoRealService } from '../../services/tiempo-real.service';

@Component({
  selector: 'app-fiados',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './fiados.html',
  styleUrl: './fiados.css'
})
export class Fiados implements OnInit, OnDestroy {
  private api = inject(BodegaApiService);
  private tiempoReal = inject(TiempoRealService);
  private sseSub?: Subscription;

  clientes = signal<ClienteFiado[]>([]);
  busqueda = signal('');
  cargando = signal(false);
  guardando = signal(false);
  errorMsg = signal('');
  exitoMsg = signal('');
  private timerExito: any;

  mostrarFormulario = signal(false);
  nuevoCliente: NuevoClienteFiadoDTO = {
    nombre: '',
    telefono: '',
    referencia: '',
    limiteCredito: null
  };

  clienteEditando = signal<ClienteFiado | null>(null);
  formEdicionCliente: NuevoClienteFiadoDTO = {
    nombre: '',
    telefono: '',
    referencia: '',
    limiteCredito: null
  };

  clienteAEliminar = signal<ClienteFiado | null>(null);
  eliminando = signal(false);

  clienteSeleccionado = signal<ClienteFiado | null>(null);
  montoAbono: number | null = null;
  notaAbono = '';

  opcionesNotaAbono: string[] = [
    'Efectivo',
    'Yape',
    'Plin',
    'Otro...'
  ];
  mostrarNotaPersonalizada = false;
  notaPersonalizada = '';

  clienteHistorial = signal<ClienteFiado | null>(null);
  movimientos = signal<MovimientoFiado[]>([]);
  cargandoMovimientos = signal(false);

  totalDeuda = computed(() =>
    this.clientes().reduce((sum, c) => sum + Number(c.saldoActual ?? 0), 0)
  );

  clientesFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    if (!q) return this.clientes();
    return this.clientes().filter(c =>
      String(c.nombre || '').toLowerCase().includes(q) ||
      String(c.referencia || '').toLowerCase().includes(q) ||
      String(c.telefono || '').toLowerCase().includes(q)
    );
  });

  ngOnInit(): void {
    this.cargarClientes();

    this.sseSub = this.tiempoReal
      .escuchar('fiados')
      .pipe(debounceTime(250))
      .subscribe(() => {
        if (
          !this.cargando() &&
          !this.guardando() &&
          !this.eliminando() &&
          !this.mostrarFormulario() &&
          !this.clienteEditando() &&
          !this.clienteSeleccionado() &&
          !this.clienteAEliminar()
        ) {
          this.cargarClientes();
          const historialAbierto = this.clienteHistorial();
          if (historialAbierto && !this.cargandoMovimientos()) {
            this.cargarMovimientos(historialAbierto.id);
          }
        }
      });
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
    if (this.timerExito) {
      clearTimeout(this.timerExito);
    }
  }

  private mostrarPopupExito(mensaje: string): void {
    this.exitoMsg.set(mensaje);
    if (this.timerExito) {
      clearTimeout(this.timerExito);
    }
    this.timerExito = setTimeout(() => {
      this.exitoMsg.set('');
    }, 2400);
  }

  cerrarAvisoPopup(): void {
    this.errorMsg.set('');
  }

  obtenerIniciales(nombre?: string | null): string {
    const limpio = (nombre || '').trim();
    if (!limpio) return '?';
    const partes = limpio.split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return `${partes[0][0] || ''}${partes[1][0] || ''}`.toUpperCase();
  }

  obtenerIconoNotaAbono(opcion: string): string {
    if (opcion === 'Efectivo') return 'bi-cash-coin';
    if (opcion === 'Yape') return 'bi-phone-vibrate-fill';
    if (opcion === 'Plin') return 'bi-phone-fill';
    return 'bi-pencil-square';
  }

  cargarClientes(): void {
    this.cargando.set(true);
    this.errorMsg.set('');
    this.api.listarClientesFiado().subscribe({
      next: (res) => {
        this.clientes.set(res || []);
        this.cargando.set(false);
      },
      error: () => {
        this.errorMsg.set('No se pudo cargar la lista de fiados. Verifica que el backend esté activo.');
        this.cargando.set(false);
      }
    });
  }

  abrirNuevoCliente(): void {
    this.nuevoCliente = {
      nombre: '',
      telefono: '',
      referencia: '',
      limiteCredito: null
    };
    this.errorMsg.set('');
    this.mostrarFormulario.set(true);
  }

  cerrarNuevoCliente(): void {
    this.mostrarFormulario.set(false);
    this.errorMsg.set('');
    this.cargarClientes();
  }

  guardarCliente(): void {
    if (!this.nuevoCliente.nombre.trim()) {
      this.errorMsg.set('Ingresa el nombre del cliente.');
      return;
    }

    this.guardando.set(true);
    this.errorMsg.set('');
    const nombreGuardado = this.nuevoCliente.nombre.trim();

    this.api.crearClienteFiado({
      nombre: nombreGuardado,
      telefono: this.nuevoCliente.telefono?.trim() || null,
      referencia: this.nuevoCliente.referencia?.trim() || null,
      limiteCredito: this.nuevoCliente.limiteCredito ?? null
    }).subscribe({
      next: () => {
        this.nuevoCliente = { nombre: '', telefono: '', referencia: '', limiteCredito: null };
        this.mostrarFormulario.set(false);
        this.errorMsg.set('');
        this.guardando.set(false);
        this.cargarClientes();
        this.mostrarPopupExito(`Cliente "${nombreGuardado}" registrado`);
      },
      error: (err) => {
        const msg =
          typeof err?.error === 'string' && err.error.trim()
            ? err.error.trim()
            : err?.error?.message || 'Error al guardar el cliente de fiado.';
        this.errorMsg.set(msg);
        this.guardando.set(false);
      }
    });
  }

  abrirEditarCliente(cliente: ClienteFiado): void {
    this.clienteEditando.set(cliente);
    this.formEdicionCliente = {
      nombre: cliente.nombre || '',
      telefono: cliente.telefono || '',
      referencia: cliente.referencia || '',
      limiteCredito: cliente.limiteCredito ?? null
    };
    this.errorMsg.set('');
  }

  cerrarEditarCliente(): void {
    this.clienteEditando.set(null);
    this.errorMsg.set('');
    this.cargarClientes();
  }

  guardarEdicionCliente(): void {
    const cliente = this.clienteEditando();
    if (!cliente) return;

    if (!this.formEdicionCliente.nombre.trim()) {
      this.errorMsg.set('El nombre del cliente no puede estar vacío.');
      return;
    }

    this.guardando.set(true);
    this.errorMsg.set('');
    const nombreActualizado = this.formEdicionCliente.nombre.trim();

    this.api.actualizarClienteFiado(cliente.id, {
      nombre: nombreActualizado,
      telefono: this.formEdicionCliente.telefono?.trim() || null,
      referencia: this.formEdicionCliente.referencia?.trim() || null,
      limiteCredito: this.formEdicionCliente.limiteCredito ?? null
    }).subscribe({
      next: () => {
        this.guardando.set(false);
        this.clienteEditando.set(null);
        this.errorMsg.set('');
        this.cargarClientes();
        this.mostrarPopupExito(`Datos de "${nombreActualizado}" actualizados`);
      },
      error: (err) => {
        this.guardando.set(false);
        const msg =
          typeof err?.error === 'string' && err.error.trim()
            ? err.error.trim()
            : err?.error?.message || 'No se pudieron actualizar los datos del cliente.';
        this.errorMsg.set(msg);
      }
    });
  }

  pedirConfirmarEliminarCliente(cliente: ClienteFiado): void {
    if (Number(cliente.saldoActual ?? 0) > 0) {
      this.errorMsg.set(`No puedes eliminar a "${cliente.nombre}" porque aún debe S/ ${Number(cliente.saldoActual).toFixed(2)}.`);
      return;
    }
    this.errorMsg.set('');
    this.clienteAEliminar.set(cliente);
  }

  cerrarConfirmarEliminar(): void {
    this.clienteAEliminar.set(null);
    this.eliminando.set(false);
    this.cargarClientes();
  }

  confirmarEliminarCliente(): void {
    const cliente = this.clienteAEliminar();
    if (!cliente) return;

    this.eliminando.set(true);
    const nombreEliminado = cliente.nombre;

    this.api.eliminarClienteFiado(cliente.id).subscribe({
      next: () => {
        this.eliminando.set(false);
        this.clienteAEliminar.set(null);
        this.clienteEditando.set(null);
        if (this.clienteHistorial()?.id === cliente.id) {
          this.clienteHistorial.set(null);
          this.movimientos.set([]);
        }
        this.cargarClientes();
        this.mostrarPopupExito(`Cliente "${nombreEliminado}" eliminado`);
      },
      error: (err) => {
        this.eliminando.set(false);
        this.clienteAEliminar.set(null);
        const msg =
          typeof err?.error === 'string' && err.error.trim()
            ? err.error.trim()
            : err?.error?.message || 'No se pudo eliminar el cliente.';
        this.errorMsg.set(msg);
      }
    });
  }

  abrirAbono(cliente: ClienteFiado): void {
    this.clienteSeleccionado.set(cliente);
    this.montoAbono = null;
    this.notaAbono = 'Efectivo';
    this.mostrarNotaPersonalizada = false;
    this.notaPersonalizada = '';
    this.errorMsg.set('');
  }

  cerrarAbono(): void {
    this.clienteSeleccionado.set(null);
    this.montoAbono = null;
    this.notaAbono = '';
    this.mostrarNotaPersonalizada = false;
    this.notaPersonalizada = '';
    this.cargarClientes();
  }

  seleccionarNotaAbono(opcion: string): void {
    if (opcion === 'Otro...') {
      this.mostrarNotaPersonalizada = true;
      this.notaAbono = 'Otro...';
      this.notaPersonalizada = '';
    } else {
      this.mostrarNotaPersonalizada = false;
      this.notaPersonalizada = '';
      this.notaAbono = opcion;
    }
  }

  confirmarAbono(): void {
    const cliente = this.clienteSeleccionado();
    if (!cliente || !this.montoAbono || this.montoAbono <= 0) {
      this.errorMsg.set('Ingresa un monto de abono mayor a 0.');
      return;
    }

    const saldoActual = Number(cliente.saldoActual ?? 0);
    if (Number(this.montoAbono) > saldoActual) {
      this.errorMsg.set(
        `El monto ingresado (S/ ${Number(this.montoAbono).toFixed(2)}) excede la deuda pendiente (S/ ${saldoActual.toFixed(2)}).`
      );
      return;
    }

    this.guardando.set(true);
    this.errorMsg.set('');
    const montoPagado = Number(this.montoAbono);

    const notaFinal =
      this.notaAbono === 'Otro...'
        ? (this.notaPersonalizada.trim() || 'Abono en mostrador')
        : (this.notaAbono.trim() || 'Efectivo');

    this.api.registrarAbonoFiado({
      clienteId: cliente.id,
      monto: montoPagado,
      nota: notaFinal
    }).subscribe({
      next: () => {
        this.guardando.set(false);
        const clienteIdActual = cliente.id;
        this.clienteSeleccionado.set(null);
        this.montoAbono = null;
        this.notaAbono = '';
        this.mostrarNotaPersonalizada = false;
        this.notaPersonalizada = '';
        this.cargarClientes();
        if (this.clienteHistorial()?.id === clienteIdActual) {
          this.cargarMovimientos(clienteIdActual);
        }
        this.mostrarPopupExito(`Abono de S/ ${montoPagado.toFixed(2)} registrado`);
      },
      error: (err) => {
        const msg =
          typeof err?.error === 'string' && err.error.trim()
            ? err.error.trim()
            : err?.error?.message || 'El monto del abono excede la deuda pendiente o no se pudo registrar.';
        this.errorMsg.set(msg);
        this.guardando.set(false);
      }
    });
  }

  toggleHistorial(cliente: ClienteFiado): void {
    if (this.clienteHistorial()?.id === cliente.id) {
      this.clienteHistorial.set(null);
      this.movimientos.set([]);
      return;
    }
    this.clienteHistorial.set(cliente);
    this.cargarMovimientos(cliente.id);
  }

  private cargarMovimientos(clienteId: number): void {
    this.cargandoMovimientos.set(true);
    this.api.obtenerMovimientosFiado(clienteId).subscribe({
      next: (data) => {
        this.movimientos.set(Array.isArray(data) ? data : []);
        this.cargandoMovimientos.set(false);
      },
      error: () => {
        this.errorMsg.set('No se pudo cargar el historial de movimientos.');
        this.cargandoMovimientos.set(false);
      }
    });
  }

  obtenerTipoMov(mov: MovimientoFiado): string {
    return (mov.tipoMovimiento || mov.tipo || '').toUpperCase();
  }

  obtenerNotaMov(mov: MovimientoFiado): string {
    const texto = (mov.nota || mov.observacion || '').trim();
    if (texto) return texto;
    return this.obtenerTipoMov(mov) === 'ABONO' ? 'Abono registrado' : 'Consumo fiado';
  }

  private formatearTelefonoPeru(telefono?: string | null): string {
    const digitos = (telefono || '').replace(/\D/g, '');
    if (!digitos) return '';
    if (digitos.startsWith('51') && digitos.length >= 11) return digitos;
    if (digitos.length === 9) return `51${digitos}`;
    return digitos;
  }

  enviarEstadoCuentaWhatsApp(cliente: ClienteFiado): void {
    const saldo = Number(cliente.saldoActual ?? 0).toFixed(2);
    let detalleTexto = '';

    if (this.clienteHistorial()?.id === cliente.id && this.movimientos().length > 0) {
      const ultimos = this.movimientos().slice(0, 5);
      const lineas = ultimos.map(m => {
        const esAbono = this.obtenerTipoMov(m) === 'ABONO';
        const signo = esAbono ? '-' : '+';
        const items = m.items || [];
        const productosStr =
          items.length > 0
            ? items.map(i => `${i.cantidad}x ${i.productoNombre}`).join(', ')
            : this.obtenerNotaMov(m);
        return `• ${signo}S/ ${Number(m.monto).toFixed(2)} (${productosStr})`;
      });
      detalleTexto = `\n\n*Últimos movimientos:*\n${lineas.join('\n')}`;
    }

    const mensaje =
      `Hola ${cliente.nombre}, te compartimos tu estado de cuenta de *Bodega Kelly*:\n` +
      `• Saldo pendiente total: *S/ ${saldo}*` +
      `${detalleTexto}\n\n` +
      `¡Gracias por tu preferencia!`;

    const numero = this.formatearTelefonoPeru(cliente.telefono);
    const url = numero
      ? `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`
      : `https://wa.me/?text=${encodeURIComponent(mensaje)}`;

    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export { Fiados as FiadosComponent };