import { Component, OnDestroy, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Subscription, merge, debounceTime } from 'rxjs';
import { environment } from '../../environments/environment';
import { TiempoRealService } from '../../services/tiempo-real.service';

interface VentaTrazabilidad {
  id: number;
  fecha: string;
  metodoPago: string;
  total: number;
  gananciaNeta: number;
  clienteFiado: string | null;
  registradoPor: string;
  rolRegistrador: string;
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
  private readonly baseUrl = this.resolverTrazabilidadUrl();
  private readonly comprasUrl = this.resolverComprasUrl();
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private sseSub?: Subscription;
  private readonly onComprasActualizadas = () => this.cargarComprasProveedores();

  fechaSeleccionada = this.obtenerFechaHoyLima();
  cargando = signal<boolean>(false);
  errorMensaje = signal<string>('');
  ventas = signal<VentaTrazabilidad[]>([]);
  movimientosFiado = signal<MovimientoFiadoTrazabilidad[]>([]);
  private todasComprasProveedores = signal<CompraProveedorTrazabilidad[]>([]);

  comprasProveedores = computed(() => {
    const fechaFiltro = (this.fechaSeleccionada || '').trim();
    const lista = this.todasComprasProveedores();
    if (!fechaFiltro) return lista;
    return lista.filter((c) => this.normalizarFecha(c.fecha) === fechaFiltro);
  });

  ngOnInit(): void {
    this.cargarComprasProveedores();
    window.addEventListener('bk:compras-mayoristas-actualizadas', this.onComprasActualizadas);
    window.addEventListener('storage', this.onComprasActualizadas);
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

    this.refreshTimer = setInterval(() => {
      if (!this.cargando()) {
        this.cargarComprasProveedores();
        this.cargarTrazabilidadSilenciosa();
      }
    }, 15000);
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
    window.removeEventListener('bk:compras-mayoristas-actualizadas', this.onComprasActualizadas);
    window.removeEventListener('storage', this.onComprasActualizadas);
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  trackById(_index: number, item: { id?: number }): number | string {
    return item?.id ?? _index;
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
          this.errorMensaje.set('Acceso restringido exclusivamente al rol ADMIN.');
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