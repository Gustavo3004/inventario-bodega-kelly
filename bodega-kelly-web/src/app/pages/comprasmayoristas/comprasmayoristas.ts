import { Component, OnInit, OnDestroy, HostListener, inject, effect, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { Subscription, merge, debounceTime } from 'rxjs';
import { environment } from '../../environments/environment';
import { BodegaApiService } from '../../services/bodega-api.service';
import { Proveedor, ProveedorService } from '../../services/proveedor.service';
import { TiempoRealService } from '../../services/tiempo-real.service';
import { AuthService } from '../../services/auth.service';
import { EscanerBarras } from '../../components/escaner-barras/escaner-barras';
import { nombreCompletoProducto } from '../../shared/producto-nombre.util';

export interface ProductoReferenciaBD {
  id?: number | null;
  nombre: string;
  unidades: number;
  costoPaquete: number;
  precioVentaActual?: number;
  codigoBarras?: string;
}

export interface ItemCompraMayorista {
  productoId?: number | null;
  producto: string;
  unidades: number;
  costoPaquete: number;
}

export interface ItemBorradorMayorista extends ItemCompraMayorista {
  uid: number;
  textoBoleta?: string;
  boleta?: number; // índice de la foto de donde salió
  // Modo de carga: por unidad suelta (como antes) o por paquete/caja, donde el
  // usuario pone cuantos paquetes y cuantas unidades trae cada uno, y
  // "unidades" (lo que de verdad se manda al backend y suma stock) se calcula
  // solo. La IA puede sugerir estos dos valores como referencia al leer la
  // boleta, pero el usuario los puede editar libremente.
  modoPaquete?: boolean;
  paquetes?: number;
  unidadesPorPaquete?: number;
}

export interface RegistroCompraMayorista {
  id: number;
  proveedorId?: number | null;
  numeroBoleta: number;
  fecha: string;
  mayorista: string;
  nota: string;
  items: ItemCompraMayorista[];
  total: number;
  archivoBoleta?: string | null;
}

export interface EstadoConfirmacionEliminar {
  tipo: 'compra' | 'proveedor';
  id: number;
  titulo: string;
  mensaje: string;
  nombre?: string;
}

@Component({
  selector: 'app-comprasmayoristas',
  standalone: true,
  imports: [CommonModule, FormsModule, EscanerBarras],
  templateUrl: './comprasmayoristas.html',
  styleUrl: './comprasmayoristas.css'
})
export class ComprasMayoristas implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly api = inject(BodegaApiService);
  private readonly proveedorService = inject(ProveedorService);
  private readonly tiempoReal = inject(TiempoRealService);
  private readonly authService = inject(AuthService);
  private readonly comprasUrl = this.resolverComprasUrl();
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private sseSub?: Subscription;
  private siguienteUid = 1;

  compras = signal<RegistroCompraMayorista[]>([]);
  proveedores = signal<Proveedor[]>([]);
  productosBD = signal<ProductoReferenciaBD[]>([]);

  mostrarListaProveedores = signal(false);
  filtrandoProveedor = signal(false);

  filaBuscandoUid = signal<number | null>(null);
  modoFiltroActivoUid = signal<number | null>(null);

  itemsBorrador = signal<ItemBorradorMayorista[]>([
    this.crearFilaVacia()
  ]);
  busqueda = signal('');
  mostrarModal = signal(false);
  mostrarModalProveedor = signal(false);
  mostrarModalListaProveedores = signal(false);
  confirmacionEliminar = signal<EstadoConfirmacionEliminar | null>(null);
  eliminandoRegistro = signal(false);
  errorMsg = signal('');
  leyendoBoleta = signal(false);
  // Una compra puede juntar varias boletas: foto y total de cada una, en el mismo orden.
  archivos = signal<Blob[]>([]);
  totalesBoleta = signal<number[]>([]);
  vistaBoleta = signal<{ url: string; segura: SafeResourceUrl; pdf: boolean; nombres: string[]; indice: number } | null>(null);
  private readonly sanitizer = inject(DomSanitizer);
  errorProveedorMsg = signal('');
  errorListaProvMsg = signal('');
  exitoMsg = signal('');

  /** VISOR solo puede ver: bloquea cualquier acción de escritura desde la UI. */
  private bloquearSiVisor(): boolean {
    if (this.authService.esVisor()) {
      this.exitoMsg.set('No tienes permisos con tu tipo de perfil.');
      setTimeout(() => this.exitoMsg.set(''), 2400);
      return true;
    }
    return false;
  }

  proveedorId = signal<number | null>(null);
  mayorista = signal('');

  guardandoProveedor = signal(false);
  nuevoProveedorNombre = signal('');
  nuevoProveedorTelefono = signal('');
  nuevoProveedorReferencia = signal('');

  fechaCompra = signal(this.obtenerFechaLocalHoy());
  horaCompra = signal(this.obtenerHoraLocalAhora());
  notaCompra = signal('');
  totalCompra = signal<number>(0);
  totalEditadoManualmente = signal<boolean>(false);

  selector = signal<{ tipo: 'proveedor' } | { tipo: 'producto'; uid: number } | null>(null);
  selectorTexto = signal('');
  comprasAbiertas = signal<ReadonlyMap<number, boolean>>(new Map());

  // El número de boleta ya no depende de cuándo se registró: se recalcula según
  // la fecha real de la compra. La más antigua es N.1 y va subiendo hacia la más reciente.
  private numerosBoleta = computed(() => {
    const ordenAsc = [...this.compras()].sort((a, b) => {
      const diff = new Date(a.fecha).getTime() - new Date(b.fecha).getTime();
      return diff !== 0 ? diff : a.id - b.id;
    });
    const mapa = new Map<number, number>();
    ordenAsc.forEach((c, i) => mapa.set(c.id, i + 1));
    return mapa;
  });

  private comprasRecientes = computed(() => {
    const numeros = this.numerosBoleta();
    return [...this.compras()]
      .map(c => ({ ...c, numeroBoleta: numeros.get(c.id) ?? c.numeroBoleta }))
      .sort((a, b) => {
        const diff = new Date(b.fecha).getTime() - new Date(a.fecha).getTime();
        return diff !== 0 ? diff : b.id - a.id;
      });
  });

  proveedoresSelector = computed(() => {
    const q = this.normalizar(this.selectorTexto());
    const compras = this.comprasRecientes();
    return this.proveedores()
      .filter(p => this.normalizar(`${p.nombre} ${p.referencia || ''}`).includes(q))
      .map(prov => {
        const indice = compras.findIndex(c => c.proveedorId === prov.id);
        return { prov, ultima: compras[indice]?.fecha ?? '', orden: indice < 0 ? compras.length : indice };
      })
      .sort((a, b) => a.orden - b.orden || a.prov.nombre.localeCompare(b.prov.nombre));
  });

  buscarProveedor = signal('');
  proveedorAbierto = signal<number | null>(null);

  // Lista "Proveedores": primero a quienes se les compró más recientemente.
  listaProveedores = computed(() => {
    const q = this.normalizar(this.buscarProveedor());
    const compras = this.comprasRecientes();
    return this.proveedores()
      .filter(p => this.normalizar(`${p.nombre} ${p.referencia || ''} ${p.telefono || ''}`).includes(q))
      .map(prov => {
        const suyas = compras.filter(c => c.proveedorId === prov.id);
        const digitos = (prov.telefono || '').replace(/\D/g, '');
        return {
          prov,
          cantidad: suyas.length,
          total: suyas.reduce((suma, c) => suma + Number(c.total || 0), 0),
          ultima: suyas[0]?.fecha ?? '',
          telefono: digitos,
          whatsapp: digitos.length === 9 ? `51${digitos}` : digitos
        };
      })
      .sort((a, b) => b.ultima.localeCompare(a.ultima) || a.prov.nombre.localeCompare(b.prov.nombre));
  });

  alternarProveedor(id: number): void {
    this.proveedorAbierto.update(actual => (actual === id ? null : id));
  }

  // Sin texto: primero lo comprado a este proveedor. Con texto: coinciden todas las palabras, en cualquier orden.
  gruposProducto = computed(() => {
    const palabras = this.normalizar(this.selectorTexto()).split(/\s+/).filter(Boolean);
    const todos = this.productosBD();
    if (palabras.length) {
      const hallados = todos.filter(p => palabras.every(w => this.normalizar(p.nombre).includes(w)));
      return hallados.length ? [{ titulo: `Resultados (${hallados.length})`, productos: hallados.slice(0, 40) }] : [];
    }
    const nombres = new Set(
      this.comprasRecientes()
        .filter(c => c.proveedorId === this.proveedorId())
        .flatMap(c => c.items.map(i => i.producto))
    );
    const recientes = [...nombres]
      .map(n => todos.find(p => p.nombre === n))
      .filter((p): p is ProductoReferenciaBD => !!p)
      .slice(0, 10);
    return [
      { titulo: 'Comprados a este proveedor', productos: recientes },
      { titulo: 'Catálogo (escribe para buscar)', productos: todos.slice(0, 20) }
    ].filter(g => g.productos.length);
  });

  comprasFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    if (!q) return this.comprasRecientes();
    return this.comprasRecientes().filter(c =>
      c.mayorista.toLowerCase().includes(q) ||
      c.nota.toLowerCase().includes(q) ||
      c.items.some(i => i.producto.toLowerCase().includes(q))
    );
  });

  totalInvertido = computed(() =>
    this.comprasFiltradas().reduce((acc, c) => acc + Number(c.total || 0), 0)
  );

  @HostListener('document:click')
  onDocumentClick(): void {
    this.cerrarTodoDesplegable();
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.boletaExpandida()) {
      this.cerrarBoletaGrande();
      return;
    }
    if (this.vistaBoleta()) {
      this.cerrarBoleta();
      return;
    }
    this.cerrarTodoDesplegable();
    if (this.confirmacionEliminar()) {
      this.cancelarConfirmacionEliminar();
      return;
    }
    if (this.mostrarModalProveedor()) {
      this.cerrarModalProveedor();
    }
    if (this.mostrarModalListaProveedores()) {
      this.cerrarModalListaProveedores();
    }
  }

  ngOnInit(): void {
    this.cargarComprasDesdeBD();
    this.cargarProveedoresDesdeBD();
    this.cargarProductosDesdeBD();

    this.sseSub = merge(
      this.tiempoReal.escuchar('compras'),
      this.tiempoReal.escuchar('productos')
    )
      .pipe(debounceTime(250))
      .subscribe(() => {
        if (
          !this.mostrarModal() &&
          !this.mostrarModalProveedor() &&
          !this.mostrarModalListaProveedores() &&
          !this.confirmacionEliminar()
        ) {
          this.cargarComprasDesdeBD();
          this.cargarProveedoresDesdeBD();
          this.cargarProductosDesdeBD(true);
        }
      });

    this.refreshTimer = setInterval(() => {
      if (
        !document.hidden &&
        !this.mostrarModal() &&
        !this.mostrarModalProveedor() &&
        !this.mostrarModalListaProveedores() &&
        !this.confirmacionEliminar()
      ) {
        this.cargarComprasDesdeBD();
        this.cargarProveedoresDesdeBD();
      }
    }, 60000);
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
  }

  private resolverComprasUrl(): string {
    const baseConfigurada = (environment?.apiUrl || '').trim().replace(/\/+$/, '');
    if (baseConfigurada && !baseConfigurada.includes('localhost') && !baseConfigurada.includes('127.0.0.1')) {
      const apiBase = baseConfigurada.endsWith('/api') ? baseConfigurada : `${baseConfigurada}/api`;
      return `${apiBase}/compras-mayoristas`;
    }
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    return `http://${hostname}:8080/api/compras-mayoristas`;
  }

  private mapearCompraDesdeBackend(raw: any): RegistroCompraMayorista {
    const nota = String(raw?.nota ?? '');
    const matchBoleta = nota.match(/(\d+)/);
    const numeroBoleta = matchBoleta ? Number(matchBoleta[1]) : Number(raw?.id ?? 0);

    const items: ItemCompraMayorista[] = Array.isArray(raw?.items)
      ? raw.items.map((it: any) => ({
          productoId: it?.productoId ?? null,
          producto: String(it?.producto ?? it?.productoNombre ?? ''),
          unidades: Number(it?.unidades ?? 0),
          costoPaquete: Number(it?.costoPaquete ?? 0)
        }))
      : [];

    return {
      id: Number(raw?.id ?? 0),
      proveedorId: raw?.proveedorId ?? null,
      numeroBoleta,
      fecha: String(raw?.fechaCompra ?? raw?.fecha ?? ''),
      mayorista: String(raw?.mayorista ?? ''),
      nota,
      items,
      total: Number(raw?.totalCompra ?? raw?.total ?? 0),
      archivoBoleta: raw?.archivoBoleta ?? null
    };
  }

  cargarComprasDesdeBD(): void {
    this.http.get<any[]>(this.comprasUrl).subscribe({
      next: (lista) => {
        const mapeadas = Array.isArray(lista)
          ? lista.map(item => this.mapearCompraDesdeBackend(item))
          : [];
        this.compras.set(mapeadas);
      },
      error: () => {
        if (this.compras().length === 0) {
          this.compras.set([]);
        }
      }
    });
  }

  private crearFilaVacia(): ItemBorradorMayorista {
    return {
      uid: this.siguienteUid++,
      productoId: null,
      producto: '',
      unidades: 0,
      costoPaquete: 0
    };
  }

  private obtenerFechaLocalHoy(): string {
    const ahora = new Date();
    const offsetMs = ahora.getTimezoneOffset() * 60000;
    return new Date(ahora.getTime() - offsetMs).toISOString().slice(0, 10);
  }

  private obtenerHoraLocalAhora(): string {
    const ahora = new Date();
    const offsetMs = ahora.getTimezoneOffset() * 60000;
    return new Date(ahora.getTime() - offsetMs).toISOString().slice(11, 16);
  }

  formatearFechaVisual(fechaIso: string): string {
    if (!fechaIso) return '';
    const [fechaParte, horaParte] = fechaIso.split('T');
    const partes = fechaParte.split('-');
    if (partes.length !== 3) return fechaIso;
    const fechaTxt = `${partes[2]}/${partes[1]}/${partes[0]}`;
    if (!horaParte) return fechaTxt;
    return `${fechaTxt} ${this.formatearHora12(horaParte)}`;
  }

  formatearHora12(horaIso: string): string {
    const [hStr, mStr] = horaIso.split(':');
    let h = parseInt(hStr, 10);
    const sufijo = h >= 12 ? 'pm' : 'am';
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${mStr} ${sufijo}`;
  }

  private extraerNumero(val: any): number {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    if (typeof val === 'string') {
      const limpio = val.replace(/[^0-9.,-]/g, '').replace(',', '.');
      const parsed = Number(limpio);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    return 0;
  }

  private mapearProductoReferencia(p: any): ProductoReferenciaBD | null {
    // nombreCompletoProducto cubre el caso normal (viene del catálogo, con
    // plantilla/nombre/gramaje armados); los ?? de abajo son fallback para
    // cuando 'p' no es un ProductoVariante del catálogo sino algo más suelto
    // (ej. un registro viejo o de otra fuente) que trae el nombre directo.
    const nombre = String(
      nombreCompletoProducto(p) ||
      p?.nombreProducto ||
      p?.productoNombre ||
      p?.titulo ||
      p?.descripcion ||
      ''
    ).trim();

    if (!nombre) return null;

    const historialPrevio = this.compras()
      .flatMap(c => c.items || [])
      .find(it => it.producto.trim().toLowerCase() === nombre.toLowerCase());

    const unidadesBD = this.extraerNumero(
      p?.unidadesPorPaquete ??
      p?.unidadesPaquete ??
      p?.cantidadPorPaquete ??
      p?.cantidadPaquete ??
      p?.unidades ??
      p?.cantidad ??
      p?.stock ??
      0
    );

    const costoPaqueteBD = this.extraerNumero(
      p?.costoPaquete ??
      p?.precioPaquete ??
      p?.costoCompra ??
      p?.precioCompra ??
      p?.precioCosto ??
      p?.costoUnitario ??
      p?.costo ??
      p?.precioMayorista ??
      p?.precioVenta ??
      p?.precio ??
      0
    );

    const unidades = unidadesBD > 0
      ? Math.round(unidadesBD)
      : (historialPrevio?.unidades && historialPrevio.unidades > 0 ? historialPrevio.unidades : 1);

    const costoPaquete = costoPaqueteBD > 0
      ? Number(costoPaqueteBD.toFixed(2))
      : (historialPrevio?.costoPaquete && historialPrevio.costoPaquete > 0 ? historialPrevio.costoPaquete : 0);

    const precioVentaActual = this.extraerNumero(
      p?.precioVentaActual ?? p?.precioVenta ?? 0
    );

    const codigoBarras = String(p?.codigoBarras ?? '').trim() || undefined;

    return {
      id: p?.id ?? null,
      nombre,
      unidades,
      costoPaquete,
      precioVentaActual,
      codigoBarras
    };
  }

  cargarProveedoresDesdeBD(): void {
    this.proveedorService.listar().subscribe({
      next: (lista) => {
        const provs = Array.isArray(lista) ? lista : [];
        this.proveedores.set(provs);
      },
      error: () => {
        if (this.proveedores().length === 0) {
          this.proveedores.set([]);
        }
      }
    });
  }

  abrirSelectorProveedor(): void {
    this.selectorTexto.set('');
    this.selector.set({ tipo: 'proveedor' });
  }

  escanerAbierto = signal<boolean>(false);
  avisoEscaneo = signal<string>('');

  abrirSelectorProducto(uid: number): void {
    this.selectorTexto.set('');
    this.selector.set({ tipo: 'producto', uid });
  }

  abrirEscanerSelector(): void {
    this.avisoEscaneo.set('');
    this.escanerAbierto.set(true);
  }

  alEscanearEnSelector(codigo: string): void {
    this.escanerAbierto.set(false);
    const limpio = codigo.trim();
    if (!limpio) return;
    const encontrado = this.productosBD().find(p => !!p.codigoBarras && p.codigoBarras.trim() === limpio);

    if (encontrado) {
      this.elegirProducto(encontrado);
      return;
    }

    // No está en el catálogo: dejo el código como texto de búsqueda por si el
    // nombre del producto lo incluye, y aviso que no se encontró por código.
    this.selectorTexto.set(limpio);
    this.avisoEscaneo.set('No encontré ese código en el catálogo. Regístralo primero desde Inventario.');
  }

  cerrarSelector(): void {
    this.selector.set(null);
  }

  cerrarTodoDesplegable(): void {
    this.cerrarSelector();
  }

  elegirProveedor(prov: Proveedor): void {
    this.proveedorId.set(prov.id);
    this.mayorista.set(prov.nombre);
    this.cerrarSelector();
  }

  elegirProducto(prod: ProductoReferenciaBD): void {
    const sel = this.selector();
    if (sel?.tipo === 'producto') this.seleccionarProductoBD(sel.uid, prod);
    this.cerrarSelector();
  }

  usarTextoEscrito(): void {
    const sel = this.selector();
    const texto = this.selectorTexto().trim();
    if (sel?.tipo === 'proveedor') {
      this.proveedorId.set(null);
      this.mayorista.set(texto);
    } else if (sel) {
      this.itemsBorrador.update(lista =>
        lista.map(f => (f.uid === sel.uid ? { ...f, productoId: null, producto: texto } : f))
      );
    }
    this.cerrarSelector();
  }

  buscar(texto: string): void {
    this.busqueda.set(texto);
    this.comprasAbiertas.set(new Map());
  }

  // Manda lo que el usuario tocó; si no, se abre solo cuando la búsqueda coincide con un producto.
  estaAbierta(compra: RegistroCompraMayorista): boolean {
    const elegida = this.comprasAbiertas().get(compra.id);
    if (elegida !== undefined) return elegida;
    const q = this.busqueda().trim().toLowerCase();
    return !!q && compra.items.some(i => i.producto.toLowerCase().includes(q));
  }

  alternarCompra(compra: RegistroCompraMayorista): void {
    const abiertas = new Map(this.comprasAbiertas());
    abiertas.set(compra.id, !this.estaAbierta(compra));
    this.comprasAbiertas.set(abiertas);
  }

  private normalizar(texto: string): string {
    return (texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’‘´`]/g, '').toLowerCase().trim();
  }

  abrirModalListaProveedores(): void {
    this.cerrarTodoDesplegable();
    this.errorListaProvMsg.set('');
    this.buscarProveedor.set('');
    this.proveedorAbierto.set(null);
    this.cargarProveedoresDesdeBD();
    this.mostrarModalListaProveedores.set(true);
  }

  cerrarModalListaProveedores(): void {
    this.mostrarModalListaProveedores.set(false);
    this.errorListaProvMsg.set('');
  }

  usarProveedorEnCompra(prov: Proveedor): void {
    this.cerrarModalListaProveedores();
    this.abrirModal();
    this.proveedorId.set(prov.id);
    this.mayorista.set(prov.nombre);
  }

  pedirConfirmarEliminarProveedor(prov: Proveedor): void {
    if (this.bloquearSiVisor()) return;
    this.errorListaProvMsg.set('');
    this.confirmacionEliminar.set({
      tipo: 'proveedor',
      id: prov.id,
      titulo: 'Confirmar eliminación',
      mensaje: `¿Estás seguro de querer borrar al proveedor "${prov.nombre}"?`,
      nombre: prov.nombre
    });
  }

  pedirConfirmarEliminarCompra(compra: RegistroCompraMayorista): void {
    this.errorMsg.set('');
    const detalle = `Boleta N.${compra.numeroBoleta} · ${compra.mayorista}`;
    this.confirmacionEliminar.set({
      tipo: 'compra',
      id: compra.id,
      titulo: 'Confirmar eliminación',
      mensaje: `¿Estás seguro de querer borrar el registro de compra (${detalle})?`,
      nombre: detalle
    });
  }

  cancelarConfirmacionEliminar(): void {
    if (this.eliminandoRegistro()) return;
    this.confirmacionEliminar.set(null);
  }

  confirmarEliminacion(): void {
    const actual = this.confirmacionEliminar();
    if (!actual || this.eliminandoRegistro()) return;

    this.eliminandoRegistro.set(true);

    if (actual.tipo === 'proveedor') {
      this.proveedorService.eliminar(actual.id).subscribe({
        next: () => {
          this.proveedores.update(actuales => actuales.filter(p => p.id !== actual.id));
          if (this.proveedorId() === actual.id) {
            const restantes = this.proveedores();
            if (restantes.length > 0) {
              this.proveedorId.set(restantes[0].id);
              this.mayorista.set(restantes[0].nombre);
            } else {
              this.proveedorId.set(null);
              this.mayorista.set('');
            }
          }
          this.eliminandoRegistro.set(false);
          this.confirmacionEliminar.set(null);
          this.exitoMsg.set(`Proveedor "${actual.nombre || ''}" eliminado`.trim());
          setTimeout(() => this.exitoMsg.set(''), 2000);
        },
        error: (err) => {
          this.eliminandoRegistro.set(false);
          // No se cierra el modal: si se cierra sin mostrar nada, parece que la
          // accion "se corto" sin avisar por que no se pudo eliminar.
          this.errorMsg.set(typeof err?.error === 'string' ? err.error : err?.error?.message || 'No se pudo eliminar el proveedor.');
        }
      });
      return;
    }

    this.http.delete<void>(`${this.comprasUrl}/${actual.id}`).subscribe({
      next: () => {
        this.compras.update(actuales => actuales.filter(c => c.id !== actual.id));
        this.eliminandoRegistro.set(false);
        this.confirmacionEliminar.set(null);
        this.exitoMsg.set('Registro de compra eliminado');
        setTimeout(() => this.exitoMsg.set(''), 2000);
      },
      error: (err) => {
        this.eliminandoRegistro.set(false);
        // No se cierra el modal: si se cierra sin mostrar nada, parece que la
        // accion "se corto" sin avisar por que no se pudo eliminar.
        this.errorMsg.set(typeof err?.error === 'string' ? err.error : err?.error?.message || 'No se pudo eliminar el registro.');
      }
    });
  }

  proveedorEditando = signal<number | null>(null);

  editarProveedor(prov: Proveedor): void {
    this.cerrarModalListaProveedores();
    this.abrirModalProveedor();
    this.proveedorEditando.set(prov.id);
    this.nuevoProveedorNombre.set(prov.nombre);
    this.nuevoProveedorTelefono.set(prov.telefono || '');
    this.nuevoProveedorReferencia.set(prov.referencia || '');
  }

  abrirModalProveedor(): void {
    if (this.bloquearSiVisor()) return;
    this.cerrarTodoDesplegable();
    this.proveedorEditando.set(null);
    this.errorProveedorMsg.set('');
    this.nuevoProveedorNombre.set('');
    this.nuevoProveedorTelefono.set('');
    this.nuevoProveedorReferencia.set('');
    this.mostrarModalProveedor.set(true);
  }

  cerrarModalProveedor(): void {
    this.mostrarModalProveedor.set(false);
    this.errorProveedorMsg.set('');
  }

  guardarNuevoProveedor(): void {
    const nombreLimpio = this.nuevoProveedorNombre().trim();
    if (!nombreLimpio) {
      this.errorProveedorMsg.set('Escribe el nombre del proveedor.');
      return;
    }

    this.guardandoProveedor.set(true);
    this.errorProveedorMsg.set('');

    const datos = {
      nombre: nombreLimpio,
      telefono: this.nuevoProveedorTelefono().trim() || null,
      referencia: this.nuevoProveedorReferencia().trim() || null
    };
    const editando = this.proveedorEditando();
    const peticion = editando
      ? this.proveedorService.actualizar(editando, datos)
      : this.proveedorService.crear(datos);

    peticion.subscribe({
      next: (creado) => {
        this.proveedores.update(actuales =>
          [...actuales.filter(p => p.id !== creado.id), creado].sort((a, b) => a.nombre.localeCompare(b.nombre))
        );
        if (editando) {
          this.cargarComprasDesdeBD();
        } else {
          this.proveedorId.set(creado.id);
          this.mayorista.set(creado.nombre);
        }
        this.guardandoProveedor.set(false);
        this.mostrarModalProveedor.set(false);
        this.errorProveedorMsg.set('');
        this.exitoMsg.set(`Proveedor "${creado.nombre}" guardado`);
        setTimeout(() => this.exitoMsg.set(''), 2000);
      },
      error: (err) => {
        this.guardandoProveedor.set(false);
        this.errorProveedorMsg.set(typeof err?.error === 'string' ? err.error : err?.error?.message || 'No se pudo guardar el proveedor.');
      }
    });
  }

  private cargarProductosDesdeBD(forzarRed = false): void {
    this.api.listarProductosActivos(forzarRed).subscribe({
      next: (res: any) => {
        const listaRaw = Array.isArray(res)
          ? res
          : Array.isArray(res?.content)
            ? res.content
            : Array.isArray(res?.data)
              ? res.data
              : [];

        const mapaUnicos = new Map<string, ProductoReferenciaBD>();
        for (const item of listaRaw) {
          const ref = this.mapearProductoReferencia(item);
          if (ref && !mapaUnicos.has(ref.nombre.toLowerCase())) {
            mapaUnicos.set(ref.nombre.toLowerCase(), ref);
          }
        }

        this.productosBD.set(Array.from(mapaUnicos.values()));
      },
      error: () => {
        if (this.productosBD().length === 0) {
          this.productosBD.set([]);
        }
      }
    });
  }

  quitarFilaItem(uid: number): void {
    const resto = this.itemsBorrador().filter(fila => fila.uid !== uid);
    this.itemsBorrador.set(resto.length ? resto : [this.crearFilaVacia()]);
    this.cerrarSelector();
    // Si el total vino de la boleta o se escribió a mano, se respeta.
    if (!this.totalEditadoManualmente()) this.totalCompra.set(this.sumarFilas(this.itemsBorrador()));
  }

  // Diferencia entre el total y la suma de los productos (null si cuadra).
  diferencia() {
    const total = Number(this.totalCompra()) || 0;
    const suma = this.sumarFilas(this.itemsBorrador());
    const falta = Number((total - suma).toFixed(2));
    if (!total || !suma || Math.abs(falta) < 0.01) return null;
    return { suma, falta, igv: this.boletasSinIgv().length > 0 || Math.abs(suma * 1.18 - total) <= 0.1 };
  }

  private boletasSinIgv(): number[] {
    return this.totalesBoleta()
      .map((total, k) => {
        const suma = this.sumarFilas(this.itemsBorrador().filter(i => i.boleta === k));
        return total && suma && Math.abs(suma * 1.18 - total) <= 0.1 ? k : -1;
      })
      .filter(k => k >= 0);
  }

  // Para boletas que listan los precios sin IGV: la última fila absorbe el redondeo.
  sumarIgvALineas(): void {
    const filas = this.itemsBorrador().map(f => ({ ...f }));
    const conIgv = (grupo: ItemBorradorMayorista[], total: number) => {
      grupo.forEach(f => (f.costoPaquete = Number((f.costoPaquete * 1.18).toFixed(2))));
      const ultima = [...grupo].reverse().find(f => f.costoPaquete > 0);
      if (ultima) ultima.costoPaquete = Number((ultima.costoPaquete + total - this.sumarFilas(grupo)).toFixed(2));
    };
    const boletas = this.boletasSinIgv();
    if (boletas.length) {
      boletas.forEach(k => conIgv(filas.filter(f => f.boleta === k), this.totalesBoleta()[k]));
    } else {
      conIgv(filas, Number(this.totalCompra()) || 0);
    }
    this.itemsBorrador.set(filas);
    this.totalEditadoManualmente.set(true);
  }

  onCambiarUnidades(uid: number, valor: any): void {
    const num = this.extraerNumero(valor);
    this.itemsBorrador.update(lista =>
      lista.map(fila => (fila.uid === uid ? { ...fila, unidades: num >= 0 ? Math.round(num) : 0 } : fila))
    );
  }

  // Cambia entre cargar la cantidad como unidades sueltas o como paquetes
  // (paquetes x unidades-por-paquete). Lo que se guarda y manda al backend
  // siempre es "unidades" (el total); esto solo cambia como se le pide al
  // usuario que lo escriba.
  cambiarModoCantidad(uid: number, modoPaquete: boolean): void {
    this.itemsBorrador.update(lista => lista.map(fila => {
      if (fila.uid !== uid) return fila;
      if (!modoPaquete) return { ...fila, modoPaquete: false };
      const paquetes = fila.paquetes && fila.paquetes > 0 ? fila.paquetes : 1;
      const unidadesPorPaquete = fila.unidadesPorPaquete && fila.unidadesPorPaquete > 0
        ? fila.unidadesPorPaquete
        : Math.max(1, Math.round(fila.unidades) || 1);
      return {
        ...fila,
        modoPaquete: true,
        paquetes,
        unidadesPorPaquete,
        unidades: Math.round(paquetes * unidadesPorPaquete)
      };
    }));
  }

  onCambiarPaquetes(uid: number, valor: any): void {
    const num = this.extraerNumero(valor);
    this.itemsBorrador.update(lista => lista.map(fila => {
      if (fila.uid !== uid) return fila;
      const paquetes = num >= 0 ? num : 0;
      const unidadesPorPaquete = fila.unidadesPorPaquete || 0;
      return { ...fila, paquetes, unidades: Math.round(paquetes * unidadesPorPaquete) };
    }));
  }

  onCambiarUnidadesPorPaquete(uid: number, valor: any): void {
    const num = this.extraerNumero(valor);
    this.itemsBorrador.update(lista => lista.map(fila => {
      if (fila.uid !== uid) return fila;
      const unidadesPorPaquete = num >= 0 ? num : 0;
      const paquetes = fila.paquetes || 0;
      return { ...fila, unidadesPorPaquete, unidades: Math.round(paquetes * unidadesPorPaquete) };
    }));
  }

  onCambiarCosto(uid: number, valor: any): void {
    const num = this.extraerNumero(valor);
    const costoValido = num >= 0 ? Number(num.toFixed(2)) : 0;
    const nuevaLista = this.itemsBorrador().map(fila =>
      fila.uid === uid ? { ...fila, costoPaquete: costoValido } : fila
    );
    this.itemsBorrador.set(nuevaLista);
    this.totalEditadoManualmente.set(false);
    this.totalCompra.set(this.sumarFilas(nuevaLista));
  }

  onCambiarTotalManual(valor: any): void {
    this.totalEditadoManualmente.set(true);
    const num = this.extraerNumero(valor);
    this.totalCompra.set(num >= 0 ? Number(num.toFixed(2)) : 0);
  }

  seleccionarProductoBD(uid: number, prod: ProductoReferenciaBD): void {
    const unidadesFinal = prod.unidades > 0 ? Math.round(prod.unidades) : 1;
    const costoFinal = prod.costoPaquete >= 0 ? Number(prod.costoPaquete.toFixed(2)) : 0;
    const paqueteRef = prod.unidades > 1 ? Math.round(prod.unidades) : 0;

    const nuevaLista = this.itemsBorrador().map(fila => {
      if (fila.uid !== uid) return fila;
      // Si viene de una boleta leida por IA y la IA puso "1 unidad" (no sabia
      // el tamaño del paquete), pero este producto ya tiene registrado en el
      // inventario que viene en paquetes de mas de 1 unidad, se usa esa
      // referencia en vez de la de la IA: es un dato mas confiable.
      if (fila.textoBoleta) {
        if (paqueteRef > 1 && Math.round(fila.unidades) <= 1 && !fila.modoPaquete) {
          const paquetes = fila.paquetes && fila.paquetes > 0 ? fila.paquetes : 1;
          return {
            ...fila,
            productoId: prod.id ?? null,
            producto: prod.nombre,
            modoPaquete: true,
            paquetes,
            unidadesPorPaquete: paqueteRef,
            unidades: Math.round(paquetes * paqueteRef)
          };
        }
        return { ...fila, productoId: prod.id ?? null, producto: prod.nombre };
      }
      return {
        ...fila,
        productoId: prod.id ?? null,
        producto: prod.nombre,
        unidades: unidadesFinal,
        costoPaquete: costoFinal
      };
    });

    this.itemsBorrador.set(nuevaLista);
    if (!this.totalEditadoManualmente()) this.totalCompra.set(this.sumarFilas(nuevaLista));
  }

  // Señal de que probablemente se registró 1 unidad suelta cuando en realidad vino
  // una caja/paquete completo: el costo por unidad no puede superar el precio de venta.
  costoSospechoso(item: ItemBorradorMayorista): boolean {
    if (!item.productoId || !item.unidades || item.unidades <= 0 || !item.costoPaquete) return false;
    const producto = this.productosBD().find(p => p.id === item.productoId);
    const precioVenta = producto?.precioVentaActual ?? 0;
    if (!precioVenta) return false;
    const costoUnitario = item.costoPaquete / item.unidades;
    return costoUnitario > precioVenta;
  }

  private sumarFilas(lista: ItemBorradorMayorista[]): number {
    return Number(
      lista
        .reduce((sum, i) => sum + this.extraerNumero(i.costoPaquete), 0)
        .toFixed(2)
    );
  }

  // El número de boleta se recalcula por fecha (ver numerosBoleta): la próxima
  // compra, al ser la más reciente, queda como la última posición = total + 1.
  private obtenerSiguienteNumeroBoleta(): number {
    return this.compras().length + 1;
  }

  abrirModal(): void {
    if (this.bloquearSiVisor()) return;
    this.duplicadoConfirmado = '';
    this.costosForzados = false;
    const siguienteNum = this.obtenerSiguienteNumeroBoleta();
    const provs = this.proveedores();
    if (provs.length > 0) {
      const actual = provs.find(p => p.id === this.comprasRecientes()[0]?.proveedorId) ?? provs[0];
      this.proveedorId.set(actual.id);
      this.mayorista.set(actual.nombre);
    } else {
      this.proveedorId.set(null);
      this.mayorista.set('');
    }

    this.fechaCompra.set(this.obtenerFechaLocalHoy());
    this.horaCompra.set(this.obtenerHoraLocalAhora());
    this.notaCompra.set(`Boleta N.${siguienteNum}`);
    this.itemsBorrador.set([this.crearFilaVacia()]);
    this.totalEditadoManualmente.set(false);
    this.totalCompra.set(0);
    this.cerrarTodoDesplegable();
    this.errorMsg.set('');
    this.archivos.set([]);
    this.totalesBoleta.set([]);
    if (this.proveedores().length === 0) {
      this.cargarProveedoresDesdeBD();
    }
    if (this.productosBD().length === 0) {
      this.cargarProductosDesdeBD();
    }
    this.borradorRecuperado.set(false);
    this.restaurarBorrador();
    this.mostrarModal.set(true);
  }

  cerrarModal(): void {
    this.cerrarTodoDesplegable();
    this.mostrarModal.set(false);
    this.errorMsg.set('');
  }

  agregarFilaItem(): void {
    const nuevaFila = this.crearFilaVacia();
    const siguiente = [...this.itemsBorrador(), nuevaFila];
    this.itemsBorrador.set(siguiente);
    this.cerrarTodoDesplegable();
    this.totalEditadoManualmente.set(false);
    this.totalCompra.set(this.sumarFilas(siguiente));
  }

  recalcularTotalDesdeFilas(): void {
    this.totalEditadoManualmente.set(false);
    this.totalCompra.set(this.sumarFilas(this.itemsBorrador()));
  }

  progresoLectura = signal('');

  async onFotoBoleta(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const elegidos = Array.from(input.files ?? []);
    input.value = '';
    if (!elegidos.length || this.leyendoBoleta()) return;

    const libres = 10 - this.archivos().length;
    this.leyendoBoleta.set(true);
    this.errorMsg.set(elegidos.length > libres ? 'Máximo 10 boletas por compra: se omitieron algunas.' : '');

    const fotos: Blob[] = [];
    let noConvertibles = 0;
    for (const archivo of elegidos.slice(0, Math.max(0, libres))) {
      if (archivo.type === 'application/pdf') {
        fotos.push(archivo);
        continue;
      }
      try {
        fotos.push(await this.reducirImagen(archivo));
      } catch {
        // HEIC que la libreria no supo convertir (pasa con algunas fotos de
        // iPhones recientes): se omite esta en vez de romper el resto del lote.
        noConvertibles++;
      }
    }
    if (noConvertibles) {
      this.errorMsg.set(
        (noConvertibles > 1 ? `No se pudieron leer ${noConvertibles} fotos` : 'No se pudo leer 1 foto') +
        ' (formato HEIC no compatible). En tu iPhone: Ajustes > Camara > Formatos > "Mas compatible", o convierte la foto a JPG antes de subirla.'
      );
    }
    this.archivos.update(a => [...a, ...fotos]);
    this.totalesBoleta.update(x => [...x, ...fotos.map(() => 0)]);
    this.guardarFotosBorrador();
    await this.leerEnOrden(fotos);
  }

  // Una por una, para sumar en orden y no saturar la IA.
  private async leerEnOrden(fotos: Blob[]): Promise<void> {
    let fallidas = 0;
    for (const [n, foto] of fotos.entries()) {
      const indice = this.archivos().indexOf(foto);
      if (!this.mostrarModal() || indice < 0) break;
      this.progresoLectura.set(fotos.length > 1 ? ` ${n + 1} de ${fotos.length}` : '');
      if (!(await this.leerBoleta(foto, indice))) fallidas++;
    }
    this.leyendoBoleta.set(false);
    this.progresoLectura.set('');
    if (fallidas && fotos.length > 1) {
      this.errorMsg.set(`No se pudieron leer ${fallidas} de ${fotos.length} boletas. Toca "Leer de nuevo".`);
    }
  }

  // Primera foto adjunta que todavía no dejó productos (falló o se cerró la página).
  boletaSinLeer(): number {
    return this.archivos().findIndex((_, k) =>
      !this.totalesBoleta()[k] && !this.itemsBorrador().some(i => i.boleta === k));
  }

  releerBoleta(): void {
    const sinLeer = this.archivos().filter((_, k) =>
      !this.totalesBoleta()[k] && !this.itemsBorrador().some(i => i.boleta === k));
    if (!sinLeer.length || this.leyendoBoleta()) return;
    this.leyendoBoleta.set(true);
    this.errorMsg.set('');
    this.leerEnOrden(sinLeer);
  }

  quitarBoleta(k: number): void {
    const quedan = this.itemsBorrador()
      .filter(i => i.boleta !== k)
      .map(i => (i.boleta !== undefined && i.boleta > k ? { ...i, boleta: i.boleta - 1 } : i));
    const suTotal = this.totalesBoleta()[k] || 0;
    this.archivos.update(a => a.filter((_, n) => n !== k));
    this.totalesBoleta.update(x => x.filter((_, n) => n !== k));
    this.itemsBorrador.set(quedan.length ? quedan : [this.crearFilaVacia()]);
    if (quedan.length && suTotal) {
      this.totalCompra.set(Math.max(0, Number((this.totalCompra() - suTotal).toFixed(2))));
    } else {
      this.recalcularTotalDesdeFilas();
    }
    this.guardarFotosBorrador();
  }

  private async leerBoleta(foto: Blob, indice: number): Promise<boolean> {
    const datos = new FormData();
    datos.append('archivo', foto, foto.type === 'application/pdf' ? 'boleta.pdf' : 'boleta.jpg');
    try {
      const lectura = await firstValueFrom(this.http.post<any>(`${this.comprasUrl}/leer-boleta`, datos));
      // Si cerraron la ventana mientras se leía, se ignora.
      if (this.mostrarModal() && this.archivos()[indice] === foto) this.aplicarLectura(lectura, indice);
      return true;
    } catch (err: any) {
      this.errorMsg.set(typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : err?.error?.message || 'No se pudo leer la boleta. Intenta con otra foto.');
      return false;
    }
  }

  // Las fotos del celular pesan varios MB: se reducen antes de enviarlas.
  // Los iPhone guardan las fotos en formato HEIC por defecto, que la mayoria
  // de navegadores (y createImageBitmap) no saben decodificar: sin esto el
  // archivo HEIC pasaba intacto y el backend lo rechazaba ("Adjunta una
  // imagen JPG, PNG, WEBP o un PDF."), o createImageBitmap fallaba abajo.
  private esHeic(archivo: File): boolean {
    const nombre = archivo.name.toLowerCase();
    return archivo.type === 'image/heic' || archivo.type === 'image/heif'
      || nombre.endsWith('.heic') || nombre.endsWith('.heif');
  }

  private async reducirImagen(archivo: File): Promise<Blob> {
    let origen: Blob = archivo;

    if (this.esHeic(archivo)) {
      try {
        const modulo: any = await import('heic2any');
        const heic2any = modulo.default ?? modulo;
        const convertido = await heic2any({ blob: archivo, toType: 'image/jpeg', quality: 0.8 });
        origen = Array.isArray(convertido) ? convertido[0] : convertido;
      } catch {
        // Si la conversion HEIC falla (pasa con ciertas variantes de HEIC de
        // iPhones recientes que la libreria no soporta), seguimos con el
        // archivo original: el intento de abajo (createImageBitmap) tambien
        // va a fallar, y ahi se lanza el error que avisa al usuario.
      }
    }

    try {
      const imagen = await createImageBitmap(origen);
      const escala = Math.min(1, 1600 / Math.max(imagen.width, imagen.height));
      const lienzo = document.createElement('canvas');
      lienzo.width = Math.round(imagen.width * escala);
      lienzo.height = Math.round(imagen.height * escala);
      lienzo.getContext('2d')!.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
      const blob = await new Promise<Blob | null>(ok => lienzo.toBlob(ok, 'image/jpeg', 0.8));
      return blob ?? origen;
    } catch {
      if (this.esHeic(archivo)) {
        // Si sigue siendo HEIC (la conversion de arriba tambien fallo o ni se
        // intento), no lo mandamos tal cual: el backend solo acepta JPG/PNG/
        // WEBP/PDF y el error ahi es confuso. Mejor avisar aqui mismo.
        throw new Error('HEIC no soportado');
      }
      return origen;
    }
  }

  private aplicarLectura(lectura: any, indice: number): void {
    const filas: ItemBorradorMayorista[] = (lectura?.items ?? []).map((it: any) => {
      const presentaciones = Number(it?.cantidadPresentacion) || 1;
      const porPresentacion = Number(it?.unidadesPorPresentacion) || 1;
      // En esta pantalla el costo de cada fila es el importe total de la línea.
      const importe = it?.subtotalLinea != null
        ? Number(it.subtotalLinea)
        : (Number(it?.costoPresentacion) || 0) * presentaciones;
      const texto = String(it?.descripcionBoleta ?? '');
      return {
        uid: this.siguienteUid++,
        productoId: it?.productoSugeridoId ?? null,
        producto: String(it?.productoSugeridoNombre ?? texto),
        unidades: Math.round(presentaciones * porPresentacion),
        costoPaquete: Number(importe.toFixed(2)),
        textoBoleta: texto,
        boleta: indice,
        // Si la IA detecto mas de 1 unidad por presentacion (ej. "1/2 caja de
        // 6"), se precarga en modo paquete como referencia; el usuario lo
        // puede corregir si la IA se equivoco.
        modoPaquete: porPresentacion > 1,
        paquetes: presentaciones,
        unidadesPorPaquete: porPresentacion
      };
    });

    if (filas.length === 0) {
      this.errorMsg.set('No encontré productos en la foto. Intenta con más luz y la boleta completa.');
      return;
    }

    // Se suman a lo que ya había (otras boletas o productos escritos a mano).
    const previas = this.itemsBorrador().filter(i => i.producto.trim() || Number(i.costoPaquete) > 0);
    const totalPrevio = previas.length ? Number(this.totalCompra()) || 0 : 0;
    const totalLeido = Number(lectura?.totalBoleta) || 0;
    const todas = [...previas, ...filas];
    this.itemsBorrador.set(todas);
    this.totalesBoleta.update(x => x.map((v, n) => (n === indice ? totalLeido : v)));
    const manual = totalLeido > 0 || (previas.length > 0 && this.totalEditadoManualmente());
    this.totalEditadoManualmente.set(manual);
    this.totalCompra.set(manual
      ? Number((totalPrevio + (totalLeido || this.sumarFilas(filas))).toFixed(2))
      : this.sumarFilas(todas));

    // Proveedor y fecha salen de la primera boleta.
    if (previas.length) return;

    const fecha = String(lectura?.fechaEmision ?? '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(fecha)) this.fechaCompra.set(fecha);

    const nombre = String(lectura?.proveedorNombre ?? '').trim().toLowerCase();
    const proveedor = nombre
      ? this.proveedores().find(p => p.nombre.trim().toLowerCase() === nombre)
      : undefined;
    if (proveedor) {
      this.proveedorId.set(proveedor.id);
      this.mayorista.set(proveedor.nombre);
    }
  }

  // ----- Toca la foto para verla a tamaño completo, y ahi pellizcar para acercar/alejar -----
  boletaExpandida = signal(false);
  zoomEscala = signal(1);
  zoomX = signal(0);
  zoomY = signal(0);
  private pinchInicio = { distancia: 0, escala: 1, tx: 0, ty: 0 };
  private arrastreGrande = { activo: false, x: 0, y: 0 };

  zoomTransform(): string {
    return `translate(${this.zoomX()}px, ${this.zoomY()}px) scale(${this.zoomEscala()})`;
  }

  private distanciaEntreToques(t: TouchList): number {
    const a = t[0];
    const b = t[1];
    return Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY);
  }

  onTouchStartGrande(ev: TouchEvent): void {
    if (ev.touches.length === 2) {
      this.pinchInicio = {
        distancia: this.distanciaEntreToques(ev.touches),
        escala: this.zoomEscala(),
        tx: this.zoomX(),
        ty: this.zoomY()
      };
    } else if (ev.touches.length === 1 && this.zoomEscala() > 1) {
      this.arrastreGrande = { activo: true, x: ev.touches[0].clientX - this.zoomX(), y: ev.touches[0].clientY - this.zoomY() };
    }
  }

  onTouchMoveGrande(ev: TouchEvent): void {
    if (ev.touches.length === 2) {
      ev.preventDefault();
      const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
      const cx = rect.width / 2;
      const cy = rect.height / 2;
      const midX = (ev.touches[0].clientX + ev.touches[1].clientX) / 2 - rect.left;
      const midY = (ev.touches[0].clientY + ev.touches[1].clientY) / 2 - rect.top;

      const distancia = this.distanciaEntreToques(ev.touches);
      const escalaInicio = this.pinchInicio.escala;
      const factor = distancia / (this.pinchInicio.distancia || distancia);
      const nuevaEscala = Math.min(5, Math.max(1, escalaInicio * factor));

      // Mantiene fijo el punto entre los dos dedos para que no "salte" la imagen.
      const k = nuevaEscala / escalaInicio;
      const nuevaX = midX - cx - (midX - cx - this.pinchInicio.tx) * k;
      const nuevaY = midY - cy - (midY - cy - this.pinchInicio.ty) * k;

      this.zoomEscala.set(nuevaEscala);
      this.zoomX.set(nuevaEscala <= 1 ? 0 : nuevaX);
      this.zoomY.set(nuevaEscala <= 1 ? 0 : nuevaY);
    } else if (ev.touches.length === 1 && this.arrastreGrande.activo) {
      ev.preventDefault();
      this.zoomX.set(ev.touches[0].clientX - this.arrastreGrande.x);
      this.zoomY.set(ev.touches[0].clientY - this.arrastreGrande.y);
    }
  }

  onTouchEndGrande(ev: TouchEvent): void {
    if (ev.touches.length < 2) this.pinchInicio.distancia = 0;
    if (ev.touches.length === 0) this.arrastreGrande.activo = false;
  }

  dobleTapGrande(): void {
    if (this.zoomEscala() > 1) {
      this.zoomEscala.set(1);
      this.zoomX.set(0);
      this.zoomY.set(0);
    } else {
      this.zoomEscala.set(2.2);
    }
  }

  private resetZoomGrande(): void {
    this.zoomEscala.set(1);
    this.zoomX.set(0);
    this.zoomY.set(0);
    this.pinchInicio = { distancia: 0, escala: 1, tx: 0, ty: 0 };
    this.arrastreGrande = { activo: false, x: 0, y: 0 };
  }

  expandirBoleta(): void {
    this.resetZoomGrande();
    this.boletaExpandida.set(true);
  }

  cerrarBoletaGrande(): void {
    this.boletaExpandida.set(false);
    this.resetZoomGrande();
  }

  nombresBoletas(compra: RegistroCompraMayorista): string[] {
    return (compra.archivoBoleta || '').split(',').filter(Boolean);
  }

  verBoleta(nombres: string[], indice = 0): void {
    this.http.get(`${this.comprasUrl}/boleta-archivo/${nombres[indice]}`, { responseType: 'blob' }).subscribe({
      next: (blob) => {
        this.cerrarBoleta();
        this.boletaExpandida.set(false);
        const url = URL.createObjectURL(blob);
        this.vistaBoleta.set({
          url,
          segura: this.sanitizer.bypassSecurityTrustResourceUrl(url),
          pdf: blob.type === 'application/pdf',
          nombres,
          indice
        });
      },
      error: () => {
        this.exitoMsg.set('No se encontró el archivo de la boleta.');
        setTimeout(() => this.exitoMsg.set(''), 2400);
      }
    });
  }

  cerrarBoleta(): void {
    this.boletaExpandida.set(false);
    this.resetZoomGrande();
    const vista = this.vistaBoleta();
    if (vista) URL.revokeObjectURL(vista.url);
    this.vistaBoleta.set(null);
  }

  guardandoCompra = signal(false);

  // ----- Borrador: sobrevive si el celular recarga la página -----
  private readonly claveBorrador = 'bk_borrador_compra';
  private readonly claveFoto = 'bk_borrador_boleta';
  hayBorrador = signal(!!localStorage.getItem('bk_borrador_compra'));
  borradorRecuperado = signal(false);

  private readonly autoguardado = effect(() => {
    if (!this.mostrarModal()) return;
    const borrador = {
      proveedorId: this.proveedorId(),
      mayorista: this.mayorista(),
      fecha: this.fechaCompra(),
      hora: this.horaCompra(),
      total: this.totalCompra(),
      totalManual: this.totalEditadoManualmente(),
      totalesBoleta: this.totalesBoleta(),
      items: this.itemsBorrador()
    };
    const conDatos = this.archivos().length > 0 || Number(borrador.total) > 0 ||
      borrador.items.some(i => i.producto.trim() || Number(i.unidades) > 0);
    try {
      if (conDatos) localStorage.setItem(this.claveBorrador, JSON.stringify(borrador));
      else localStorage.removeItem(this.claveBorrador);
      this.hayBorrador.set(conDatos);
    } catch {
      // Sin espacio: se sigue trabajando sin borrador.
    }
  });

  private guardarFotosBorrador(): void {
    const lecturas = this.archivos().map(foto => new Promise<string>(ok => {
      const lector = new FileReader();
      lector.onload = () => ok(String(lector.result));
      lector.readAsDataURL(foto);
    }));
    Promise.all(lecturas).then(fotos => {
      try {
        localStorage.setItem(this.claveFoto, JSON.stringify(fotos));
      } catch {
        localStorage.removeItem(this.claveFoto);
      }
    });
  }

  private restaurarBorrador(): void {
    try {
      const b = JSON.parse(localStorage.getItem(this.claveBorrador) || 'null');
      if (!b?.items?.length) return;
      this.proveedorId.set(b.proveedorId);
      this.mayorista.set(b.mayorista);
      this.fechaCompra.set(b.fecha);
      this.horaCompra.set(b.hora || this.obtenerHoraLocalAhora());
      this.itemsBorrador.set(b.items);
      this.siguienteUid = Math.max(this.siguienteUid, ...b.items.map((i: ItemBorradorMayorista) => i.uid + 1));
      this.totalCompra.set(b.total);
      this.totalEditadoManualmente.set(b.totalManual);
      this.borradorRecuperado.set(true);

      const fotos: string[] = JSON.parse(localStorage.getItem(this.claveFoto) || '[]');
      this.totalesBoleta.set(fotos.map((_, k) => b.totalesBoleta?.[k] || 0));
      Promise.all(fotos.map(f => fetch(f).then(r => r.blob()))).then(blobs => this.archivos.set(blobs));
    } catch {
      this.borrarBorrador();
    }
  }

  private borrarBorrador(): void {
    localStorage.removeItem(this.claveBorrador);
    localStorage.removeItem(this.claveFoto);
    this.hayBorrador.set(false);
    this.borradorRecuperado.set(false);
  }

  descartarBorrador(): void {
    this.borrarBorrador();
    this.mostrarModal.set(false);
    this.abrirModal();
  }

  sinProductos(): boolean {
    return !this.itemsBorrador().some(i => i.producto.trim());
  }
  private duplicadoConfirmado = '';
  // true cuando el usuario ya vio el aviso de costo-por-unidad-sospechoso
  // y confirmo que quiere guardar igual (toco Guardar una segunda vez).
  private costosForzados = false;

  async guardarCompra(): Promise<void> {
    if (this.guardandoCompra()) return;
    const itemsValidos = this.itemsBorrador()
      .filter(i => i.producto.trim() && Number(i.unidades) > 0 && Number(i.costoPaquete) >= 0)
      .map(i => ({
        productoId: i.productoId ?? null,
        producto: i.producto.trim(),
        unidades: Number(i.unidades),
        costoPaquete: Number(i.costoPaquete)
      }));

    const totalFinal = Number(this.totalCompra()) || 0;

    if (itemsValidos.length === 0 || totalFinal <= 0) {
      this.errorMsg.set('Agrega al menos un producto con unidades y un total mayor a 0.');
      return;
    }

    // Costo por unidad mayor al precio de venta: se avisa y se pide un
    // segundo toque en Guardar para confirmar (en vez de bloquear seco).
    const sospechosos = this.itemsBorrador().filter(i => this.costoSospechoso(i));
    if (sospechosos.length && !this.costosForzados) {
      this.costosForzados = true;
      const nombres = sospechosos.map(i => i.producto).join(', ');
      this.errorMsg.set(
        `Ojo: el costo por unidad de ${nombres} sale más caro que el precio de venta ` +
        '(puede ser que sea 1 caja/paquete y no 1 unidad suelta). Si está bien así, toca Guardar de nuevo.'
      );
      return;
    }

    const numeroBoleta = this.obtenerSiguienteNumeroBoleta();
    const notaFinal = `Boleta N.${numeroBoleta}`;
    const provSeleccionado = this.proveedores().find(p => p.id === this.proveedorId());
    const nombreMayorista = (provSeleccionado?.nombre || this.mayorista().trim() || 'Mayorista general');

    const payload = {
      proveedorId: this.proveedorId(),
      mayorista: nombreMayorista,
      fecha: `${this.fechaCompra() || this.obtenerFechaLocalHoy()}T${this.horaCompra() || this.obtenerHoraLocalAhora()}:00`,
      nota: notaFinal,
      total: Number(totalFinal.toFixed(2)),
      items: itemsValidos,
      forzarCostos: this.costosForzados
    };

    // Mismo proveedor, fecha y total ya registrados: pedir un segundo toque.
    const firma = `${payload.mayorista}|${payload.fecha}|${payload.total}`;
    const repetida = this.compras().find(c => `${c.mayorista}|${c.fecha}|${Number(c.total.toFixed(2))}` === firma);
    if (repetida && this.duplicadoConfirmado !== firma) {
      this.duplicadoConfirmado = firma;
      this.errorMsg.set(`Ojo: ya registraste una compra igual (${repetida.nota || 'mismo total y fecha'}). Si es otra, toca Guardar de nuevo.`);
      return;
    }

    this.guardandoCompra.set(true);
    this.errorMsg.set('');
    const nombres: string[] = [];
    for (const foto of this.archivos()) {
      const datos = new FormData();
      datos.append('archivo', foto, foto.type === 'application/pdf' ? 'boleta.pdf' : 'boleta.jpg');
      try {
        const subida = await firstValueFrom(
          this.http.post<{ nombre: string }>(`${this.comprasUrl}/boleta-archivo`, datos));
        nombres.push(subida.nombre);
      } catch {
        this.errorMsg.set('No se pudieron guardar las fotos. Intenta otra vez.');
        this.guardandoCompra.set(false);
        return;
      }
    }
    const archivoBoleta = nombres.length ? nombres.join(',') : null;

    this.http.post<any>(this.comprasUrl, { ...payload, archivoBoleta }).subscribe({
      next: (res) => {
        this.guardandoCompra.set(false);
        this.borrarBorrador();
        const creada = this.mapearCompraDesdeBackend(res);
        this.compras.update(actuales => [creada, ...actuales]);
        this.cargarProductosDesdeBD(true);
        this.mostrarModal.set(false);
        this.errorMsg.set('');
        const numeroFinal = this.numerosBoleta().get(creada.id) ?? creada.numeroBoleta;
        this.exitoMsg.set(`Compra guardada (Boleta N.${numeroFinal})`);
        setTimeout(() => this.exitoMsg.set(''), 2400);
      },
      error: (err) => {
        this.guardandoCompra.set(false);
        this.errorMsg.set(typeof err?.error === 'string' ? err.error : err?.error?.message || 'No se pudo guardar la compra. Intenta de nuevo.');
      }
    });
  }
}

export { ComprasMayoristas as ComprasMayoristasComponent };