import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, merge, debounceTime, timeout } from 'rxjs';
import {
  BodegaApiService,
  ClienteFiado,
  NuevoClienteFiadoDTO
} from '../../services/bodega-api.service';
import { CarritoStateService } from '../../services/carrito-state.service';
import { EscanerBarras } from '../../components/escaner-barras/escaner-barras';
import { TiempoRealService } from '../../services/tiempo-real.service';
import { nombreCompletoProducto, textoBusquedaProducto, formatearUnidadGramaje } from '../../shared/producto-nombre.util';

@Component({
  selector: 'app-vender',
  standalone: true,
  imports: [CommonModule, FormsModule, EscanerBarras],
  templateUrl: './vender.html',
  styleUrl: './vender.css'
})
export class Vender implements OnInit, OnDestroy {
  private api = inject(BodegaApiService);
  private carritoState = inject(CarritoStateService);
  private tiempoReal = inject(TiempoRealService);
  public cdr = inject(ChangeDetectorRef);
  private sseSub?: Subscription;

  @ViewChild('categoriasTrack') categoriasTrack?: ElementRef<HTMLElement>;

  productos: any[] = [];
  categorias: any[] = [];
  clientes: ClienteFiado[] = [];
  carrito: any[] = [];

  busqueda: string = '';
  mostrarRecientes: boolean = false;
  busquedasRecientes: string[] = [];
  private readonly STORAGE_KEY_BUSQUEDAS = 'bodega_kelly_busquedas_recientes';

  categoriaSeleccionadaId: number | null = null;
  subcategoriaSeleccionadaId: number | null = null;
  marcaSeleccionada: string | null = null;

  carritoAbierto: boolean = false;
  escanerVentaAbierto: boolean = false;
  qrAmpliado: boolean = false;
  tipoPago: string = 'CONTADO';
  metodoPago: string = 'EFECTIVO';
  clienteSeleccionadoId: number | null = null;
  montoRecibido: number | null = null;
  guardando: boolean = false;

  readonly rutasQrYapePlin: string[] = [
    '/pagos/qr-yape-plin.png',
    '/pagos/qr-yape-plin.jpg',
    '/pagos/qr-yape-plin.jpeg',
    '/pagos/qr-yape-plin.webp'
  ];

  mostrarFormNuevoClienteFiado: boolean = false;
  guardandoClienteFiado: boolean = false;
  nuevoClienteFiado: NuevoClienteFiadoDTO = {
    nombre: '',
    telefono: '',
    referencia: '',
    limiteCredito: null
  };

  popupExito: string = '';
  popupError: string = '';
  private timerExito: any;

  imagenesFallidas = new Set<string>();

  marcasDestacadas = [
    { nombre: 'Inca Kola', filtro: 'inca kola', subclave: 'gaseosa', logo: '/logos/inca-kola.png', bg: '#FFD100', color: '#0033A0', siglas: 'INCA KOLA', icono: 'bi-cup-straw' },
    { nombre: 'Coca Cola', filtro: 'coca cola', subclave: 'gaseosa', logo: '/logos/coca-cola.png', bg: '#E61D2B', color: '#FFFFFF', siglas: 'Coca-Cola', icono: 'bi-cup-straw' },
    { nombre: 'Guaraná', filtro: 'guarana', subclave: 'gaseosa', logo: '/logos/guarana.png', bg: '#009B3A', color: '#FFD100', siglas: 'GUARANÁ', icono: 'bi-cup-straw' },
    { nombre: 'Pepsi', filtro: 'pepsi', subclave: 'gaseosa', logo: '/logos/pepsi.png', bg: '#004B93', color: '#FFFFFF', siglas: 'PEPSI', icono: 'bi-cup-straw' },
    { nombre: 'Volt', filtro: 'volt', subclave: 'energizante', logo: '/logos/volt.png', bg: '#111111', color: '#39FF14', siglas: 'VOLT', icono: 'bi-lightning-charge-fill' },
    { nombre: 'Sporade', filtro: 'sporade', subclave: 'rehidratante', logo: '/logos/sporade.png', bg: '#00A8E8', color: '#FFFFFF', siglas: 'SPORADE', icono: 'bi-activity' },
    { nombre: 'Gatorade', filtro: 'gatorade', subclave: 'rehidratante', logo: '/logos/gatorade.png', bg: '#FF671F', color: '#FFFFFF', siglas: 'GATORADE', icono: 'bi-activity' },
    { nombre: 'Jugos', filtro: 'jugos', subclave: 'jugo', logo: '/logos/frugos.png', bg: '#FEF3C7', color: '#B45309', siglas: 'JUGOS', icono: 'bi-cup-hot-fill' },
    { nombre: 'Aguas', filtro: 'agua', subclave: 'agua', logo: '/logos/agua-cielo.png', bg: '#E0F2FE', color: '#0284C7', siglas: 'AGUAS', icono: 'bi-droplet-fill' }
  ];

