import { Component, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Subscription, merge, debounceTime } from 'rxjs';
import { environment } from '../../environments/environment';
import { TiempoRealService } from '../../services/tiempo-real.service';
import { AuthService } from '../../services/auth.service';

interface VentaTrazabilidad {
  id: number;
  fecha: string;
  metodoPago: string;
  total: number;
  gananciaNeta: number;
  clienteFiado: string | null;
  registradoPor: string;
  rolRegistrador: string;
  anulada: boolean;
}

interface MovimientoFiadoTrazabilidad {
  id: number;
  fecha: string;
  tipo: string;
  monto: number;
  nota: string | null;
  cliente: string;
  registradoPor: string;
  rolRegistrador: string;
}

interface ItemCompraMayoristaTrazabilidad {
  producto: string;
  unidades: number;
  costoPaquete: number;
}

interface CompraProveedorTrazabilidad {
  id: number;
  numeroBoleta?: number;
  fecha: string;
  mayorista: string;
  nota: string;
  items: ItemCompraMayoristaTrazabilidad[];
  total: number;
}

interface RespuestaTrazabilidad {
  fecha: string;
  ventas: VentaTrazabilidad[];
  movimientosFiado: MovimientoFiadoTrazabilidad[];
}

@Component({
  selector: 'app-trazabilidad',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './trazabilidad.html',
  styleUrl: './trazabilidad.css'
})
export class Trazabilidad implements OnInit, OnDestroy {
  private http = inject(HttpClient);
  private tiempoReal = inject(TiempoRealService);
  private authService = inject(AuthService);
  private readonly baseUrl = this.resolverTrazabilidadUrl();
  private readonly comprasUrl = this.resolverComprasUrl();
  private readonly ventasUrl = `${this.resolverBaseApi()}/ventas`;
  private readonly fiadosUrl = `${this.resolverBaseApi()}/fiados`;
  anulandoId = signal<number | null>(null);
  borrandoMovId = signal<number | null>(null);
  borrandoCompraId = signal<number | null>(null);
  confirmacion = signal<{ mensaje: string; accion: () => void } | null>(null);
  toastMensaje = signal<string>('');
  private toastTimeout?: ReturnType<typeof setTimeout>;
  private sseSub?: Subscription;

  fechaSeleccionada = this.obtenerFechaHoyLima();
  cargando = signal<boolean>(false);
  errorMensaje = signal<string>('');
  ventas = signal<VentaTrazabilidad[]>([]);
  movimientosFiado = signal<MovimientoFiadoTrazabilidad[]>([]);
  private todasComprasProveedores = signal<CompraProveedorTrazabilidad[]>([]);

  private fecha = signal(this.fechaSeleccionada);
  vista = signal<'fiados' | 'compras' | 'ventas'>('fiados');
  persona = signal('');

  comprasProveedores = computed(() => {
    const dia = this.fecha();
    return this.todasComprasProveedores().filter((c) => this.normalizarFecha(c.fecha) === dia);
  });

  // Quiénes registraron algo ese día, para filtrar por persona.
  personas = computed(() => [...new Set([...this.movimientosFiado(), ...this.ventas()].map((r) => r.registradoPor))].sort());
  movimientosVisibles = computed(() => this.movimientosFiado().filter((m) => !this.persona() || m.registradoPor === this.persona()));
  ventasVisibles = computed(() => this.ventas().filter((v) => !this.persona() || v.registradoPor === this.persona()));

  get esHoy(): boolean {
    return this.fechaSeleccionada >= this.obtenerFechaHoyLima();
  }

  get textoFecha(): string {
    const hoy = this.obtenerFechaHoyLima();
    if (this.fechaSeleccionada === hoy) return 'Hoy';
    if (this.fechaSeleccionada === this.sumarDias(hoy, -1)) return 'Ayer';
    return new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
      .format(new Date(`${this.fechaSeleccionada}T00:00:00Z`));
  }

  cambiarDia(paso: number): void {
    this.elegirFecha(this.sumarDias(this.fechaSeleccionada, paso));
  }

  elegirFecha(valor: string): void {
    this.fechaSeleccionada = valor || this.obtenerFechaHoyLima();
    this.fecha.set(this.fechaSeleccionada);
    this.persona.set('');
    this.cargarTrazabilidad();
  }

