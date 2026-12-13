import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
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

export interface AbonoFiadoDTO {
  clienteId: number;
  monto: number;
  nota?: string;
}

@Injectable({
  providedIn: 'root'
})
export class BodegaApiService {
  private http = inject(HttpClient);
  private readonly baseUrl = this.resolverBaseUrl();

  private resolverBaseUrl(): string {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const puerto = '8080';
    const baseConfigurada = environment?.apiUrl?.trim();

    if (!baseConfigurada || baseConfigurada.includes('localhost') || baseConfigurada.includes('127.0.0.1')) {
      return `http://${hostname}:${puerto}/api`;
    }

    return baseConfigurada.endsWith('/api') ? baseConfigurada : `${baseConfigurada}/api`;
  }

  // --- Productos, Categorías, Ventas y Resumen ---
  listarProductosActivos(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/productos`);
  }

  listarCategorias(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/categorias`);
  }

  crearProducto(payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/productos`, payload);
  }

  actualizarPrecioStockProducto(id: number, payload: any): Observable<any> {
    return this.http.put<any>(`${this.baseUrl}/productos/${id}`, payload);
  }

  eliminarProducto(id: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/productos/${id}`);
  }

  listarStockBajo(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/productos/stock-bajo`);
  }

  registrarVenta(payload: any): Observable<any> {
    return this.http.post<any>(`${this.baseUrl}/ventas`, payload);
  }

  listarVentasHoy(): Observable<any[]> {
    return this.http.get<any[]>(`${this.baseUrl}/ventas/hoy`);
  }

  obtenerResumenHoy(): Observable<any> {
    return this.http.get<any>(`${this.baseUrl}/ventas/resumen-hoy`);
  }

  // --- Fiados ---
  listarClientesFiado(): Observable<ClienteFiado[]> {
    return this.http.get<ClienteFiado[]>(`${this.baseUrl}/fiados/clientes`);
  }

  crearClienteFiado(cliente: NuevoClienteFiadoDTO): Observable<ClienteFiado> {
    return this.http.post<ClienteFiado>(`${this.baseUrl}/fiados/clientes`, cliente);
  }

  actualizarClienteFiado(id: number, cliente: NuevoClienteFiadoDTO): Observable<ClienteFiado> {
    return this.http.put<ClienteFiado>(`${this.baseUrl}/fiados/clientes/${id}`, cliente);
  }

  eliminarClienteFiado(id: number): Observable<any> {
    return this.http.delete<any>(`${this.baseUrl}/fiados/clientes/${id}`);
  }

  obtenerMovimientosFiado(clienteId: number): Observable<MovimientoFiado[]> {
    return this.http.get<MovimientoFiado[]>(`${this.baseUrl}/fiados/clientes/${clienteId}/movimientos`);
  }

  registrarAbonoFiado(payload: AbonoFiadoDTO): Observable<ClienteFiado> {
    return this.http.post<ClienteFiado>(`${this.baseUrl}/fiados/abonar`, payload);
  }
}