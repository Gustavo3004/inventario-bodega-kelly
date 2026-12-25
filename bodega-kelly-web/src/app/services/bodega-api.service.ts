import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, tap, map, catchError } from 'rxjs';
import { environment } from '../environments/environment';

export interface ClienteFiado {
  id: number;
  nombre: string;
  telefono?: string | null;
  referencia?: string | null;
  saldoActual: number;
  limiteCredito?: number | null;
  activo?: boolean;
  fechaActualizacion?: string;
}

export interface DetalleItemFiado {
  productoNombre: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

export interface MovimientoFiado {
  id: number;
  tipoMovimiento?: string;
  tipo?: string;
  monto: number;
  nota?: string | null;
  observacion?: string | null;
  fechaMovimiento: string;
  items?: DetalleItemFiado[];
}

export interface NuevoClienteFiadoDTO {
  nombre: string;
  telefono?: string | null;
  referencia?: string | null;
  limiteCredito?: number | null;
}

export interface RegistroFiadoDTO {
  clienteId: number;
  monto: number;
  nota?: string;
}

export interface AbonoFiadoDTO {
  clienteId: number;
  monto: number;
  nota?: string;
}

interface CacheEntry<T> {
  data: T;
  timestamp: number;
}

@Injectable({
  providedIn: 'root'
})
export class BodegaApiService {
  private http = inject(HttpClient);
  private readonly baseUrl = this.resolverBaseUrl();
  private cacheClientes: CacheEntry<ClienteFiado[]> | null = null;
  private cacheProductos: CacheEntry<any[]> | null = null;

  private resolverBaseUrl(): string {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const puerto = '8080';
    const baseConfigurada = environment?.apiUrl?.trim();

    if (!baseConfigurada || baseConfigurada.includes('localhost') || baseConfigurada.includes('127.0.0.1')) {
      return `http://${hostname}:${puerto}/api`;
    }

    return baseConfigurada.endsWith('/api') ? baseConfigurada : `${baseConfigurada}/api`;
  }

  // Ya no expira por tiempo: se refresca solo cuando algo realmente cambia
  // (guardar/editar/eliminar invalida el cache, y SSE avisa a los demás clientes).
  // Así se evita el refresco cada 5 min que interrumpía mientras se agregaban productos.
  private esVigente(entry: CacheEntry<unknown> | null): boolean {
    return !!entry;
  }

  invalidarCacheFiados(): void {
    this.cacheClientes = null;
  }

  invalidarCacheProductos(): void {
    this.cacheProductos = null;
  }

  listarProductosActivos(forzarRed = false): Observable<any[]> {
    if (!forzarRed && this.esVigente(this.cacheProductos)) {
      return of(this.cacheProductos!.data);
    }
    return this.http.get<any[]>(`${this.baseUrl}/productos`).pipe(
      tap((res) => {
        this.cacheProductos = { data: res || [], timestamp: Date.now() };
      })
    );
  }