  private sumarDias(fecha: string, dias: number): string {
    const d = new Date(`${fecha}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
  }

  ngOnInit(): void {
    this.cargarTrazabilidad();

    this.sseSub = merge(
      this.tiempoReal.escuchar('compras'),
      this.tiempoReal.escuchar('ventas'),
      this.tiempoReal.escuchar('fiados')
    )
      .pipe(debounceTime(250))
      .subscribe(() => {
        if (!this.cargando()) {
          this.cargarComprasProveedores();
          this.cargarTrazabilidadSilenciosa();
        }
      });
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
    clearTimeout(this.toastTimeout);
  }

  private pedirConfirmacion(mensaje: string, accion: () => void): void {
    this.confirmacion.set({ mensaje, accion });
  }

  confirmarAccionPendiente(): void {
    const pendiente = this.confirmacion();
    this.confirmacion.set(null);
    pendiente?.accion();
  }

  cancelarAccionPendiente(): void {
    this.confirmacion.set(null);
  }

  private mostrarToast(mensaje: string): void {
    this.toastMensaje.set(mensaje);
    clearTimeout(this.toastTimeout);
    this.toastTimeout = setTimeout(() => this.toastMensaje.set(''), 3200);
  }

  /** VISOR solo puede ver: bloquea cualquier acción de borrado/anulación desde la UI. */
  private bloquearSiVisor(): boolean {
    if (this.authService.esVisor()) {
      this.mostrarToast('No tienes permisos con tu tipo de perfil.');
      return true;
    }
    return false;
  }

  trackById(_index: number, item: { id?: number }): number | string {
    return item?.id ?? _index;
  }

  // Para corregir un fiado o pago mal anotado: ya no se puede deshacer después, así que solo hoy.
  eliminarMovimientoFiado(mov: MovimientoFiadoTrazabilidad): void {
    if (this.bloquearSiVisor()) return;
    if (this.borrandoMovId()) return;
    const esPago = mov.tipo === 'ABONO';
    const accion = esPago ? 'el pago' : 'el fiado';
    this.pedirConfirmacion(`¿Borrar ${accion} de S/ ${mov.monto.toFixed(2)} de ${mov.cliente}? No se puede deshacer.`, () => {
      this.borrandoMovId.set(mov.id);
      this.http.delete(`${this.fiadosUrl}/movimientos/${mov.id}`).subscribe({
        next: () => {
          this.borrandoMovId.set(null);
          this.cargarTrazabilidad();
          this.mostrarToast(esPago ? 'Pago eliminado.' : 'Fiado eliminado.');
        },
        error: (err) => {
          this.borrandoMovId.set(null);
          const msg = typeof err?.error === 'string' ? err.error : (err?.error?.message || 'No se pudo borrar el registro.');
          this.errorMensaje.set(msg);
        }
      });
    });
  }

  // Para corregir una compra mal anotada: devuelve el stock que había sumado.
  eliminarCompraProveedor(compra: CompraProveedorTrazabilidad): void {
    if (this.bloquearSiVisor()) return;
    if (this.borrandoCompraId()) return;
    this.pedirConfirmacion(`¿Borrar esta compra de S/ ${compra.total.toFixed(2)} a "${compra.mayorista || 'Mayorista general'}"? Se descuenta el stock que había sumado. No se puede deshacer.`, () => {
      this.borrandoCompraId.set(compra.id);
      this.http.delete(`${this.comprasUrl}/${compra.id}`).subscribe({
        next: () => {
          this.borrandoCompraId.set(null);
          this.cargarComprasProveedores();
          this.mostrarToast('Compra eliminada.');
        },
        error: (err) => {
          this.borrandoCompraId.set(null);
          const msg = typeof err?.error === 'string' ? err.error : (err?.error?.message || 'No se pudo borrar la compra.');
          this.errorMensaje.set(msg);
        }
      });
    });
  }

  // Para corregir un error de caja: devuelve el stock y, si era fiado, descuenta la deuda.
  anularVenta(venta: VentaTrazabilidad): void {
    if (this.bloquearSiVisor()) return;
    if (venta.anulada || this.anulandoId()) return;
    const aviso = venta.metodoPago === 'FIADO'
      ? `¿Anular esta venta de S/ ${venta.total.toFixed(2)}? Se devolverá el stock y se descontará de la deuda del cliente.`
      : `¿Anular esta venta de S/ ${venta.total.toFixed(2)}? Se devolverá el stock.`;
    this.pedirConfirmacion(aviso, () => {
      this.anulandoId.set(venta.id);
      this.http.delete<VentaTrazabilidad>(`${this.ventasUrl}/${venta.id}`).subscribe({
        next: () => {
          this.anulandoId.set(null);
          this.cargarTrazabilidad();
          this.mostrarToast('Venta anulada.');
        },
        error: (err) => {
          this.anulandoId.set(null);
          const msg = typeof err?.error === 'string' ? err.error : 'No se pudo anular la venta.';
          this.errorMensaje.set(msg);
        }
      });
    });
  }

  cargarTrazabilidad(): void {
    this.cargarComprasProveedores();
    this.cargando.set(true);
    this.errorMensaje.set('');

    let params = new HttpParams();
    if (this.fechaSeleccionada) {
      params = params.set('fecha', this.fechaSeleccionada);
    }

    this.http.get<RespuestaTrazabilidad>(this.baseUrl, { params }).subscribe({
      next: (res) => {
        this.ventas.set(res?.ventas ?? []);
        this.movimientosFiado.set(res?.movimientosFiado ?? []);
        this.cargando.set(false);
      },
      error: (err) => {
        this.cargando.set(false);
        if (err?.status === 403) {
          this.errorMensaje.set('No tienes permisos con tu tipo de perfil.');
        } else {
          this.errorMensaje.set('No se pudo cargar la trazabilidad del día.');
        }
      }
    });
  }

  private cargarTrazabilidadSilenciosa(): void {
    let params = new HttpParams();
    if (this.fechaSeleccionada) {
      params = params.set('fecha', this.fechaSeleccionada);
    }

    this.http.get<RespuestaTrazabilidad>(this.baseUrl, { params }).subscribe({
      next: (res) => {
        this.ventas.set(res?.ventas ?? []);
        this.movimientosFiado.set(res?.movimientosFiado ?? []);
      },
      error: () => {}
    });
  }

  resumenItemsCompra(compra: CompraProveedorTrazabilidad): string {
    const items = Array.isArray(compra?.items) ? compra.items : [];
    if (items.length === 0) return '—';
    return items
      .map((i) => `${i.producto} (${i.unidades} und. · S/ ${Number(i.costoPaquete || 0).toFixed(2)})`)
      .join(', ');
  }

  private mapearCompraProveedor(raw: any): CompraProveedorTrazabilidad {
    const nota = String(raw?.nota ?? '');
    const matchBoleta = nota.match(/(\d+)/);
    const numeroBoleta = matchBoleta ? Number(matchBoleta[1]) : Number(raw?.numeroBoleta ?? raw?.id ?? 0);

    const items: ItemCompraMayoristaTrazabilidad[] = Array.isArray(raw?.items)
      ? raw.items.map((it: any) => ({
          producto: String(it?.producto ?? it?.productoNombre ?? ''),
          unidades: Number(it?.unidades ?? 0),
          costoPaquete: Number(it?.costoPaquete ?? 0)
        }))
      : [];

    return {
      id: Number(raw?.id ?? 0),
      numeroBoleta,
      fecha: String(raw?.fechaCompra ?? raw?.fecha ?? ''),
      mayorista: String(raw?.mayorista ?? ''),
      nota,
      items,
      total: Number(raw?.totalCompra ?? raw?.total ?? 0)
    };
  }

  private cargarComprasProveedores(): void {
    this.http.get<any[]>(this.comprasUrl).subscribe({
      next: (lista) => {
        const mapeadas = Array.isArray(lista)
          ? lista.map((item) => this.mapearCompraProveedor(item))
          : [];
        this.todasComprasProveedores.set(mapeadas);
      },
      error: () => {
        this.todasComprasProveedores.set([]);
      }
    });
  }

  private normalizarFecha(valor: string | undefined | null): string {
    if (!valor) return '';
    const texto = String(valor).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(texto)) {
      return texto.slice(0, 10);
    }
    const partes = texto.split('/');
    if (partes.length === 3) {
      const dia = partes[0].padStart(2, '0');
      const mes = partes[1].padStart(2, '0');
      const anio = partes[2];
      return `${anio}-${mes}-${dia}`;
    }
    return texto;
  }

  private obtenerFechaHoyLima(): string {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());

    const anio = partes.find((p) => p.type === 'year')?.value ?? '2026';
    const mes = partes.find((p) => p.type === 'month')?.value ?? '01';
    const dia = partes.find((p) => p.type === 'day')?.value ?? '01';
    return `${anio}-${mes}-${dia}`;
  }

  private resolverBaseApi(): string {
    const baseConfigurada = (environment?.apiUrl || '').trim().replace(/\/+$/, '');
    if (baseConfigurada && !baseConfigurada.includes('localhost') && !baseConfigurada.includes('127.0.0.1')) {
      return baseConfigurada.endsWith('/api') ? baseConfigurada : `${baseConfigurada}/api`;
    }
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return `http://${hostname}:8080/api`;
  }

  private resolverTrazabilidadUrl(): string {
    return `${this.resolverBaseApi()}/trazabilidad`;
  }

  private resolverComprasUrl(): string {
    return `${this.resolverBaseApi()}/compras-mayoristas`;
  }
}