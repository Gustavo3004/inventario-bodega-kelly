import { Component, OnInit, OnDestroy, ViewChild, ElementRef, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, merge, debounceTime } from 'rxjs';
import { BodegaApiService } from '../../services/bodega-api.service';
import { AuthService } from '../../services/auth.service';
import { TiempoRealService } from '../../services/tiempo-real.service';
import { EscanerBarras } from '../../components/escaner-barras/escaner-barras';

@Component({
  selector: 'app-inventario',
  standalone: true,
  imports: [CommonModule, FormsModule, EscanerBarras],
  templateUrl: './inventario.html',
  styleUrl: './inventario.css'
})
export class Inventario implements OnInit, OnDestroy {
  private api = inject(BodegaApiService);
  private authService = inject(AuthService);
  private tiempoReal = inject(TiempoRealService);
  public cdr = inject(ChangeDetectorRef);
  private sseSub?: Subscription;

  @ViewChild('inputNombreNuevo') inputNombreNuevo?: ElementRef<HTMLInputElement>;

  get esAdmin(): boolean {
    return this.authService.esAdmin();
  }

  productos: any[] = [];
  categorias: any[] = [];

  filtroTexto: string = '';
  categoriaFiltroId: number | null = null;
  categoriaAbierta = false;

  get nombreCategoriaFiltro(): string {
    const elegida = this.categorias.find(cat => Number(cat.id) === Number(this.categoriaFiltroId));
    return elegida?.nombre ?? 'Todas las categorías';
  }

  elegirCategoria(id: number | null | undefined): void {
    this.categoriaFiltroId = id ?? null;
    this.filtroTexto = '';
    this.categoriaAbierta = false;
  }

  // Al escribir se busca en todo el catálogo, no solo en la categoría elegida.
  alBuscar(): void {
    if (this.filtroTexto.trim()) {
      this.categoriaFiltroId = null;
    }
    this.categoriaAbierta = false;
    this.cdr.detectChanges();
  }

  modalNuevoAbierto: boolean = false;
  guardandoNuevo: boolean = false;
  escanerNuevoAbierto: boolean = false;
  buscandoDatosExternos: boolean = false;
  avisoDatoExterno: string = '';
  completarCodigosAbierto: boolean = false;
  pendientesCodigoBarras: any[] = [];
  indicePendiente: number = 0;
  escanerCompletarAbierto: boolean = false;
  avisoCompletarCodigo: string = '';
  guardandoCompletarCodigo: boolean = false;
  catalogoCompletoProductos: any[] = [];
  mostrarPaqueteNuevo: boolean = false;
  precioVentaNuevoTexto: string = '';
  formNuevo: {
    nombre: string;
    categoriaPadreId: number | null;
    categoriaId: number | null;
    unidadMedida: string;
    unidadesPaquete: number;
    costoPaquete: number | null;
    costoCompraActual: number;
    precioVentaActual: number;
    stockActual: number | null;
    stockMinimo: number;
    codigoBarras: string;
  } = this.estadoInicialNuevo();

  productoEditando: any = null;
  mostrarPaqueteEdit: boolean = false;
  precioVentaEditTexto: string = '';
  formEdicion: {
    nombre: string;
    unidadesPaquete: number;
    costoPaquete: number;
    costoCompraActual: number;
    precioVentaActual: number;
    stockActual: number | null;
    codigoBarras: string;
  } = {
    nombre: '',
    unidadesPaquete: 1,
    costoPaquete: 0,
    costoCompraActual: 0,
    precioVentaActual: 0,
    stockActual: 0,
    codigoBarras: ''
  };
  guardandoEdicion: boolean = false;
  escanerEditarAbierto: boolean = false;
  avisoCodigoEdit: string = '';

  productoAEliminar: any = null;
  eliminando: boolean = false;

  mensajeExito: string = '';
  mensajeError: string = '';
  private timerToast: any;

  ngOnInit(): void {
    this.cargarDatos();

    this.sseSub = merge(
      this.tiempoReal.escuchar('productos'),
      this.tiempoReal.escuchar('ventas'),
      this.tiempoReal.escuchar('compras'),
      this.tiempoReal.escuchar('categorias')
    )
      .pipe(debounceTime(250))
      .subscribe(() => {
        if (
          !this.modalNuevoAbierto &&
          !this.productoEditando &&
          !this.productoAEliminar &&
          !this.guardandoNuevo &&
          !this.guardandoEdicion &&
          !this.eliminando
        ) {
          this.cargarDatos(true);
        }
      });
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
    if (this.timerToast) {
      clearTimeout(this.timerToast);
    }
  }

