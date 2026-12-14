import { Component, OnInit, OnDestroy, HostListener, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Subscription, merge, debounceTime } from 'rxjs';
import { environment } from '../../environments/environment';
import { BodegaApiService } from '../../services/bodega-api.service';
import { Proveedor, ProveedorService } from '../../services/proveedor.service';
import { TiempoRealService } from '../../services/tiempo-real.service';

export interface ProductoReferenciaBD {
  id?: number | null;
  nombre: string;
  unidades: number;
  costoPaquete: number;
}

export interface ItemCompraMayorista {
  productoId?: number | null;
  producto: string;
  unidades: number;
  costoPaquete: number;
}

export interface ItemBorradorMayorista extends ItemCompraMayorista {
  uid: number;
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
  imports: [CommonModule, FormsModule],
  templateUrl: './comprasmayoristas.html',
  styleUrl: './comprasmayoristas.css'
})
export class ComprasMayoristas implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly api = inject(BodegaApiService);
  private readonly proveedorService = inject(ProveedorService);
  private readonly tiempoReal = inject(TiempoRealService);
  private readonly comprasUrl = this.resolverComprasUrl();
  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private sseSub?: Subscription;
  private siguienteUid = 1;

  compras = signal<RegistroCompraMayorista[]>([]);
  proveedores = signal<Proveedor[]>([]);
  productosBD = signal<ProductoReferenciaBD[]>([]);

  // Buscador de proveedor dentro del modal
  mostrarListaProveedores = signal(false);
  filtrandoProveedor = signal(false);

  // Buscador de producto por fila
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
  errorProveedorMsg = signal('');
  errorListaProvMsg = signal('');
  exitoMsg = signal('');

  // Selección de proveedor existente dentro de la compra
  proveedorId = signal<number | null>(null);
  mayorista = signal('');

  // Alta de nuevo proveedor desde el botón exterior
  guardandoProveedor = signal(false);
  nuevoProveedorNombre = signal('');
  nuevoProveedorTelefono = signal('');
  nuevoProveedorReferencia = signal('');

  fechaCompra = signal(this.obtenerFechaLocalHoy());
  notaCompra = signal('');
  totalCompra = signal<number>(0);
  totalEditadoManualmente = signal<boolean>(false);

  proveedoresFiltrados = computed(() => {
    const lista = this.proveedores();
    if (!this.filtrandoProveedor()) {
      return lista;
    }
    const q = (this.mayorista() || '').trim().toLowerCase();
    if (!q) return lista;
    return lista.filter(p =>
      p.nombre.toLowerCase().includes(q) ||
      (p.referencia || '').toLowerCase().includes(q)
    );
  });

  comprasFiltradas = computed(() => {
    const q = this.busqueda().trim().toLowerCase();
    if (!q) return this.compras();
    return this.compras().filter(c =>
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
          this.cargarProductosDesdeBD();
        }
      });

    this.refreshTimer = setInterval(() => {
      if (
        !this.mostrarModal() &&
        !this.mostrarModalProveedor() &&
        !this.mostrarModalListaProveedores() &&
        !this.confirmacionEliminar()
      ) {
        this.cargarComprasDesdeBD();
        this.cargarProveedoresDesdeBD();
      }
    }, 15000);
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
      total: Number(raw?.totalCompra ?? raw?.total ?? 0)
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
        this.compras.set([]);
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

  formatearFechaVisual(fechaIso: string): string {
    if (!fechaIso) return '';
    const partes = fechaIso.split('-');
    if (partes.length !== 3) return fechaIso;
    return `${partes[2]}/${partes[1]}/${partes[0]}`;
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
    const nombre = String(
      p?.nombre ??
      p?.nombreProducto ??
      p?.productoNombre ??
      p?.titulo ??
      p?.descripcion ??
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

    return {
      id: p?.id ?? null,
      nombre,
      unidades,
      costoPaquete
    };
  }

  cargarProveedoresDesdeBD(): void {
    this.proveedorService.listar().subscribe({
      next: (lista) => {
        const provs = Array.isArray(lista) ? lista : [];
        this.proveedores.set(provs);
        if (this.proveedorId() == null && provs.length > 0 && !this.mayorista().trim()) {
          this.proveedorId.set(provs[0].id);
          this.mayorista.set(provs[0].nombre);
        }
      },
      error: () => {
        this.proveedores.set([]);
      }
    });
  }

  abrirListaProveedores(inputEl?: HTMLInputElement): void {
    this.cerrarBuscadorSiAbierto();
    this.filtrandoProveedor.set(false);
    this.mostrarListaProveedores.set(true);
    if (inputEl) {
      inputEl.focus();
    }
  }

  cerrarListaProveedores(): void {
    this.mostrarListaProveedores.set(false);
    this.filtrandoProveedor.set(false);
  }

  onEscribirProveedor(texto: string): void {
    this.mayorista.set(texto);
    this.proveedorId.set(null);
    this.filtrandoProveedor.set(true);
    this.mostrarListaProveedores.set(true);
  }

  seleccionarProveedorLista(prov: Proveedor): void {
    this.proveedorId.set(prov.id);
    this.mayorista.set(prov.nombre);
    this.cerrarListaProveedores();
  }

  cerrarTodoDesplegable(): void {
    this.cerrarBuscadorSiAbierto();
    this.cerrarListaProveedores();
  }

  abrirModalListaProveedores(): void {
    this.cerrarTodoDesplegable();
    this.errorListaProvMsg.set('');
    this.cargarProveedoresDesdeBD();
    this.mostrarModalListaProveedores.set(true);
  }

  cerrarModalListaProveedores(): void {
    this.mostrarModalListaProveedores.set(false);
    this.errorListaProvMsg.set('');
    this.cargarProveedoresDesdeBD();
  }

  usarProveedorEnCompra(prov: Proveedor): void {
    this.proveedorId.set(prov.id);
    this.mayorista.set(prov.nombre);
    this.cerrarModalListaProveedores();
    this.abrirModal();
  }

  pedirConfirmarEliminarProveedor(prov: Proveedor): void {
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
    const detalle = compra.nota ? `${compra.nota} · ${compra.mayorista}` : compra.mayorista;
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
          this.confirmacionEliminar.set(null);
          this.errorListaProvMsg.set(err?.error?.message || 'No se pudo eliminar el proveedor.');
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
        this.confirmacionEliminar.set(null);
        this.errorMsg.set(err?.error?.message || 'No se pudo eliminar el registro.');
      }
    });
  }

  abrirModalProveedor(): void {
    this.cerrarTodoDesplegable();
    this.errorProveedorMsg.set('');
    this.nuevoProveedorNombre.set('');
    this.nuevoProveedorTelefono.set('');
    this.nuevoProveedorReferencia.set('');
    this.mostrarModalProveedor.set(true);
  }

  cerrarModalProveedor(): void {
    this.mostrarModalProveedor.set(false);
    this.errorProveedorMsg.set('');
    this.cargarProveedoresDesdeBD();
  }

  guardarNuevoProveedor(): void {
    const nombreLimpio = this.nuevoProveedorNombre().trim();
    if (!nombreLimpio) {
      this.errorProveedorMsg.set('Escribe el nombre del proveedor.');
      return;
    }

    this.guardandoProveedor.set(true);
    this.errorProveedorMsg.set('');

    this.proveedorService.crear({
      nombre: nombreLimpio,
      telefono: this.nuevoProveedorTelefono().trim() || null,
      referencia: this.nuevoProveedorReferencia().trim() || null
    }).subscribe({
      next: (creado) => {
        this.proveedores.update(actuales =>
          [...actuales, creado].sort((a, b) => a.nombre.localeCompare(b.nombre))
        );
        this.proveedorId.set(creado.id);
        this.mayorista.set(creado.nombre);
        this.guardandoProveedor.set(false);
        this.mostrarModalProveedor.set(false);
        this.errorProveedorMsg.set('');
        this.exitoMsg.set(`Proveedor "${creado.nombre}" guardado`);
        setTimeout(() => this.exitoMsg.set(''), 2000);
      },
      error: (err) => {
        this.guardandoProveedor.set(false);
        this.errorProveedorMsg.set(err?.error?.message || 'No se pudo guardar el proveedor.');
      }
    });
  }

  private cargarProductosDesdeBD(): void {
    this.api.listarProductosActivos().subscribe({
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
        this.productosBD.set([]);
      }
    });
  }

  obtenerSugerenciasFila(uid: number, texto: string): ProductoReferenciaBD[] {
    const lista = this.productosBD();
    if (this.modoFiltroActivoUid() !== uid) {
      return lista;
    }
    const q = (texto || '').trim().toLowerCase();
    if (!q) return lista;
    return lista.filter(prod => prod.nombre.toLowerCase().includes(q));
  }

  cerrarBuscadorSiAbierto(): void {
    this.filaBuscandoUid.set(null);
    this.modoFiltroActivoUid.set(null);
  }

  abrirBuscadorFila(uid: number): void {
    this.cerrarListaProveedores();
    this.filaBuscandoUid.set(uid);
  }

  activarReemplazoProducto(uid: number, inputEl?: HTMLInputElement): void {
    this.cerrarListaProveedores();
    this.filaBuscandoUid.set(uid);
    this.modoFiltroActivoUid.set(null);
    if (inputEl) {
      inputEl.focus();
      setTimeout(() => {
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      });
    }
  }

  onEscribirProducto(uid: number, valor: string): void {
    this.modoFiltroActivoUid.set(uid);
    this.itemsBorrador.update(lista =>
      lista.map(fila => (fila.uid === uid ? { ...fila, productoId: null, producto: valor } : fila))
    );
    this.filaBuscandoUid.set(uid);
  }

  onCambiarUnidades(uid: number, valor: any): void {
    const num = this.extraerNumero(valor);
    this.itemsBorrador.update(lista =>
      lista.map(fila => (fila.uid === uid ? { ...fila, unidades: num >= 0 ? Math.round(num) : 0 } : fila))
    );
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

    const nuevaLista = this.itemsBorrador().map(fila =>
      fila.uid === uid
        ? {
            ...fila,
            productoId: prod.id ?? null,
            producto: prod.nombre,
            unidades: unidadesFinal,
            costoPaquete: costoFinal
          }
        : fila
    );

    this.itemsBorrador.set(nuevaLista);
    this.cerrarBuscadorSiAbierto();
    this.totalEditadoManualmente.set(false);
    this.totalCompra.set(this.sumarFilas(nuevaLista));
  }

  vaciarFilaItem(uid: number, inputEl?: HTMLInputElement): void {
    if (inputEl) {
      inputEl.value = '';
    }
    const nuevaLista = this.itemsBorrador().map(fila =>
      fila.uid === uid
        ? {
            ...fila,
            productoId: null,
            producto: '',
            unidades: 0,
            costoPaquete: 0
          }
        : fila
    );
    this.itemsBorrador.set(nuevaLista);
    if (this.filaBuscandoUid() === uid) {
      this.cerrarBuscadorSiAbierto();
    }
    this.totalEditadoManualmente.set(false);
    this.totalCompra.set(this.sumarFilas(nuevaLista));
  }

  private sumarFilas(lista: ItemBorradorMayorista[]): number {
    return Number(
      lista
        .reduce((sum, i) => sum + this.extraerNumero(i.costoPaquete), 0)
        .toFixed(2)
    );
  }

  private obtenerSiguienteNumeroBoleta(): number {
    const lista = this.compras();
    if (!Array.isArray(lista) || lista.length === 0) {
      return 1;
    }

    const maxExistente = lista.reduce(
      (max, c) => Math.max(max, Number(c?.numeroBoleta) || 0),
      0
    );

    return Math.max(maxExistente, lista.length) + 1;
  }

  abrirModal(): void {
    const siguienteNum = this.obtenerSiguienteNumeroBoleta();
    const provs = this.proveedores();
    if (provs.length > 0) {
      const actual = provs.find(p => p.id === this.proveedorId()) ?? provs[0];
      this.proveedorId.set(actual.id);
      this.mayorista.set(actual.nombre);
    } else {
      this.proveedorId.set(null);
      this.mayorista.set('');
    }

    this.fechaCompra.set(this.obtenerFechaLocalHoy());
    this.notaCompra.set(`Boleta N.${siguienteNum}`);
    this.itemsBorrador.set([this.crearFilaVacia()]);
    this.totalEditadoManualmente.set(false);
    this.totalCompra.set(0);
    this.cerrarTodoDesplegable();
    this.errorMsg.set('');
    this.cargarProveedoresDesdeBD();
    this.cargarProductosDesdeBD();
    this.mostrarModal.set(true);
  }

  cerrarModal(): void {
    this.cerrarTodoDesplegable();
    this.mostrarModal.set(false);
    this.errorMsg.set('');
    this.cargarComprasDesdeBD();
    this.cargarProveedoresDesdeBD();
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

  guardarCompra(): void {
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

    const numeroBoleta = this.obtenerSiguienteNumeroBoleta();
    const notaFinal = `Boleta N.${numeroBoleta}`;
    const provSeleccionado = this.proveedores().find(p => p.id === this.proveedorId());
    const nombreMayorista = (provSeleccionado?.nombre || this.mayorista().trim() || 'Mayorista general');

    const payload = {
      proveedorId: this.proveedorId(),
      mayorista: nombreMayorista,
      fecha: this.fechaCompra() || this.obtenerFechaLocalHoy(),
      nota: notaFinal,
      total: Number(totalFinal.toFixed(2)),
      items: itemsValidos
    };

    this.http.post<any>(this.comprasUrl, payload).subscribe({
      next: (res) => {
        const creada = this.mapearCompraDesdeBackend(res);
        this.compras.update(actuales => [creada, ...actuales]);
        this.cargarProductosDesdeBD();
        this.mostrarModal.set(false);
        this.errorMsg.set('');
        this.exitoMsg.set(`Compra guardada (${creada.nota || notaFinal})`);
        setTimeout(() => this.exitoMsg.set(''), 2400);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.message || 'No se pudo guardar la compra en MySQL.');
      }
    });
  }
}

export { ComprasMayoristas as ComprasMayoristasComponent };