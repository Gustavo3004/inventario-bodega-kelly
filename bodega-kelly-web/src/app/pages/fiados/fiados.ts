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

interface ProductoSugerencia {
  id: number;
  nombre: string;
  precioVentaActual: number;
  unidadMedida?: string;
  busqueda: string;
}

interface FilaFiadoItem {
  uid: number;
  texto: string;
  productoElegido: ProductoSugerencia | null;
  cantidad: number;
  precioUnitario: number;
  precioTexto: string;
  subtotal: number;
  subtotalTexto: string;
}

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
  private siguienteFilaUid = 1;

  clientes = signal<ClienteFiado[]>([]);
  productos = signal<ProductoSugerencia[]>([]);
  clientesExpandidosMovil = signal<Record<number, boolean>>({});
  busqueda = signal('');
  orden = signal<'deuda' | 'antiguo' | 'nombre'>('deuda');
  ordenAbierto = signal(false);
  readonly opcionesOrden = [
    { valor: 'deuda', texto: 'Deben más' },
    { valor: 'antiguo', texto: 'Sin pagar hace más' },
    { valor: 'nombre', texto: 'Nombre A-Z' }
  ] as const;
  nombreOrden = computed(() => this.opcionesOrden.find(o => o.valor === this.orden())!.texto);
  soloDeudores = signal(false);
  sinPagarDesde = signal<Record<number, string>>({});
  pagina = signal(1);
  private readonly porPagina = 20;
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

  movimientoAEliminar = signal<{ cliente: ClienteFiado; mov: MovimientoFiado } | null>(null);

  clienteSinDeudaAviso = signal<ClienteFiado | null>(null);

  qrAmpliado = signal(false);

  clienteParaFiado = signal<ClienteFiado | null>(null);
  filasFiado = signal<FilaFiadoItem[]>([]);
  filaActivaIndex = signal<number | null>(null);
  montoFiado: number | string | null = null;
  notaExtraFiado = '';

  clienteSeleccionado = signal<ClienteFiado | null>(null);
  montoPago: number | null = null;
  notaPago = '';
  qrYapePlinError = false;

  opcionesNotaPago: string[] = [
    'Efectivo',
    'Yape / Plin',
    'Otro...'
  ];
  mostrarNotaPersonalizada = false;
  notaPersonalizada = '';

  clienteHistorial = signal<ClienteFiado | null>(null);
  movimientos = signal<MovimientoFiado[]>([]);
  cargandoMovimientos = signal(false);

  selectorFila = signal<number | null>(null);
  selectorTexto = signal('');

  // Buscador de productos: coinciden todas las palabras, en cualquier orden.
  resultadosSelector = computed(() => {
    const palabras = this.normalizarTexto(this.selectorTexto()).split(/\s+/).filter(Boolean);
    return this.productos()
      .filter(p => palabras.every(w => p.busqueda.includes(w)))
      .slice(0, 30);
  });

  totalDeuda = computed(() =>
    this.clientes().reduce((sum, c) => sum + Number(c.saldoActual ?? 0), 0)
  );

  clientesFiltrados = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    const lista = this.clientes().filter(c =>
      (!this.soloDeudores() || Number(c.saldoActual ?? 0) > 0) &&
      (!q ||
        String(c.nombre || '').toLowerCase().includes(q) ||
        String(c.referencia || '').toLowerCase().includes(q) ||
        String(c.telefono || '').toLowerCase().includes(q))
    );
    const porDeuda = (a: ClienteFiado, b: ClienteFiado) => Number(b.saldoActual ?? 0) - Number(a.saldoActual ?? 0);
    if (this.orden() === 'nombre') {
      return lista.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    }
    if (this.orden() === 'antiguo') {
      const desde = this.sinPagarDesde();
      // Sin fecha (no debe nada) va al final.
      return lista.sort((a, b) => (desde[a.id] || '9999').localeCompare(desde[b.id] || '9999') || porDeuda(a, b));
    }
    return lista.sort(porDeuda);
  });

  totalPaginas = computed(() => Math.max(1, Math.ceil(this.clientesFiltrados().length / this.porPagina)));
  paginaActual = computed(() => Math.min(this.pagina(), this.totalPaginas()));
  clientesVisibles = computed(() => {
    const inicio = (this.paginaActual() - 1) * this.porPagina;
    return this.clientesFiltrados().slice(inicio, inicio + this.porPagina);
  });

  irAPagina(pagina: number, ancla: HTMLElement): void {
    this.pagina.set(pagina);
    setTimeout(() => ancla.scrollIntoView({ block: 'start' }));
  }

  cambiarBusqueda(texto: string): void {
    this.busqueda.set(texto);
    this.pagina.set(1);
  }

  cambiarOrden(orden: 'deuda' | 'antiguo' | 'nombre'): void {
    this.orden.set(orden);
    this.ordenAbierto.set(false);
    this.pagina.set(1);
  }

  alternarSoloDeudores(): void {
    this.soloDeudores.set(!this.soloDeudores());
    this.pagina.set(1);
  }

  diasSinPagar(cliente: ClienteFiado): number | null {
    const fecha = this.sinPagarDesde()[cliente.id];
    if (!fecha || Number(cliente.saldoActual ?? 0) <= 0) return null;
    const inicio = new Date(fecha.slice(0, 19)).setHours(0, 0, 0, 0);
    return Math.max(0, Math.round((new Date().setHours(0, 0, 0, 0) - inicio) / 86400000));
  }

  textoSinPagar(dias: number): string {
    if (dias === 0) return 'Desde hoy';
    return dias === 1 ? '1 día sin pagar' : `${dias} días sin pagar`;
  }

  totalAcumuladoFilasFiado = computed(() =>
    Number(
      this.filasFiado()
        .reduce((acc, f) => acc + Number(f.subtotal ?? 0), 0)
        .toFixed(2)
    )
  );

  ngOnInit(): void {
    // El catálogo se pide recién al abrir "Fiar": son miles de productos.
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
          !this.clienteParaFiado() &&
          !this.clienteAEliminar() &&
          !this.movimientoAEliminar() &&
          !this.clienteSinDeudaAviso() &&
          !this.qrAmpliado()
        ) {
          this.cargarClientes(true, true);
          const historialAbierto = this.clienteHistorial();
          if (historialAbierto && !this.cargandoMovimientos()) {
            this.cargarMovimientos(historialAbierto.id, true);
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

  estaExpandidoMovil(clienteId: number): boolean {
    return !!this.clientesExpandidosMovil()[clienteId];
  }

  toggleAccionesMovil(clienteId: number): void {
    const actual = this.clientesExpandidosMovil();
    this.clientesExpandidosMovil.set({
      ...actual,
      [clienteId]: !actual[clienteId]
    });
    if (actual[clienteId] && this.clienteHistorial()?.id === clienteId) {
      this.clienteHistorial.set(null);
      this.movimientos.set([]);
    }
  }

  private crearFilaVacia(): FilaFiadoItem {
    return {
      uid: this.siguienteFilaUid++,
      texto: '',
      productoElegido: null,
      cantidad: 1,
      precioUnitario: 0,
      precioTexto: '0.00',
      subtotal: 0,
      subtotalTexto: '0.00'
    };
  }

  private normalizarTexto(texto: string): string {
    return texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
  }

  private cargarProductosSugerencia(forzarRed = false): void {
    this.api.listarProductosActivos(forzarRed).subscribe({
      next: (lista) => {
        const mapeados: ProductoSugerencia[] = (lista || []).map((p: any) => ({
          id: p.id,
          nombre: String(p.nombre || ''),
          precioVentaActual: Number(p.precioVentaActual ?? p.precioVenta ?? 0),
          unidadMedida: p.unidadMedida,
          busqueda: this.normalizarTexto(String(p.nombre || ''))
        }));
        this.productos.set(mapeados);
      },
      error: () => {
        this.productos.set([]);
      }
    });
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

  cerrarAvisoSinDeuda(): void {
    this.clienteSinDeudaAviso.set(null);
  }

  abrirQrAmpliado(): void {
    if (!this.obtenerRutaQrYapePlin()) return;
    this.qrAmpliado.set(true);
  }

  cerrarQrAmpliado(): void {
    this.qrAmpliado.set(false);
  }

  obtenerIniciales(nombre?: string | null): string {
    const limpio = (nombre || '').trim();
    if (!limpio) return '?';
    const partes = limpio.split(/\s+/);
    if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
    return `${partes[0][0] || ''}${partes[1][0] || ''}`.toUpperCase();
  }

  obtenerIconoNotaPago(opcion: string): string {
    if (opcion === 'Efectivo') return 'bi-cash-coin';
    if (opcion === 'Yape / Plin') return 'bi-phone-vibrate';
    return 'bi-pencil-square';
  }

  obtenerMontoPagoReactivo(): number {
    const val = Number(this.montoPago ?? 0);
    if (!Number.isFinite(val) || val <= 0) return 0;
    return Number(val.toFixed(2));
  }

  obtenerRutaQrYapePlin(): string | null {
    return this.qrYapePlinError ? null : '/pagos/qr-yape-plin.png';
  }

  reintentarQrYapePlin(): void {
    this.qrYapePlinError = false;
  }

  cargarClientes(forzarRed = false, silencioso = false): void {
    if (!silencioso && this.clientes().length === 0) {
      this.cargando.set(true);
    }
    this.errorMsg.set('');
    this.api.obtenerSinPagarDesde().subscribe({
      next: (mapa) => this.sinPagarDesde.set(mapa || {}),
      // Dato complementario: si falla, la lista funciona igual.
      error: () => {}
    });
    this.api.listarClientesFiado(forzarRed).subscribe({
      next: (res) => {
        this.clientes.set(res || []);
        this.cargando.set(false);
      },
      error: () => {
        if (this.clientes().length === 0) {
          this.errorMsg.set('No se pudo cargar la lista de fiados. Verifica que el backend esté activo.');
        }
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
    this.cargarClientes(false, true);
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
        this.cargarClientes(true, true);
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
    this.cargarClientes(false, true);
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
        this.cargarClientes(true, true);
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
    this.cargarClientes(false, true);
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
        this.cargarClientes(true, true);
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

  abrirFiado(cliente: ClienteFiado): void {
    this.cargarProductosSugerencia();
    this.clienteParaFiado.set(cliente);
    this.filasFiado.set([this.crearFilaVacia()]);
    this.filaActivaIndex.set(0);
    this.montoFiado = null;
    this.notaExtraFiado = '';
    this.errorMsg.set('');
  }

  cerrarFiado(): void {
    this.selectorFila.set(null);
    this.clienteParaFiado.set(null);
    this.filasFiado.set([]);
    this.filaActivaIndex.set(null);
    this.montoFiado = null;
    this.notaExtraFiado = '';
    this.cargarClientes(false, true);
  }

  agregarFilaFiado(): void {
    const nuevas = [...this.filasFiado(), this.crearFilaVacia()];
    this.filasFiado.set(nuevas);
    this.filaActivaIndex.set(nuevas.length - 1);
  }

  limpiarFilaFiado(index: number): void {
    this.errorMsg.set('');
    const actualizadas = this.filasFiado().map((f, i) =>
      i === index ? { ...this.crearFilaVacia(), uid: f.uid } : f
    );
    this.filasFiado.set(actualizadas);
    this.filaActivaIndex.set(index);
    const total = this.totalAcumuladoFilasFiado();
    this.montoFiado = total > 0 ? total.toFixed(2) : null;
  }

  quitarFilaFiado(index: number): void {
    const actuales = this.filasFiado();
    if (actuales.length <= 1) {
      this.filasFiado.set([this.crearFilaVacia()]);
      this.filaActivaIndex.set(0);
    } else {
      this.filasFiado.set(actuales.filter((_, i) => i !== index));
      this.filaActivaIndex.set(null);
    }
    this.sincronizarMontoConFilas();
  }

  abrirSelector(index: number): void {
    this.selectorTexto.set('');
    this.selectorFila.set(index);
  }

  cerrarSelector(): void {
    this.selectorFila.set(null);
  }

  elegirProducto(prod: ProductoSugerencia): void {
    const index = this.selectorFila();
    if (index === null) return;
    this.seleccionarProductoFila(index, prod);
    this.cerrarSelector();
  }

  // Algo que no está en el catálogo: se anota con su nombre y se escribe el precio a mano.
  usarTextoLibre(): void {
    const index = this.selectorFila();
    if (index === null) return;
    this.onEscribirFilaFiado(index, this.selectorTexto().trim());
    this.cerrarSelector();
  }

  cambiarCantidad(index: number, paso: number): void {
    const actual = Number(this.filasFiado()[index]?.cantidad ?? 1);
    this.onCambiarCantidadFila(index, Math.max(1, actual + paso));
  }

  onEscribirFilaFiado(index: number, valor: string): void {
    this.errorMsg.set('');
    this.filaActivaIndex.set(index);
    const actualizadas = this.filasFiado().map((f, i) => {
      if (i !== index) return f;
      const elegido = f.productoElegido;
      const sigueCoincidiendo =
        elegido && this.normalizarTexto(valor.trim()) === this.normalizarTexto(elegido.nombre);
      const prodFinal = sigueCoincidiendo ? elegido : null;
      const cant = Number(f.cantidad ?? 1) > 0 ? Number(f.cantidad) : 1;
      const precioUnit = prodFinal ? Number(prodFinal.precioVentaActual ?? 0) : f.precioUnitario;
      const subtotal = Number((precioUnit * cant).toFixed(2));
      return {
        ...f,
        texto: valor,
        productoElegido: prodFinal,
        precioUnitario: precioUnit,
        precioTexto: prodFinal ? precioUnit.toFixed(2) : f.precioTexto,
        subtotal,
        subtotalTexto: prodFinal ? subtotal.toFixed(2) : f.subtotalTexto
      };
    });
    this.filasFiado.set(actualizadas);
  }

  seleccionarProductoFila(index: number, prod: ProductoSugerencia): void {
    this.errorMsg.set('');
    this.filaActivaIndex.set(null);
    const actualizadas = this.filasFiado().map((f, i) => {
      if (i !== index) return f;
      const cant = Number(f.cantidad ?? 1) > 0 ? Number(f.cantidad) : 1;
      const precioUnit = Number(Number(prod.precioVentaActual ?? 0).toFixed(2));
      const subtotal = Number((precioUnit * cant).toFixed(2));
      return {
        ...f,
        texto: prod.nombre,
        productoElegido: prod,
        cantidad: cant,
        precioUnitario: precioUnit,
        precioTexto: precioUnit.toFixed(2),
        subtotal,
        subtotalTexto: subtotal.toFixed(2)
      };
    });
    this.filasFiado.set(actualizadas);
    this.sincronizarMontoConFilas();
  }

  onCambiarCantidadFila(index: number, valor: any): void {
    this.errorMsg.set('');
    const cantNum = Number(valor);
    const cantValida = cantNum > 0 ? cantNum : 1;
    const actualizadas = this.filasFiado().map((f, i) => {
      if (i !== index) return f;
      const subtotal = Number((Number(f.precioUnitario ?? 0) * cantValida).toFixed(2));
      return {
        ...f,
        cantidad: cantValida,
        subtotal,
        subtotalTexto: subtotal.toFixed(2)
      };
    });
    this.filasFiado.set(actualizadas);
    this.sincronizarMontoConFilas();
  }

  onCambiarPrecioFila(index: number, valor: string): void {
    this.errorMsg.set('');
    const limpio = String(valor ?? '').replace(',', '.');
    const num = parseFloat(limpio);
    const precioValido = !isNaN(num) && num >= 0 ? Number(num.toFixed(2)) : 0;
    const actualizadas = this.filasFiado().map((f, i) => {
      if (i !== index) return f;
      const cant = Number(f.cantidad ?? 1) > 0 ? Number(f.cantidad) : 1;
      const subtotal = Number((precioValido * cant).toFixed(2));
      return {
        ...f,
        precioUnitario: precioValido,
        precioTexto: limpio,
        subtotal,
        subtotalTexto: subtotal.toFixed(2)
      };
    });
    this.filasFiado.set(actualizadas);
    this.sincronizarMontoConFilas();
  }

  onBlurPrecioFila(index: number): void {
    const actualizadas = this.filasFiado().map((f, i) => {
      if (i !== index) return f;
      const num = parseFloat(String(f.precioTexto ?? '').replace(',', '.'));
      const precioValido = !isNaN(num) && num >= 0 ? Number(num.toFixed(2)) : 0;
      const cant = Number(f.cantidad ?? 1) > 0 ? Number(f.cantidad) : 1;
      const subtotal = Number((precioValido * cant).toFixed(2));
      return {
        ...f,
        precioUnitario: precioValido,
        precioTexto: precioValido.toFixed(2),
        subtotal,
        subtotalTexto: subtotal.toFixed(2)
      };
    });
    this.filasFiado.set(actualizadas);
    this.sincronizarMontoConFilas();
  }

  onCambiarSubtotalFila(index: number, valor: string): void {
    this.errorMsg.set('');
    const limpio = String(valor ?? '').replace(',', '.');
    const num = parseFloat(limpio);
    const subtotalValido = !isNaN(num) && num >= 0 ? Number(num.toFixed(2)) : 0;
    const actualizadas = this.filasFiado().map((f, i) => {
      if (i !== index) return f;
      const cant = Number(f.cantidad ?? 1) > 0 ? Number(f.cantidad) : 1;
      const precioEquiv = Number((subtotalValido / cant).toFixed(2));
      return {
        ...f,
        precioUnitario: precioEquiv,
        precioTexto: precioEquiv.toFixed(2),
        subtotal: subtotalValido,
        subtotalTexto: limpio
      };
    });
    this.filasFiado.set(actualizadas);
    this.sincronizarMontoConFilas();
  }

  onBlurSubtotalFila(index: number): void {
    const actualizadas = this.filasFiado().map((f, i) => {
      if (i !== index) return f;
      const num = parseFloat(String(f.subtotalTexto ?? '').replace(',', '.'));
      const val = !isNaN(num) && num >= 0 ? Number(num.toFixed(2)) : 0;
      const cant = Number(f.cantidad ?? 1) > 0 ? Number(f.cantidad) : 1;
      const precioEquiv = Number((val / cant).toFixed(2));
      return {
        ...f,
        precioUnitario: precioEquiv,
        precioTexto: precioEquiv.toFixed(2),
        subtotal: val,
        subtotalTexto: val.toFixed(2)
      };
    });
    this.filasFiado.set(actualizadas);
    this.sincronizarMontoConFilas();
  }

  private sincronizarMontoConFilas(): void {
    const total = this.totalAcumuladoFilasFiado();
    if (total > 0) {
      this.montoFiado = total.toFixed(2);
    }
  }

  confirmarFiado(): void {
    const cliente = this.clienteParaFiado();
    const montoFinal = Number(this.montoFiado);
    if (!cliente || isNaN(montoFinal) || montoFinal <= 0) {
      this.errorMsg.set('Ingresa el monto final del fiado mayor a 0.');
      return;
    }

    const saldoActual = Number(cliente.saldoActual ?? 0);
    if (cliente.limiteCredito != null && saldoActual + montoFinal > Number(cliente.limiteCredito)) {
      this.errorMsg.set(
        `Supera el límite de crédito de S/ ${Number(cliente.limiteCredito).toFixed(2)}.`
      );
      return;
    }

    const partesProductos = this.filasFiado()
      .map(f => {
        const nombre = f.texto.trim();
        if (!nombre) return '';
        const cant = Number(f.cantidad ?? 1) > 0 ? Number(f.cantidad) : 1;
        return cant > 1 ? `${cant}x ${nombre}` : nombre;
      })
      .filter(Boolean);

    const extra = this.notaExtraFiado.trim();
    let descripcion = partesProductos.join(', ');
    if (extra) {
      descripcion = descripcion ? `${descripcion} - ${extra}` : extra;
    }
    if (!descripcion) {
      descripcion = 'Fiado directo';
    }

    this.guardando.set(true);
    this.errorMsg.set('');

    this.api.registrarFiadoDirecto({
      clienteId: cliente.id,
      monto: montoFinal,
      nota: descripcion
    }).subscribe({
      next: () => {
        this.guardando.set(false);
        const clienteIdActual = cliente.id;
        this.clienteParaFiado.set(null);
        this.filasFiado.set([]);
        this.filaActivaIndex.set(null);
        this.montoFiado = null;
        this.notaExtraFiado = '';
        this.cargarClientes(true, true);
        if (this.clienteHistorial()?.id === clienteIdActual) {
          this.cargarMovimientos(clienteIdActual, true);
        }
        this.mostrarPopupExito(`Fiado de S/ ${montoFinal.toFixed(2)} registrado`);
      },
      error: (err) => {
        const msg =
          typeof err?.error === 'string' && err.error.trim()
            ? err.error.trim()
            : err?.error?.message || 'No se pudo registrar el fiado.';
        this.errorMsg.set(msg);
        this.guardando.set(false);
      }
    });
  }

  abrirPago(cliente: ClienteFiado): void {
    const saldoActual = Number(cliente.saldoActual ?? 0);
    if (saldoActual <= 0) {
      this.errorMsg.set('');
      this.clienteSinDeudaAviso.set(cliente);
      return;
    }

    this.clienteSeleccionado.set(cliente);
    this.montoPago = null;
    this.notaPago = 'Efectivo';
    this.qrAmpliado.set(false);
    this.qrYapePlinError = false;
    this.mostrarNotaPersonalizada = false;
    this.notaPersonalizada = '';
    this.errorMsg.set('');
  }

  cerrarPago(): void {
    this.qrAmpliado.set(false);
    this.clienteSeleccionado.set(null);
    this.montoPago = null;
    this.notaPago = '';
    this.qrYapePlinError = false;
    this.mostrarNotaPersonalizada = false;
    this.notaPersonalizada = '';
    this.cargarClientes(false, true);
  }

  seleccionarNotaPago(opcion: string): void {
    if (opcion === 'Otro...') {
      this.qrAmpliado.set(false);
      this.mostrarNotaPersonalizada = true;
      this.notaPago = 'Otro...';
      this.notaPersonalizada = '';
    } else {
      this.mostrarNotaPersonalizada = false;
      this.notaPersonalizada = '';
      this.notaPago = opcion;
      if (opcion === 'Yape / Plin') {
        this.reintentarQrYapePlin();
      } else {
        this.qrAmpliado.set(false);
      }
    }
  }

  confirmarPago(): void {
    const cliente = this.clienteSeleccionado();
    if (!cliente || !this.montoPago || this.montoPago <= 0) {
      this.errorMsg.set('Ingresa un monto de pago mayor a 0.');
      return;
    }

    const saldoActual = Number(cliente.saldoActual ?? 0);
    if (Number(this.montoPago) > saldoActual) {
      this.errorMsg.set(
        `El monto ingresado (S/ ${Number(this.montoPago).toFixed(2)}) excede la deuda pendiente (S/ ${saldoActual.toFixed(2)}).`
      );
      return;
    }

    this.guardando.set(true);
    this.errorMsg.set('');
    const montoPagado = Number(this.montoPago);

    const notaFinal =
      this.notaPago === 'Otro...'
        ? (this.notaPersonalizada.trim() || 'Pago en mostrador')
        : (this.notaPago.trim() || 'Efectivo');

    this.api.registrarAbonoFiado({
      clienteId: cliente.id,
      monto: montoPagado,
      nota: notaFinal
    }).subscribe({
      next: () => {
        this.guardando.set(false);
        const clienteIdActual = cliente.id;
        this.qrAmpliado.set(false);
        this.clienteSeleccionado.set(null);
        this.montoPago = null;
        this.notaPago = '';
        this.qrYapePlinError = false;
        this.mostrarNotaPersonalizada = false;
        this.notaPersonalizada = '';
        this.cargarClientes(true, true);
        if (this.clienteHistorial()?.id === clienteIdActual) {
          this.cargarMovimientos(clienteIdActual, true);
        }
        this.mostrarPopupExito(`Pago de S/ ${montoPagado.toFixed(2)} registrado`);
      },
      error: (err) => {
        const msg =
          typeof err?.error === 'string' && err.error.trim()
            ? err.error.trim()
            : err?.error?.message || 'El monto del pago excede la deuda pendiente o no se pudo registrar.';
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

  pedirConfirmarEliminarMovimiento(cliente: ClienteFiado, mov: MovimientoFiado): void {
    if (!mov?.id) return;
    this.errorMsg.set('');
    this.movimientoAEliminar.set({ cliente, mov });
  }

  cerrarConfirmarEliminarMovimiento(): void {
    if (this.guardando()) return;
    this.movimientoAEliminar.set(null);
  }

  confirmarEliminarMovimiento(): void {
    const pendiente = this.movimientoAEliminar();
    if (!pendiente?.mov?.id) return;

    const { cliente, mov } = pendiente;
    this.guardando.set(true);
    this.errorMsg.set('');

    this.api.eliminarMovimientoFiado(mov.id).subscribe({
      next: () => {
        this.guardando.set(false);
        this.movimientoAEliminar.set(null);
        this.cargarClientes(true, true);
        this.cargarMovimientos(cliente.id, true);
        this.mostrarPopupExito('Registro eliminado');
      },
      error: (err) => {
        const msg =
          typeof err?.error === 'string' && err.error.trim()
            ? err.error.trim()
            : err?.error?.message || 'No se pudo eliminar el registro.';
        this.errorMsg.set(msg);
        this.movimientoAEliminar.set(null);
        this.guardando.set(false);
      }
    });
  }

  private cargarMovimientos(clienteId: number, silencioso = false): void {
    if (!silencioso && this.movimientos().length === 0) {
      this.cargandoMovimientos.set(true);
    }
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

  obtenerEtiquetaTipoMov(mov: MovimientoFiado): string {
    const tipo = this.obtenerTipoMov(mov);
    if (tipo === 'ABONO') return 'PAGO DE DEUDA';
    return tipo || 'MOV';
  }

  obtenerNotaMov(mov: MovimientoFiado): string {
    const texto = (mov.nota || mov.observacion || '').trim();
    if (texto) return texto;
    return this.obtenerTipoMov(mov) === 'ABONO' ? 'Pago registrado' : 'Fiado directo';
  }

  private formatearTelefonoPeru(telefono?: string | null): string {
    const digitos = (telefono || '').replace(/\D/g, '');
    if (!digitos) return '';
    if (digitos.startsWith('51') && digitos.length >= 11) return digitos;
    if (digitos.length === 9) return `51${digitos}`;
    return digitos;
  }

  enviarRecordatorioWhatsApp(cliente: ClienteFiado): void {
    const saldo = Number(cliente.saldoActual ?? 0).toFixed(2);
    this.abrirWhatsApp(
      cliente,
      `Hola ${cliente.nombre}, te saluda *Bodega Kelly*. ` +
        `Te recordamos que tienes un saldo pendiente de *S/ ${saldo}*. ` +
        `Puedes pagar en efectivo, Yape o Plin. ¡Gracias!`
    );
  }

  private abrirWhatsApp(cliente: ClienteFiado, mensaje: string): void {
    const numero = this.formatearTelefonoPeru(cliente.telefono);
    window.open(`https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`, '_blank', 'noopener,noreferrer');
  }

  // Lo que quedaría debiendo después del pago que se está escribiendo.
  restanteTrasPago(cliente: ClienteFiado): number {
    return Number((Number(cliente.saldoActual ?? 0) - this.obtenerMontoPagoReactivo()).toFixed(2));
  }

  enviarEstadoCuentaWhatsApp(cliente: ClienteFiado): void {
    const saldo = Number(cliente.saldoActual ?? 0).toFixed(2);
    let detalleTexto = '';

    if (this.clienteHistorial()?.id === cliente.id && this.movimientos().length > 0) {
      const ultimos = this.movimientos().slice(0, 5);
      const lineas = ultimos.map(m => {
        const esPago = this.obtenerTipoMov(m) === 'ABONO';
        const signo = esPago ? '-' : '+';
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

    this.abrirWhatsApp(cliente, mensaje);
  }
}

export { Fiados as FiadosComponent };