  ngOnInit(): void {
    this.restaurarEstadoCarrito();
    this.cargarBusquedasRecientes();
    this.cargarDatos();

    this.sseSub = merge(
      this.tiempoReal.escuchar('productos'),
      this.tiempoReal.escuchar('categorias'),
      this.tiempoReal.escuchar('fiados')
    )
      .pipe(debounceTime(250))
      .subscribe(() => {
        if (
          !this.guardando &&
          !this.guardandoClienteFiado &&
          !this.carritoAbierto &&
          !this.qrAmpliado &&
          !this.mostrarFormNuevoClienteFiado
        ) {
          this.cargarDatos(true);
        }
      });
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
    if (this.timerExito) {
      clearTimeout(this.timerExito);
    }
    this.desbloquearScrollFondo();
    this.sincronizarCarrito();
  }

  trackById(_index: number, item: any): any {
    return item?.id ?? _index;
  }

  trackByTexto(_index: number, item: string): string {
    return item;
  }

  trackByMarca(_index: number, item: any): string {
    return item?.filtro ?? String(_index);
  }

  trackByItemProductoId(_index: number, item: any): any {
    return (item?.producto?.id ?? _index) + (item?.esPaquete ? '-paq' : '-un');
  }

  abrirCarrito(): void {
    this.carritoAbierto = true;
    this.reintentarQrYapePlin();
    this.bloquearScrollFondo();
    this.cdr.detectChanges();
  }

  cerrarCarrito(): void {
    this.listaClientesAbierta = false;
    this.confirmarVaciado = false;
    this.qrAmpliado = false;
    this.carritoAbierto = false;
    this.desbloquearScrollFondo();
    this.cargarDatos();
    this.cdr.detectChanges();
  }

  abrirQrAmpliado(): void {
    if (!this.obtenerRutaQrYapePlin()) return;
    this.qrAmpliado = true;
    this.cdr.detectChanges();
  }

  cerrarQrAmpliado(): void {
    this.qrAmpliado = false;
    this.cdr.detectChanges();
  }