  private parsearMonto(valor: any): number {
    if (typeof valor === 'number') {
      return isNaN(valor) || valor < 0 ? 0 : Math.round(valor * 100) / 100;
    }
    const limpio = String(valor ?? '')
      .trim()
      .replace(',', '.')
      .replace(/[^0-9.]/g, '');
    const num = parseFloat(limpio);
    return isNaN(num) || num < 0 ? 0 : Math.round(num * 100) / 100;
  }

  formatearDosDecimales(valor: any): string {
    return this.parsearMonto(valor).toFixed(2);
  }

  private estadoInicialNuevo(
    categoriaPadreIdPersistente: number | null = null,
    categoriaIdPersistente: number | null = null,
    unidadPersistente: string = 'UNIDAD'
  ) {
    return {
      nombre: '',
      categoriaPadreId: categoriaPadreIdPersistente,
      categoriaId: categoriaIdPersistente,
      unidadMedida: unidadPersistente,
      unidadesPaquete: 1,
      costoPaquete: null,
      costoCompraActual: 0,
      precioVentaActual: 0,
      stockActual: null,
      stockMinimo: 5,
      codigoBarras: ''
    };
  }

  cargarDatos(forzarRed = false): void {
    this.api.listarProductosActivos(forzarRed).subscribe({
      next: (data) => {
        this.productos = Array.isArray(data) ? data : [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.mostrarError('No se pudieron cargar los productos.');
      }
    });

    this.api.listarCategorias().subscribe({
      next: (data) => {
        this.categorias = Array.isArray(data) ? data : [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.cdr.detectChanges();
      }
    });

    this.api.listarTodosLosProductos().subscribe({
      next: (data) => {
        this.catalogoCompletoProductos = Array.isArray(data) ? data : [];
        this.cdr.detectChanges();
      },
      error: () => {
        this.cdr.detectChanges();
      }
    });
  }

  private obtenerPadreId(cat: any): number | null {
    if (!cat) return null;
    if (cat.categoriaPadre && cat.categoriaPadre.id != null) {
      return Number(cat.categoriaPadre.id);
    }
    if (cat.categoriaPadreId != null) {
      return Number(cat.categoriaPadreId);
    }
    if (cat.categoria_padre_id != null) {
      return Number(cat.categoria_padre_id);
    }
    return null;
  }

  get categoriasPadre(): any[] {
    return this.categorias.filter(c => this.obtenerPadreId(c) === null);
  }

  obtenerSubcategoriasDe(padreId: number | null): any[] {
    if (padreId === null) return [];
    return this.categorias.filter(c => this.obtenerPadreId(c) === Number(padreId));
  }

  get subcategoriasModal(): any[] {
    return this.obtenerSubcategoriasDe(this.formNuevo.categoriaPadreId);
  }

  onCambioCategoriaPadre(): void {
    this.formNuevo.categoriaId = null;
    this.cdr.detectChanges();
  }

  // Por páginas: dibujar miles de filas a la vez congela el celular.
  private readonly porPagina = 25;
  pagina = 1;
  private filtroAnterior = '';
  private cacheFiltro: { productos: any[]; filtro: string; lista: any[] } | null = null;

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.productosFiltrados.length / this.porPagina));
  }

  get productosVisibles(): any[] {
    const lista = this.productosFiltrados;
    if (this.pagina > this.totalPaginas) this.pagina = this.totalPaginas;
    const inicio = (this.pagina - 1) * this.porPagina;
    return lista.slice(inicio, inicio + this.porPagina);
  }

  irAPagina(pagina: number, ancla: HTMLElement): void {
    this.pagina = Math.min(Math.max(1, pagina), this.totalPaginas);
    this.cdr.detectChanges();
    ancla.scrollIntoView({ block: 'start' });
  }

  get productosFiltrados(): any[] {
    const filtro = `${this.filtroTexto}|${this.categoriaFiltroId}`;
    if (filtro !== this.filtroAnterior) {
      this.filtroAnterior = filtro;
      this.pagina = 1;
    }
    const c = this.cacheFiltro;
    if (!c || c.productos !== this.productos || c.filtro !== filtro) {
      this.cacheFiltro = { productos: this.productos, filtro, lista: this.filtrar() };
    }
    return this.cacheFiltro!.lista;
  }

  private normalizarTexto(texto: string): string {
    return (texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  private filtrar(): any[] {
    const texto = this.normalizarTexto(this.filtroTexto || '');
    return this.productos.filter(p => {
      const coincideTexto =
        !texto ||
        this.normalizarTexto(p.nombre || '').includes(texto) ||
        (p.codigoBarras || '').toLowerCase().includes(texto);

      const coincideCat =
        this.categoriaFiltroId === null ||
        Number(p.categoria?.id) === Number(this.categoriaFiltroId);

      return coincideTexto && coincideCat;
    });
  }

  obtenerClaseStock(stock: any, stockMinimo: any = 5): string {
    const cantidad = Number(stock ?? 0);
    const minimo = Number(stockMinimo ?? 5);
    if (cantidad <= 0) return 'stock-cero';
    if (cantidad <= minimo) return 'stock-bajo';
    return 'stock-alto';
  }

  recalcularCostoDesdePaqueteNuevo(): void {
    const unid = Number(this.formNuevo.unidadesPaquete ?? 0);
    const costoPaq = this.parsearMonto(this.formNuevo.costoPaquete);
    if (unid > 0 && costoPaq > 0) {
      this.formNuevo.costoCompraActual = Math.round((costoPaq / unid) * 100) / 100;
    } else {
      this.formNuevo.costoCompraActual = 0;
    }
    this.cdr.detectChanges();
  }

  onBlurPrecioVentaNuevo(): void {
    const num = this.parsearMonto(this.precioVentaNuevoTexto);
    this.formNuevo.precioVentaActual = num;
    this.precioVentaNuevoTexto = num > 0 ? num.toFixed(2) : '';
    this.cdr.detectChanges();
  }

  get gananciaUnitariaNuevo(): number {
    const costo = this.parsearMonto(this.formNuevo.costoCompraActual);
    const venta = this.parsearMonto(this.precioVentaNuevoTexto);
    return Math.round((venta - costo) * 100) / 100;
  }

  recalcularCostoDesdePaqueteEdit(): void {
    const unid = Number(this.formEdicion.unidadesPaquete ?? 0);
    const costoPaq = this.parsearMonto(this.formEdicion.costoPaquete);
    if (unid > 0 && costoPaq > 0) {
      this.formEdicion.costoCompraActual = Math.round((costoPaq / unid) * 100) / 100;
    } else {
      this.formEdicion.costoCompraActual = 0;
    }
    this.cdr.detectChanges();
  }

  onBlurPrecioVentaEdit(): void {
    const num = this.parsearMonto(this.precioVentaEditTexto);
    this.formEdicion.precioVentaActual = num;
    this.precioVentaEditTexto = num > 0 ? num.toFixed(2) : '';
    this.cdr.detectChanges();
  }

  get gananciaUnitariaEdit(): number {
    const costo = this.parsearMonto(this.formEdicion.costoCompraActual);
    const venta = this.parsearMonto(this.precioVentaEditTexto);
    return Math.round((venta - costo) * 100) / 100;
  }

  sumarPaqueteAlStockEdit(): void {
    const unid = Number(this.formEdicion.unidadesPaquete ?? 0);
    if (unid > 0) {
      this.formEdicion.stockActual = Number(this.formEdicion.stockActual ?? 0) + unid;
      this.cdr.detectChanges();
    }
  }

  abrirModalNuevo(): void {
    if (!this.esAdmin) return;

    let padreInicial: number | null = null;
    let subInicial: number | null = null;

    if (this.categoriaFiltroId !== null) {
      const subEncontrada = this.categorias.find(c => Number(c.id) === Number(this.categoriaFiltroId));
      if (subEncontrada) {
        const padreId = this.obtenerPadreId(subEncontrada);
        if (padreId !== null) {
          padreInicial = padreId;
          subInicial = Number(subEncontrada.id);
        } else {
          padreInicial = Number(subEncontrada.id);
        }
      }
    }

    this.formNuevo = this.estadoInicialNuevo(padreInicial, subInicial);
    this.precioVentaNuevoTexto = '';
    this.mostrarPaqueteNuevo = true;
    this.modalNuevoAbierto = true;
    this.cdr.detectChanges();
    setTimeout(() => this.inputNombreNuevo?.nativeElement?.focus(), 50);
  }

  cerrarModalNuevo(): void {
    this.modalNuevoAbierto = false;
    this.guardandoNuevo = false;
    this.mostrarPaqueteNuevo = false;
    this.cargarDatos();
    this.cdr.detectChanges();
  }

  abrirEscanerNuevo(): void {
    this.avisoDatoExterno = '';
    this.escanerNuevoAbierto = true;
    this.cdr.detectChanges();
  }

  alEscanearNuevo(codigo: string): void {
    this.escanerNuevoAbierto = false;
    this.formNuevo.codigoBarras = codigo;
    this.avisoDatoExterno = '';

    const baseNuevo = this.catalogoCompletoProductos.length ? this.catalogoCompletoProductos : this.productos;
    const yaExiste = baseNuevo.find(p => !!p.codigoBarras && p.codigoBarras.trim() === codigo.trim());
    if (yaExiste) {
      this.avisoDatoExterno = `Ojo: este código ya pertenece a "${yaExiste.nombre}".`;
      this.cdr.detectChanges();
      return;
    }

    this.buscandoDatosExternos = true;
    this.cdr.detectChanges();

    this.api.buscarProductoExternoPorCodigo(codigo).subscribe({
      next: (resultado) => {
        this.buscandoDatosExternos = false;
        if (resultado?.nombre && !this.formNuevo.nombre.trim()) {
          this.formNuevo.nombre = resultado.nombre;
          this.avisoDatoExterno = 'Nombre encontrado automáticamente, revísalo y completa el resto.';
        } else if (!resultado?.nombre) {
          this.avisoDatoExterno = 'No encontramos datos de ese código, completa el nombre tú mismo.';
        }
        this.cdr.detectChanges();
        setTimeout(() => this.inputNombreNuevo?.nativeElement?.focus(), 50);
      },
      error: () => {
        this.buscandoDatosExternos = false;
        this.avisoDatoExterno = 'No encontramos datos de ese código, completa el nombre tú mismo.';
        this.cdr.detectChanges();
      }
    });
  }

  get productosSinCodigo(): any[] {
    const base = this.catalogoCompletoProductos.length ? this.catalogoCompletoProductos : this.productos;
    return base.filter(p => !p.codigoBarras || !String(p.codigoBarras).trim());
  }

  get productoActualPendiente(): any {
    return this.pendientesCodigoBarras[this.indicePendiente] ?? null;
  }

  abrirCompletarCodigos(): void {
    this.pendientesCodigoBarras = this.productosSinCodigo.slice();
    this.indicePendiente = 0;
    this.avisoCompletarCodigo = '';
    this.completarCodigosAbierto = this.pendientesCodigoBarras.length > 0;
    this.cdr.detectChanges();
  }

  cerrarCompletarCodigos(): void {
    this.completarCodigosAbierto = false;
    this.escanerCompletarAbierto = false;
    this.cdr.detectChanges();
  }

  abrirEscanerCompletar(): void {
    this.avisoCompletarCodigo = '';
    this.escanerCompletarAbierto = true;
    this.cdr.detectChanges();
  }

  alEscanearCompletar(codigo: string): void {
    this.escanerCompletarAbierto = false;
    const limpio = codigo.trim();
    const producto = this.productoActualPendiente;
    if (!producto || !limpio) {
      this.cdr.detectChanges();
      return;
    }

    const base = this.catalogoCompletoProductos.length ? this.catalogoCompletoProductos : this.productos;
    const yaExiste = base.find(p => p.id !== producto.id && !!p.codigoBarras && String(p.codigoBarras).trim() === limpio);
    if (yaExiste) {
      this.avisoCompletarCodigo = `Ese código ya pertenece a "${yaExiste.nombre}". Prueba escanear de nuevo.`;
      this.cdr.detectChanges();
      return;
    }

    this.guardandoCompletarCodigo = true;
    this.avisoCompletarCodigo = '';
    this.cdr.detectChanges();

    this.api.actualizarPrecioStockProducto(producto.id, { ...producto, codigoBarras: limpio }).subscribe({
      next: () => {
        producto.codigoBarras = limpio;
        const enListaVisible = this.productos.find(p => p.id === producto.id);
        if (enListaVisible) enListaVisible.codigoBarras = limpio;
        const enCatalogoCompleto = this.catalogoCompletoProductos.find(p => p.id === producto.id);
        if (enCatalogoCompleto) enCatalogoCompleto.codigoBarras = limpio;
        this.guardandoCompletarCodigo = false;
        this.siguientePendiente();
      },
      error: (err) => {
        this.guardandoCompletarCodigo = false;
        this.avisoCompletarCodigo = typeof err?.error === 'string' ? err.error : err?.error?.message || 'No se pudo guardar el código, intenta de nuevo.';
        this.cdr.detectChanges();
      }
    });
  }

  saltarPendiente(): void {
    this.siguientePendiente();
  }

  private siguientePendiente(): void {
    this.avisoCompletarCodigo = '';
    this.indicePendiente++;
    if (this.indicePendiente >= this.pendientesCodigoBarras.length) {
      this.completarCodigosAbierto = false;
      this.mostrarExito('Listo, revisaste todos los productos pendientes.');
    }
    this.cdr.detectChanges();
  }

  crearNuevoProducto(seguirAgregando: boolean = false): void {
    if (!this.esAdmin) return;

    const nombreLimpio = (this.formNuevo.nombre || '').trim();
    const unidPaq = Number(this.formNuevo.unidadesPaquete ?? 0);
    const costoPaq = this.parsearMonto(this.formNuevo.costoPaquete);
    const costoNum = this.parsearMonto(this.formNuevo.costoCompraActual);
    const ventaNum = this.parsearMonto(this.precioVentaNuevoTexto);
    const stockRaw = this.formNuevo.stockActual;
    const stockNum = stockRaw === null || stockRaw === undefined || String(stockRaw).trim() === '' ? NaN : Number(stockRaw);
    const unidadActual = (this.formNuevo.unidadMedida || '').trim();
    const codigoLimpio = (this.formNuevo.codigoBarras || '').trim();

    if (nombreLimpio.length < 2) {
      this.mostrarError('Ingresa un nombre válido para el producto (mínimo 2 caracteres).');
      return;
    }
    if (!this.formNuevo.categoriaPadreId) {
      this.mostrarError('Selecciona una categoría principal.');
      return;
    }
    if (!this.formNuevo.categoriaId) {
      this.mostrarError('Selecciona una subcategoría para el producto.');
      return;
    }
    if (!unidadActual) {
      this.mostrarError('Selecciona la unidad de venta.');
      return;
    }
    if (!Number.isInteger(unidPaq) || unidPaq < 1) {
      this.mostrarError('Las unidades por paquete deben ser mínimo 1.');
      return;
    }
    if (costoPaq <= 0 || costoNum <= 0) {
      this.mostrarError('El costo del paquete y el costo unitario deben ser mayores a S/ 0.00.');
      return;
    }
    if (ventaNum <= 0) {
      this.mostrarError('El precio de venta es obligatorio y debe ser mayor a S/ 0.00.');
      return;
    }
    if (ventaNum < costoNum) {
      this.mostrarError(
        `El precio de venta (S/ ${ventaNum.toFixed(2)}) no puede ser menor al costo c/u (S/ ${costoNum.toFixed(2)}).`
      );
      return;
    }
    if (isNaN(stockNum) || !Number.isInteger(stockNum) || stockNum <= 0) {
      this.mostrarError('El stock inicial es obligatorio y debe ser mayor a 0.');
      return;
    }
    if (codigoLimpio) {
      const baseCrear = this.catalogoCompletoProductos.length ? this.catalogoCompletoProductos : this.productos;
      const yaExisteCrear = baseCrear.find(p => !!p.codigoBarras && p.codigoBarras.trim() === codigoLimpio);
      if (yaExisteCrear) {
        this.mostrarError(`Ese código ya pertenece a "${yaExisteCrear.nombre}".`);
        return;
      }
    }

    const padreActual = this.formNuevo.categoriaPadreId;
    const subActual = this.formNuevo.categoriaId;

    this.guardandoNuevo = true;
    const payload: any = {
      nombre: nombreLimpio,
      categoria: { id: Number(subActual) },
      unidadMedida: unidadActual,
      unidadesPaquete: unidPaq,
      costoPaquete: costoPaq,
      costoCompraActual: costoNum,
      precioVentaActual: ventaNum,
      stockActual: stockNum,
      stockMinimo: Number(this.formNuevo.stockMinimo ?? 5),
      activo: true
    };

    if (codigoLimpio) {
      payload.codigoBarras = codigoLimpio;
    }

    this.api.crearProducto(payload).subscribe({
      next: () => {
        this.guardandoNuevo = false;
        this.cargarDatos(true);
        this.mostrarExito(`"${nombreLimpio}" agregado`);

        if (seguirAgregando) {
          this.formNuevo = this.estadoInicialNuevo(padreActual, subActual, unidadActual);
          this.precioVentaNuevoTexto = '';
          this.mostrarPaqueteNuevo = true;
          this.cdr.detectChanges();
          setTimeout(() => this.inputNombreNuevo?.nativeElement?.focus(), 50);
        } else {
          this.modalNuevoAbierto = false;
          this.mostrarPaqueteNuevo = false;
          this.formNuevo = this.estadoInicialNuevo();
          this.precioVentaNuevoTexto = '';
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        this.guardandoNuevo = false;
        const msg =
          typeof err?.error === 'string'
            ? err.error
            : err?.error?.message || 'No se pudo crear el producto.';
        this.mostrarError(msg);
      }
    });
  }

  abrirModalEditar(producto: any): void {
    if (!this.esAdmin) return;

    this.productoEditando = producto;
    this.mostrarPaqueteEdit = false;
    const costoU = this.parsearMonto(producto.costoCompraActual);
    const precioV = this.parsearMonto(producto.precioVentaActual);

    this.formEdicion = {
      nombre: producto.nombre ?? '',
      unidadesPaquete: Number(producto.unidadesPaquete ?? 1),
      costoPaquete: this.parsearMonto(producto.costoPaquete),
      costoCompraActual: costoU,
      precioVentaActual: precioV,
      stockActual: Number(producto.stockActual ?? 0),
      codigoBarras: producto.codigoBarras ?? ''
    };
    this.precioVentaEditTexto = precioV > 0 ? precioV.toFixed(2) : '';
    this.avisoCodigoEdit = '';
    this.escanerEditarAbierto = false;
    this.cdr.detectChanges();
  }

  abrirEscanerEditar(): void {
    this.avisoCodigoEdit = '';
    this.escanerEditarAbierto = true;
    this.cdr.detectChanges();
  }

  alEscanearEditar(codigo: string): void {
    this.escanerEditarAbierto = false;
    const limpio = codigo.trim();
    if (!limpio || !this.productoEditando) {
      this.cdr.detectChanges();
      return;
    }

    const base = this.catalogoCompletoProductos.length ? this.catalogoCompletoProductos : this.productos;
    const yaExiste = base.find(p => p.id !== this.productoEditando.id && !!p.codigoBarras && String(p.codigoBarras).trim() === limpio);
    if (yaExiste) {
      this.avisoCodigoEdit = `Ese código ya pertenece a "${yaExiste.nombre}".`;
      this.cdr.detectChanges();
      return;
    }

    this.avisoCodigoEdit = '';
    this.formEdicion.codigoBarras = limpio;
    this.cdr.detectChanges();
  }

  cerrarModalEditar(): void {
    this.productoEditando = null;
    this.guardandoEdicion = false;
    this.mostrarPaqueteEdit = false;
    this.escanerEditarAbierto = false;
    this.avisoCodigoEdit = '';
    this.cargarDatos();
    this.cdr.detectChanges();
  }

  guardarEdicion(): void {
    if (!this.esAdmin || !this.productoEditando) return;

    const nombreLimpio = (this.formEdicion.nombre || '').trim();
    const unidPaq = Number(this.formEdicion.unidadesPaquete ?? 0);
    const costoPaq = this.parsearMonto(this.formEdicion.costoPaquete);
    const costoNum = this.parsearMonto(this.formEdicion.costoCompraActual);
    const precioNum = this.parsearMonto(this.precioVentaEditTexto);
    const stockRaw = this.formEdicion.stockActual;
    const stockNum = stockRaw === null || stockRaw === undefined || String(stockRaw).trim() === '' ? NaN : Number(stockRaw);

    if (nombreLimpio.length < 2) {
      this.mostrarError('Ingresa un nombre válido para el producto (mínimo 2 caracteres).');
      return;
    }
    if (!Number.isInteger(unidPaq) || unidPaq < 1) {
      this.mostrarError('Las unidades por paquete deben ser mínimo 1.');
      return;
    }
    if (costoNum <= 0) {
      this.mostrarError('El costo unitario debe ser mayor a S/ 0.00.');
      return;
    }
    if (precioNum <= 0) {
      this.mostrarError('El precio de venta es obligatorio y debe ser mayor a S/ 0.00.');
      return;
    }
    if (precioNum < costoNum) {
      this.mostrarError(
        `El precio de venta (S/ ${precioNum.toFixed(2)}) no puede ser menor al costo c/u (S/ ${costoNum.toFixed(2)}).`
      );
      return;
    }
    if (isNaN(stockNum) || !Number.isInteger(stockNum) || stockNum < 0) {
      this.mostrarError('Ingresa un stock válido (0 o mayor).');
      return;
    }

    const codigoEditLimpio = (this.formEdicion.codigoBarras || '').trim();
    if (codigoEditLimpio) {
      const base = this.catalogoCompletoProductos.length ? this.catalogoCompletoProductos : this.productos;
      const yaExiste = base.find(p => p.id !== this.productoEditando.id && !!p.codigoBarras && String(p.codigoBarras).trim() === codigoEditLimpio);
      if (yaExiste) {
        this.mostrarError(`Ese código ya pertenece a "${yaExiste.nombre}".`);
        return;
      }
    }

    this.guardandoEdicion = true;
    const payload = {
      ...this.productoEditando,
      nombre: nombreLimpio,
      unidadesPaquete: unidPaq,
      costoPaquete: costoPaq,
      costoCompraActual: costoNum,
      precioVentaActual: precioNum,
      stockActual: stockNum,
      categoria: this.productoEditando.categoria,
      codigoBarras: codigoEditLimpio || this.productoEditando.codigoBarras || null
    };

    this.api.actualizarPrecioStockProducto(this.productoEditando.id, payload).subscribe({
      next: () => {
        this.guardandoEdicion = false;
        this.productoEditando = null;
        this.mostrarPaqueteEdit = false;
        this.cargarDatos(true);
        this.mostrarExito('Producto actualizado');
      },
      error: (err) => {
        this.guardandoEdicion = false;
        const msg = typeof err?.error === 'string' ? err.error : err?.error?.message || 'No se pudo actualizar el producto.';
        this.mostrarError(msg);
      }
    });
  }

  pedirConfirmarEliminar(producto: any): void {
    if (!this.esAdmin) return;
    this.productoAEliminar = producto;
    this.cdr.detectChanges();
  }

  confirmarEliminarProducto(): void {
    if (!this.esAdmin || !this.productoAEliminar) return;
    const id = this.productoAEliminar.id;
    this.eliminando = true;
    this.cdr.detectChanges();

    this.api.eliminarProducto(id).subscribe({
      next: () => {
        this.eliminando = false;
        this.productoAEliminar = null;
        this.productoEditando = null;
        this.cargarDatos(true);
        this.mostrarExito('Producto eliminado');
      },
      error: (err: any) => {
        this.eliminando = false;
        const msg = typeof err?.error === 'string' ? err.error : err?.error?.message || 'No se pudo eliminar el producto.';
        this.mostrarError(msg);
      }
    });
  }

  private mostrarExito(texto: string): void {
    this.mensajeExito = texto;
    if (this.timerToast) clearTimeout(this.timerToast);
    this.cdr.detectChanges();
    this.timerToast = setTimeout(() => {
      this.mensajeExito = '';
      this.cdr.detectChanges();
    }, 2000);
  }

  private mostrarError(texto: string): void {
    this.mensajeError = texto;
    this.cdr.detectChanges();
  }

  trackByProductoId(_index: number, item: any): any {
    return item?.id ?? _index;
  }
}