  listarTodosLosProductos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/productos/todos`);
  }

  listarCategorias(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/categorias`);
  }

  listarMarcas(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/marcas`);
  }

  crearMarca(payload: { nombre: string }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/marcas`, payload);
  }

  actualizarMarca(id: number, payload: { nombre: string }): Observable<any> {
    return this.http.put<any>(`${this.baseUrl}/marcas/${id}`, payload);
  }

  eliminarMarca(id: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/marcas/${id}`);
  }

  listarProductosBase(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/productos-base`);
  }

  crearProductoBase(payload: { nombreBase: string; marca?: { id: number } | null }): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/productos-base`, payload);
  }

  actualizarProductoBase(id: number, payload: { nombreBase: string; marca?: { id: number } | null }): Observable<any> {
    return this.http.put<any>(`${this.baseUrl}/productos-base/${id}`, payload);
  }

  eliminarProductoBase(id: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/productos-base/${id}`);
  }

  buscarProductoExternoPorCodigo(codigo: string): Observable<{ nombre: string } | null> {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(codigo)}.json`;
    return this.http.get<any>(url).pipe(
      map((res) => {
        const p = res?.product;
        if (!res || res.status !== 1 || !p) return null;
        const marca = (p.brands || '').split(',')[0]?.trim();
        const nombre = (p.product_name || p.product_name_es || '').trim();
        const cantidad = (p.quantity || '').trim();
        if (!nombre) return null;

        const normalizar = (t: string) => t
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, '');
        const nombreNorm = normalizar(nombre);

        const partes: string[] = [nombre];
        if (marca && !nombreNorm.includes(normalizar(marca))) {
          partes.unshift(marca);
        }
        if (cantidad && !nombreNorm.includes(normalizar(cantidad))) {
          partes.push(cantidad);
        }
        return { nombre: partes.join(' ') };
      }),
      catchError(() => of(null))
    );
  }

  crearProducto(payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/productos`, payload).pipe(
      tap(() => this.invalidarCacheProductos())
    );
  }

  actualizarPrecioStockProducto(id: number, payload: any): Observable<any> {
    return this.http.put<any>(`${this.baseUrl}/productos/${id}`, payload).pipe(
      tap(() => this.invalidarCacheProductos())
    );
  }

  eliminarProducto(id: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/productos/${id}`).pipe(
      tap(() => this.invalidarCacheProductos())
    );
  }

  listarStockBajo(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/productos/stock-bajo`);
  }

  registrarVenta(payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/ventas`, payload).pipe(
      tap(() => {
        // La venta baja el stock y, si es fiada, sube la deuda del cliente.
        this.invalidarCacheProductos();
        this.invalidarCacheFiados();
      })
    );
  }

  listarVentasHoy(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/ventas/hoy`);
  }

  obtenerResumenHoy(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/ventas/resumen-hoy`);
  }

  listarMovimientosHoy(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/fiados/hoy`);
  }

  listarComprasMayoristas(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/compras-mayoristas`);
  }

  obtenerSinPagarDesde(): Observable<Record<number, string>> {
    return this.http.get<Record<number, string>>(`${this.baseUrl}/fiados/sin-pagar-desde`);
  }

  listarClientesFiado(forzarRed = false): Observable<ClienteFiado[]> {
    if (!forzarRed && this.esVigente(this.cacheClientes)) {
      return of(this.cacheClientes!.data);
    }
    return this.http.get<ClienteFiado[]>(`${this.baseUrl}/fiados/clientes`).pipe(
      tap((res) => {
        this.cacheClientes = { data: res || [], timestamp: Date.now() };
      })
    );
  }

  crearClienteFiado(cliente: NuevoClienteFiadoDTO): Observable<ClienteFiado> {
    return this.http.post<ClienteFiado>(`${this.baseUrl}/fiados/clientes`, cliente).pipe(
      tap(() => this.invalidarCacheFiados())
    );
  }

  actualizarClienteFiado(id: number, cliente: NuevoClienteFiadoDTO): Observable<ClienteFiado> {
    return this.http.put<ClienteFiado>(`${this.baseUrl}/fiados/clientes/${id}`, cliente).pipe(
      tap(() => this.invalidarCacheFiados())
    );
  }

  eliminarClienteFiado(id: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/fiados/clientes/${id}`).pipe(
      tap(() => this.invalidarCacheFiados())
    );
  }

  obtenerMovimientosFiado(clienteId: number): Observable<MovimientoFiado[]> {
    return this.http.get<MovimientoFiado[]>(`${this.baseUrl}/fiados/clientes/${clienteId}/movimientos`);
  }

  registrarFiadoDirecto(payload: RegistroFiadoDTO): Observable<ClienteFiado> {
    return this.http.post<ClienteFiado>(`${this.baseUrl}/fiados/registrar`, payload).pipe(
      tap(() => this.invalidarCacheFiados())
    );
  }

  registrarAbonoFiado(payload: AbonoFiadoDTO): Observable<ClienteFiado> {
    return this.http.post<ClienteFiado>(`${this.baseUrl}/fiados/abonar`, payload).pipe(
      tap(() => this.invalidarCacheFiados())
    );
  }

  eliminarMovimientoFiado(movimientoId: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/fiados/movimientos/${movimientoId}`).pipe(
      tap(() => this.invalidarCacheFiados())
    );
  }
}