  private bloquearScrollFondo(): void {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }
  }

  private desbloquearScrollFondo(): void {
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
  }

  desplazarCategorias(delta: number): void {
    const el = this.categoriasTrack?.nativeElement;
    if (!el) return;
    el.scrollBy({ left: delta, behavior: 'smooth' });
  }

  private restaurarEstadoCarrito(): void {
    const guardado = this.carritoState.obtenerEstado();
    this.carrito = Array.isArray(guardado.carrito) ? [...guardado.carrito] : [];
    this.tipoPago = guardado.tipoPago || 'CONTADO';
    this.metodoPago = guardado.metodoPago || 'EFECTIVO';
    this.clienteSeleccionadoId = guardado.clienteSeleccionadoId ?? null;
    this.montoRecibido = guardado.montoRecibido ?? null;
  }

  private sincronizarCarrito(): void {
    this.carritoState.guardarEstado({
      carrito: this.carrito,
      tipoPago: this.tipoPago,
      metodoPago: this.metodoPago,
      clienteSeleccionadoId: this.clienteSeleccionadoId,
      montoRecibido: this.montoRecibido
    });
  }

  private sincronizarItemsConCatalogo(): void {
    if (this.carrito.length === 0) return;

    const mapaProductos = new Map<number, any>(
      this.productos.map(p => [Number(p.id), p])
    );

    this.carrito = this.carrito
      .map(item => {
        const actualizado = mapaProductos.get(Number(item.producto?.id));
        if (!actualizado) return null;
        const stockReal = Number(actualizado.stockActual ?? 0);
        if (stockReal <= 0) return null;

        if (item.esPaquete) {
          const unidPaqAct = Number(actualizado.unidadesPaquete ?? 1);
          const precioPaqAct = Number(actualizado.precioVentaPaquete ?? 0);
          if (unidPaqAct <= 1 || precioPaqAct <= 0) return null;
          const paquetesActuales = Math.floor(Number(item.cantidad) / unidPaqAct);
          const paquetesDisponibles = Math.floor(stockReal / unidPaqAct);
          const paquetesFinal = Math.min(paquetesActuales, paquetesDisponibles);
          if (paquetesFinal <= 0) return null;
          return {
            ...item,
            producto: actualizado,
            cantidad: paquetesFinal * unidPaqAct,
            precioUnitario: precioPaqAct / unidPaqAct
          };
        }

        return {
          ...item,
          producto: actualizado,
          cantidad: Math.min(Number(item.cantidad), stockReal),
          precioUnitario: actualizado.precioVentaActual
        };
      })
      .filter((item): item is any => item !== null);

    this.sincronizarCarrito();
  }

  obtenerRutaQrYapePlin(): string | null {
    for (const ruta of this.rutasQrYapePlin) {
      if (!this.imagenesFallidas.has(ruta)) {
        return ruta;
      }
    }
    return null;
  }

  reintentarQrYapePlin(): void {
    for (const ruta of this.rutasQrYapePlin) {
      this.imagenesFallidas.delete(ruta);
    }
    this.cdr.detectChanges();
  }

  alternarFormNuevoClienteFiado(): void {
    this.mostrarFormNuevoClienteFiado = !this.mostrarFormNuevoClienteFiado;
    if (this.mostrarFormNuevoClienteFiado) {
      this.nuevoClienteFiado = {
        nombre: '',
        telefono: '',
        referencia: '',
        limiteCredito: null
      };
    }
    this.cdr.detectChanges();
  }

  guardarNuevoClienteFiado(): void {
    const nombreLimpio = (this.nuevoClienteFiado.nombre || '').trim();
    if (!nombreLimpio) {
      this.mostrarPopupError('Escribe el nombre o apodo del cliente.');
      return;
    }

    const telefonoLimpio = (this.nuevoClienteFiado.telefono || '').trim();
    const referenciaLimpia = (this.nuevoClienteFiado.referencia || '').trim();
    const limiteRaw = this.nuevoClienteFiado.limiteCredito;

    const payload: NuevoClienteFiadoDTO = {
      nombre: nombreLimpio,
      telefono: telefonoLimpio ? telefonoLimpio : null,
      referencia: referenciaLimpia ? referenciaLimpia : null,
      limiteCredito:
        limiteRaw !== null && limiteRaw !== undefined && Number(limiteRaw) >= 0
          ? Number(limiteRaw)
          : null
    };

    this.guardandoClienteFiado = true;
    this.api.crearClienteFiado(payload).subscribe({
      next: (creado: ClienteFiado) => {
        this.guardandoClienteFiado = false;
        this.mostrarFormNuevoClienteFiado = false;

        if (creado) {
          const yaExiste = this.clientes.some(c => Number(c.id) === Number(creado.id));
          if (!yaExiste) {
            this.clientes = [...this.clientes, creado];
          }
          this.clienteSeleccionadoId = creado.id;
        }

        this.sincronizarCarrito();
        this.api.listarClientesFiado().subscribe(lista => {
          this.clientes = lista || this.clientes;
          if (creado?.id != null) {
            this.clienteSeleccionadoId = creado.id;
          }
          this.sincronizarCarrito();
          this.cdr.detectChanges();
        });

        this.mostrarPopupExito('Cliente guardado');
      },
      error: (err) => {
        this.guardandoClienteFiado = false;
        const msg =
          typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || 'No se pudo guardar el cliente de fiado.';
        this.mostrarPopupError(msg);
      }
    });
  }

  obtenerIconoCategoria(nombre: string): string {
    const n = this.normalizarTexto(nombre);

    if (n.includes('gaseosa')) return 'bi-cup-straw';
    if (n.includes('energizante')) return 'bi-lightning-charge-fill';
    if (n.includes('rehidratante')) return 'bi-activity';
    if (n.includes('jugo')) return 'bi-cup-fill';
    if (n.includes('agua')) return 'bi-droplet-fill';

    if (n.includes('galleta')) return 'bi-cookie';
    if (n.includes('chocolate') || n.includes('wafer')) return 'bi-heart-fill';
    if (n.includes('piqueo') || n.includes('snack')) return 'bi-bag-fill';
    if (n.includes('caramelo') || n.includes('chupete')) return 'bi-stars';

    if (n.includes('arroz') || n.includes('menestra')) return 'bi-basket2-fill';
    if (n.includes('fideo') || n.includes('pasta')) return 'bi-layers-fill';
    if (n.includes('aceite') || n.includes('vinagre')) return 'bi-droplet-half';
    if (n.includes('azucar') || n.includes('sal') || n.includes('condimento')) return 'bi-moisture';
    if (n.includes('conserva') || n.includes('enlatado')) return 'bi-archive-fill';
    if (n.includes('desayuno') || n.includes('cafe') || n.includes('avena')) return 'bi-cup-hot-fill';

    if (n.includes('leche')) return 'bi-cup-fill';
    if (n.includes('yogur')) return 'bi-cup-straw';
    if (n.includes('queso') || n.includes('mantequilla')) return 'bi-slice';
    if (n.includes('huevo') || n.includes('embutido')) return 'bi-egg-fried';

    if (n.includes('pan') || n.includes('tostada') || n.includes('keke') || n.includes('bizcocho')) return 'bi-cake2-fill';

    if (n.includes('detergente') || n.includes('suavizante') || n.includes('lejia') || n.includes('lavavajilla')) return 'bi-stars';
    if (n.includes('papel')) return 'bi-file-earmark-text-fill';

    if (n.includes('jabon') || n.includes('champu') || n.includes('bucal') || n.includes('panal')) return 'bi-shield-plus';

    if (n.includes('crema') || n.includes('hielo') || n.includes('vasito') || n.includes('helado')) return 'bi-snow2';

    if (n.includes('cuaderno') || n.includes('lapicero') || n.includes('papeleria') || n.includes('util')) return 'bi-pencil-fill';

    if (n.includes('descartable') || n.includes('bolsa')) return 'bi-bag-check-fill';
    if (n.includes('ferreteria')) return 'bi-tools';

    if (n.includes('verdura') || n.includes('tuberculo') || n.includes('fruta')) return 'bi-apple';

    if (n.includes('bebida')) return 'bi-cup-straw';
    if (n.includes('golosina')) return 'bi-cookie';
    if (n.includes('abarrote')) return 'bi-basket3-fill';
    if (n.includes('lacteo')) return 'bi-egg-fried';
    if (n.includes('panaderia') || n.includes('pasteleria')) return 'bi-cake2-fill';
    if (n.includes('limpieza')) return 'bi-bucket-fill';
    if (n.includes('cuidado personal')) return 'bi-heart-pulse-fill';
    if (n.includes('bazar')) return 'bi-shop-window';

    return 'bi-tag-fill';
  }

  obtenerEstiloPlaceholder(prod: any): { icono: string; bg: string; color: string } {
    const subNombre = prod?.categoria?.nombre || '';
    const padreNombre = prod?.categoria?.categoriaPadre?.nombre || '';
    const texto = this.normalizarTexto(`${padreNombre} ${subNombre} ${nombreCompletoProducto(prod)}`);
    const icono = this.obtenerIconoCategoria(subNombre || padreNombre || nombreCompletoProducto(prod));

    if (texto.includes('energizante')) return { icono, bg: '#18181b', color: '#4ade80' };
    if (texto.includes('agua')) return { icono, bg: '#e0f2fe', color: '#0284c7' };
    if (texto.includes('jugo')) return { icono, bg: '#ffedd5', color: '#ea580c' };
    if (texto.includes('rehidratante')) return { icono, bg: '#dbeafe', color: '#2563eb' };
    if (texto.includes('bebida') || texto.includes('gaseosa')) return { icono, bg: '#fef3c7', color: '#d97706' };
    if (texto.includes('helado')) return { icono, bg: '#cffafe', color: '#0891b2' };
    if (texto.includes('snack') || texto.includes('golosina') || texto.includes('galleta')) return { icono, bg: '#fce7f3', color: '#db2777' };
    if (texto.includes('abarrote')) return { icono, bg: '#fef9c3', color: '#ca8a04' };
    if (texto.includes('lacteo') || texto.includes('huevo')) return { icono, bg: '#f1f5f9', color: '#475569' };
    if (texto.includes('panaderia')) return { icono, bg: '#fde68a', color: '#92400e' };
    if (texto.includes('limpieza')) return { icono, bg: '#e0e7ff', color: '#4f46e5' };
    if (texto.includes('cuidado personal')) return { icono, bg: '#fae8ff', color: '#c026d3' };
    if (texto.includes('util')) return { icono, bg: '#ede9fe', color: '#7c3aed' };
    if (texto.includes('fruta') || texto.includes('verdura')) return { icono, bg: '#dcfce7', color: '#16a34a' };

    return { icono: 'bi-box-seam', bg: '#f3f4f6', color: '#6b7280' };
  }

  get marcasDeSubcategoria() {
    if (this.subcategoriaSeleccionadaId === null) return [];
    const sub = this.categorias.find(c => Number(c.id) === Number(this.subcategoriaSeleccionadaId));
    const nombreSub = this.normalizarTexto(sub?.nombre || '');
    if (!nombreSub) return [];

    return this.marcasDestacadas.filter(m => nombreSub.includes(m.subclave));
  }

  mostrarPopupExito(mensaje: string): void {
    this.popupError = '';
    this.popupExito = mensaje;
    if (this.timerExito) {
      clearTimeout(this.timerExito);
    }
    this.cdr.detectChanges();
    this.timerExito = setTimeout(() => {
      this.popupExito = '';
      this.cdr.detectChanges();
    }, 2200);
  }

  mostrarPopupError(mensaje: string): void {
    this.popupExito = '';
    this.popupError = mensaje;
    this.cdr.detectChanges();
  }

  cerrarPopupError(): void {
    this.popupError = '';
    this.cdr.detectChanges();
  }

  cargarDatos(forzarRed = false): void {
    this.api.listarProductosActivos(forzarRed).subscribe(data => {
      this.productos = data || [];
      this.sincronizarItemsConCatalogo();
      this.cdr.detectChanges();
    });
    this.api.listarCategorias().subscribe(data => {
      this.categorias = data || [];
      this.cdr.detectChanges();
    });
    this.api.listarClientesFiado(forzarRed).subscribe(data => {
      this.clientes = data || [];
      this.cdr.detectChanges();
    });
  }

  cargarBusquedasRecientes(): void {
    try {
      const guardado = localStorage.getItem(this.STORAGE_KEY_BUSQUEDAS);
      this.busquedasRecientes = guardado ? JSON.parse(guardado) : [];
    } catch {
      this.busquedasRecientes = [];
    }
  }

  guardarBusquedaReciente(termino?: string): void {
    const limpio = (termino ?? this.busqueda).trim();
    if (limpio.length < 2) {
      this.mostrarRecientes = false;
      return;
    }

    const normalizadoNuevo = this.normalizarTexto(limpio);
    this.busquedasRecientes = [
      limpio,
      ...this.busquedasRecientes.filter(b => this.normalizarTexto(b) !== normalizadoNuevo)
    ].slice(0, 6);

    try {
      localStorage.setItem(this.STORAGE_KEY_BUSQUEDAS, JSON.stringify(this.busquedasRecientes));
    } catch {}

    this.mostrarRecientes = false;
    this.cdr.detectChanges();
  }

  aplicarBusquedaReciente(termino: string): void {
    this.busqueda = termino;
    this.guardarBusquedaReciente(termino);
    this.cdr.detectChanges();
  }

  eliminarBusquedaReciente(termino: string, event: Event): void {
    event.stopPropagation();
    this.busquedasRecientes = this.busquedasRecientes.filter(b => b !== termino);
    try {
      localStorage.setItem(this.STORAGE_KEY_BUSQUEDAS, JSON.stringify(this.busquedasRecientes));
    } catch {}
    this.cdr.detectChanges();
  }

  limpiarHistorialBusquedas(event: Event): void {
    event.stopPropagation();
    this.busquedasRecientes = [];
    localStorage.removeItem(this.STORAGE_KEY_BUSQUEDAS);
    this.mostrarRecientes = false;
    this.cdr.detectChanges();
  }

  ocultarRecientesConRetraso(): void {
    setTimeout(() => {
      this.mostrarRecientes = false;
      this.cdr.detectChanges();
    }, 180);
  }

  normalizarTexto(texto: string): string {
    return (texto || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/['’‘´`]/g, '')
      .trim();
  }

  // Para el template: nombre completo a mostrar (plantilla + propio + volumen).
  nombreCompleto(p: any): string {
    return nombreCompletoProducto(p);
  }

  slugify(texto: string): string {
    return this.normalizarTexto(texto)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
  }

  obtenerSubcarpetaProducto(prod: any): string | null {
    const texto = this.normalizarTexto(
      `${prod?.categoria?.categoriaPadre?.nombre || ''} ${prod?.categoria?.nombre || ''} ${nombreCompletoProducto(prod)}`
    );

    if (texto.includes('agua')) return 'aguas';
    if (
      texto.includes('gaseosa') ||
      texto.includes('inca kola') ||
      texto.includes('coca cola') ||
      texto.includes('concordia') ||
      texto.includes('cool fresh') ||
      texto.includes('kr') ||
      texto.includes('oro') ||
      texto.includes('guaranita') ||
      texto.includes('guarana') ||
      texto.includes('fanta') ||
      texto.includes('pepsi')
    ) {
      return 'gaseosas';
    }

    return null;
  }

  obtenerCandidatasImagenProducto(prod: any): string[] {
    const rutas: string[] = [];

    if (prod?.imagenUrl) {
      rutas.push(prod.imagenUrl);
    }

    const slug = this.slugify(nombreCompletoProducto(prod));
    if (!slug) return rutas;

    const carpeta = this.obtenerSubcarpetaProducto(prod);
    if (carpeta) {
      rutas.push(`/productos/${carpeta}/${slug}.webp`);
    }

    rutas.push(`/productos/${slug}.webp`);

    return Array.from(new Set(rutas));
  }

  get categoriasPrincipales() {
    return this.categorias.filter(c => !c.categoriaPadre);
  }

  get subcategoriasActivas() {
    if (this.categoriaSeleccionadaId === null) {
      return [];
    }
    return this.categorias.filter(c => Number(c.categoriaPadre?.id) === Number(this.categoriaSeleccionadaId));
  }

  seleccionarCategoria(id: number | null): void {
    this.categoriaSeleccionadaId = id;
    this.subcategoriaSeleccionadaId = null;
    this.marcaSeleccionada = null;
    this.cdr.detectChanges();
  }

  seleccionarSubcategoria(id: number | null): void {
    this.subcategoriaSeleccionadaId = id;
    this.marcaSeleccionada = null;
    this.cdr.detectChanges();
  }

  seleccionarMarca(filtro: string | null): void {
    this.marcaSeleccionada = this.marcaSeleccionada === filtro ? null : filtro;
    this.cdr.detectChanges();
  }

  limpiarFiltros(): void {
    this.busqueda = '';
    this.categoriaSeleccionadaId = null;
    this.subcategoriaSeleccionadaId = null;
    this.marcaSeleccionada = null;
    this.mostrarRecientes = false;
    this.cdr.detectChanges();
  }

  private resolverNombrePadreDeProducto(prod: any): string {
    if (prod?.categoria?.categoriaPadre?.nombre) {
      return prod.categoria.categoriaPadre.nombre;
    }
    const padreId = prod?.categoria?.categoriaPadre?.id ?? prod?.categoria?.categoriaPadreId ?? null;
    if (padreId != null) {
      const padre = this.categorias.find(c => Number(c.id) === Number(padreId));
      if (padre?.nombre) return padre.nombre;
    }
    return '';
  }

  // Dibujar los ~2400 productos a la vez congelaba el celular: se muestran por páginas.
  private readonly porPagina = 24;
  pagina = 1;
  private cacheFiltro: { clave: unknown[]; lista: any[] } | null = null;

  get productosFiltrados(): any[] {
    const clave = [this.productos, this.categorias, this.busqueda, this.categoriaSeleccionadaId,
      this.subcategoriaSeleccionadaId, this.marcaSeleccionada];
    if (!this.cacheFiltro || clave.some((v, i) => v !== this.cacheFiltro!.clave[i])) {
      // Si cambia la búsqueda o un filtro, se vuelve a la primera tanda.
      if (this.cacheFiltro && clave.some((v, i) => i > 1 && v !== this.cacheFiltro!.clave[i])) {
        this.pagina = 1;
      }
      this.cacheFiltro = { clave, lista: this.filtrarProductos() };
    }
    return this.cacheFiltro.lista;
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.productosFiltrados.length / this.porPagina));
  }

  get productosVisibles(): any[] {
    const lista = this.productosFiltrados;
    // Si el catálogo se achica (p. ej. tras una actualización), no quedar en una página vacía.
    if (this.pagina > this.totalPaginas) this.pagina = this.totalPaginas;
    const inicio = (this.pagina - 1) * this.porPagina;
    return lista.slice(inicio, inicio + this.porPagina);
  }

  irAPagina(pagina: number, ancla: HTMLElement): void {
    this.pagina = Math.min(Math.max(1, pagina), this.totalPaginas);
    this.cdr.detectChanges();
    ancla.scrollIntoView({ block: 'start' });
  }

  private filtrarProductos(): any[] {
    const textoNormalizado = this.normalizarTexto(this.busqueda);
    const palabrasBusqueda = textoNormalizado ? textoNormalizado.split(/\s+/) : [];

    return this.productos.filter(p => {
      const nombrePadre = this.resolverNombrePadreDeProducto(p);
      const indiceBusqueda = this.normalizarTexto(
        `${textoBusquedaProducto(p)} ${p.categoria?.nombre || ''} ${nombrePadre} ${p.codigoBarras || ''}`
      );

      if (palabrasBusqueda.length > 0) {
        const coincideTodas = palabrasBusqueda.every(palabra => indiceBusqueda.includes(palabra));
        if (!coincideTodas) return false;
      }

      if (this.marcaSeleccionada) {
        const filtroMarca = this.normalizarTexto(this.marcaSeleccionada);
        if (!indiceBusqueda.includes(filtroMarca)) return false;
      }

      if (this.subcategoriaSeleccionadaId !== null) {
        return Number(p.categoria?.id) === Number(this.subcategoriaSeleccionadaId);
      }

      if (this.categoriaSeleccionadaId !== null) {
        const catId = Number(p.categoria?.id);
        const padreId = Number(p.categoria?.categoriaPadre?.id ?? p.categoria?.categoriaPadreId ?? 0);
        return catId === Number(this.categoriaSeleccionadaId) || padreId === Number(this.categoriaSeleccionadaId);
      }

      return true;
    });
  }

  obtenerRutaImagenReal(prod: any): string | null {
    const candidatos = this.obtenerCandidatasImagenProducto(prod);

    for (const ruta of candidatos) {
      if (!this.imagenesFallidas.has(ruta)) {
        return ruta;
      }
    }

    return null;
  }

  onErrorImagen(ruta: string | null): void {
    if (ruta) {
      this.imagenesFallidas.add(ruta);
      this.cdr.detectChanges();
    }
  }

  obtenerFormato(prod: any): string {
    if (prod?.cantidadGramaje) {
      return `${prod.cantidadGramaje}${formatearUnidadGramaje(prod.unidadGramaje)}`.toUpperCase();
    }
    return prod.unidadMedida || 'UN';
  }

  cantidadEnCarrito(productoId: number): number {
    const item = this.carrito.find(i => i.producto.id === productoId && !i.esPaquete);
    return item ? item.cantidad : 0;
  }

  // Suma TODO lo comprometido de un producto en el carrito (línea de unidades + línea de paquete),
  // para validar contra el stock real sin pasarnos.
  cantidadTotalEnCarrito(productoId: number): number {
    return this.carrito
      .filter(i => i.producto.id === productoId)
      .reduce((sum, i) => sum + Number(i.cantidad ?? 0), 0);
  }

  // Cuántos paquetes completos hay en el carrito para este producto (para mostrarlo en la tarjeta).
  cantidadPaquetesEnCarrito(productoId: number): number {
    const item = this.carrito.find(i => i.producto.id === productoId && i.esPaquete);
    if (!item) return 0;
    const unidPaq = Number(item.producto?.unidadesPaquete ?? 1);
    return unidPaq > 0 ? Math.round(item.cantidad / unidPaq) : 0;
  }

  agregarAlCarrito(producto: any): void {
    const stockDisp = Number(producto.stockActual ?? 0);
    if (stockDisp <= 0) {
      this.mostrarPopupError('Este producto no tiene stock disponible.');
      return;
    }

    if (this.busqueda.trim().length >= 2) {
      this.guardarBusquedaReciente(this.busqueda);
    }

    const comprometido = this.cantidadTotalEnCarrito(producto.id);
    if (comprometido >= stockDisp) {
      const disponible = Math.max(stockDisp - comprometido, 0);
      this.mostrarPopupError(`Solo quedan ${disponible} unidad(es) de ${nombreCompletoProducto(producto)}.`);
      return;
    }

    const existente = this.carrito.find(item => item.producto.id === producto.id && !item.esPaquete);
    if (existente) {
      existente.cantidad += 1;
    } else {
      this.carrito.push({
        producto: producto,
        cantidad: 1,
        precioUnitario: producto.precioVentaActual,
        esPaquete: false
      });
    }
    this.sincronizarCarrito();
    this.cdr.detectChanges();
  }

  // Vender el paquete completo como una línea aparte del carrito (no se mezcla con las
  // unidades sueltas del mismo producto). Requiere que el producto tenga precioVentaPaquete
  // configurado en Inventario y unidadesPaquete > 1.
  agregarPaqueteAlCarrito(producto: any): void {
    const unidPaq = Number(producto.unidadesPaquete ?? 1);
    const precioPaq = Number(producto.precioVentaPaquete ?? 0);
    if (unidPaq <= 1 || precioPaq <= 0) return;

    const stockDisp = Number(producto.stockActual ?? 0);
    const comprometido = this.cantidadTotalEnCarrito(producto.id);
    if (comprometido + unidPaq > stockDisp) {
      const disponible = Math.max(stockDisp - comprometido, 0);
      this.mostrarPopupError(`Solo quedan ${disponible} unidad(es) disponibles de ${nombreCompletoProducto(producto)} (el paquete necesita ${unidPaq}).`);
      return;
    }

    const existente = this.carrito.find(item => item.producto.id === producto.id && item.esPaquete);
    if (existente) {
      existente.cantidad += unidPaq;
    } else {
      this.carrito.push({
        producto: producto,
        cantidad: unidPaq,
        precioUnitario: precioPaq / unidPaq,
        esPaquete: true
      });
    }
    this.sincronizarCarrito();
    this.cdr.detectChanges();
  }

  abrirEscanerVenta(): void {
    this.escanerVentaAbierto = true;
    this.cdr.detectChanges();
  }

  alEscanearVenta(codigo: string): void {
    this.escanerVentaAbierto = false;
    const limpio = codigo.trim();
    if (!limpio) {
      this.cdr.detectChanges();
      return;
    }

    const producto = this.productos.find(p => !!p.codigoBarras && p.codigoBarras.trim() === limpio);
    if (!producto) {
      this.mostrarPopupError('No encontramos ningún producto con ese código de barras.');
      return;
    }

    this.agregarAlCarrito(producto);
  }

  restarProductoCatalogo(producto: any): void {
    const existente = this.carrito.find(item => item.producto.id === producto.id && !item.esPaquete);
    if (!existente) return;
    this.cambiarCantidad(existente, -1);
  }

  cambiarCantidad(item: any, delta: number): void {
    const stockDisp = Number(item.producto.stockActual ?? 0);
    const otrosComprometidos = this.cantidadTotalEnCarrito(item.producto.id) - item.cantidad;
    const disponibleParaEsta = stockDisp - otrosComprometidos;
    if (delta > 0 && item.cantidad + delta > disponibleParaEsta) {
      this.mostrarPopupError(`Solo quedan ${Math.max(disponibleParaEsta, 0)} unidad(es) disponibles.`);
      return;
    }
    item.cantidad = Math.round((item.cantidad + delta) * 1000) / 1000;
    if (item.cantidad <= 0) {
      this.eliminarDelCarrito(item);
      return;
    }
    this.sincronizarCarrito();
    this.cdr.detectChanges();
  }

  fijarCantidad(item: any, valor: number): void {
    const stockDisp = Number(item.producto.stockActual ?? 0);
    const otrosComprometidos = this.cantidadTotalEnCarrito(item.producto.id) - item.cantidad;
    const disponibleParaEsta = Math.max(stockDisp - otrosComprometidos, 0);
    const num = Number(valor ?? 0);
    if (num <= 0) {
      this.eliminarDelCarrito(item);
      return;
    }
    if (num > disponibleParaEsta) {
      item.cantidad = disponibleParaEsta;
      this.mostrarPopupError(`Solo quedan ${disponibleParaEsta} unidad(es) disponibles.`);
    } else {
      item.cantidad = Math.round(num * 1000) / 1000;
    }
    this.sincronizarCarrito();
    this.cdr.detectChanges();
  }

  eliminarDelCarrito(item: any): void {
    this.carrito = this.carrito.filter(i => i !== item);
    if (this.carrito.length === 0) {
      this.cerrarCarrito();
    }
    this.sincronizarCarrito();
    this.cdr.detectChanges();
  }

  get totalItemsCarrito(): number {
    return this.carrito.reduce((sum, item) => sum + item.cantidad, 0);
  }

  get totalVenta(): number {
    return this.carrito.reduce((sum, item) => sum + item.cantidad * item.precioUnitario, 0);
  }

  get faltante(): number {
    const falta = Math.round((this.totalVenta - Number(this.montoRecibido ?? 0)) * 100) / 100;
    return falta > 0 ? falta : 0;
  }

  listaClientesAbierta = false;

  alternarListaClientes(lista: HTMLElement): void {
    this.listaClientesAbierta = !this.listaClientesAbierta;
    this.cdr.detectChanges();
    // La lista flota sobre el carrito: se asegura que quede a la vista.
    if (this.listaClientesAbierta) lista.scrollIntoView({ block: 'nearest' });
  }

  elegirCliente(id: number): void {
    this.clienteSeleccionadoId = id;
    this.listaClientesAbierta = false;
    this.cdr.detectChanges();
  }

  get clienteFiadoElegido(): ClienteFiado | undefined {
    return this.clientes.find(c => c.id === this.clienteSeleccionadoId);
  }

  // Vaciar pide dos toques, para no perder el carrito por accidente.
  confirmarVaciado = false;

  vaciarCarrito(): void {
    if (!this.confirmarVaciado) {
      this.confirmarVaciado = true;
      this.cdr.detectChanges();
      return;
    }
    this.confirmarVaciado = false;
    this.carrito = [];
    this.montoRecibido = null;
    this.cerrarCarrito();
    this.sincronizarCarrito();
  }

  get vuelto(): number {
    if (!this.montoRecibido || this.montoRecibido <= this.totalVenta) return 0;
    return this.montoRecibido - this.totalVenta;
  }

  confirmarVenta(): void {
    if (this.carrito.length === 0) return;

    const esFiado = this.tipoPago === 'FIADO';
    if (esFiado && !this.clienteSeleccionadoId) {
      this.mostrarPopupError('Selecciona un vecino para registrar el fiado.');
      return;
    }

    if (!esFiado && this.metodoPago === 'EFECTIVO') {
      const recibido = Math.round(Number(this.montoRecibido ?? 0) * 100) / 100;
      const total = Math.round(this.totalVenta * 100) / 100;

      if (recibido <= 0) {
        this.mostrarPopupError('Ingresa el monto en efectivo recibido del cliente.');
        return;
      }

      if (recibido < total) {
        this.mostrarPopupError(
          `El monto recibido (S/ ${recibido.toFixed(2)}) es menor al total de la venta (S/ ${total.toFixed(2)}).`
        );
        return;
      }
    }

    this.guardando = true;
    const listaItems = this.carrito.map(item => ({
      productoId: item.producto.id,
      cantidad: item.cantidad,
      precioUnitario: item.precioUnitario
    }));

    const payload = {
      metodoPago: esFiado ? 'FIADO' : this.metodoPago,
      clienteFiadoId: esFiado ? Number(this.clienteSeleccionadoId) : null,
      items: listaItems
    };

    this.api.registrarVenta(payload).pipe(timeout(15000)).subscribe({
      next: () => {
        this.carrito = [];
        this.cerrarCarrito();
        this.montoRecibido = null;
        this.tipoPago = 'CONTADO';
        this.metodoPago = 'EFECTIVO';
        this.clienteSeleccionadoId = null;
        this.mostrarFormNuevoClienteFiado = false;
        this.guardando = false;
        this.carritoState.limpiarCarrito();
        this.cargarDatos();
        this.mostrarPopupExito(esFiado ? 'Fiado registrado' : 'Venta exitosa');
      },
      error: (err) => {
        this.guardando = false;
        let msg: string;
        if (err?.name === 'TimeoutError') {
          msg = 'La conexión está muy lenta y no respondió a tiempo. No se puede confirmar si la venta se guardó: revisa en Trazabilidad antes de volver a intentarla, para no registrarla dos veces.';
        } else if (err?.status === 0) {
          msg = 'No hay conexión a internet. La venta NO se guardó: intenta de nuevo cuando vuelva la señal.';
        } else {
          msg = typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || 'No se pudo registrar la venta.';
        }
        this.mostrarPopupError(msg);
      }
    });
  }
}