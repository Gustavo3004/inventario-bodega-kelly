import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

export interface Proveedor {
  id: number;
  nombre: string;
  telefono?: string | null;
  referencia?: string | null;
  activo?: boolean;
}

export interface CrearProveedorRequest {
  nombre: string;
  telefono?: string | null;
  referencia?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class ProveedorService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/api/proveedores`;

  listar(): Observable<Proveedor[]> {
    return this.http.get<Proveedor[]>(this.apiUrl);
  }

  crear(payload: CrearProveedorRequest): Observable<Proveedor> {
    return this.http.post<Proveedor>(this.apiUrl, payload);
  }

  actualizar(id: number, payload: CrearProveedorRequest): Observable<Proveedor> {
    return this.http.put<Proveedor>(`${this.apiUrl}/${id}`, payload);
  }

  eliminar(id: number): Observable<void> {
  return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }
}
