import { Injectable } from '@angular/core';

export interface EstadoCarritoVenta {
  carrito: any[];
  tipoPago: string;
  metodoPago: string;
  clienteSeleccionadoId: number | null;
  montoRecibido: number | null;
}

@Injectable({
  providedIn: 'root'
})
export class CarritoStateService {
  private readonly STORAGE_KEY = 'bodega_kelly_carrito_v1';

  private estado: EstadoCarritoVenta = this.cargarDesdeStorage();

  private cargarDesdeStorage(): EstadoCarritoVenta {
    try {
      const raw = sessionStorage.getItem(this.STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          carrito: Array.isArray(parsed.carrito) ? parsed.carrito : [],
          tipoPago: parsed.tipoPago || 'CONTADO',
          metodoPago: parsed.metodoPago || 'EFECTIVO',
          clienteSeleccionadoId: parsed.clienteSeleccionadoId ?? null,
          montoRecibido: parsed.montoRecibido != null ? Number(parsed.montoRecibido) : null
        };
      }
    } catch {}
    return this.estadoVacio();
  }

  private estadoVacio(): EstadoCarritoVenta {
    return {
      carrito: [],
      tipoPago: 'CONTADO',
      metodoPago: 'EFECTIVO',
      clienteSeleccionadoId: null,
      montoRecibido: null
    };
  }

  obtenerEstado(): EstadoCarritoVenta {
    return this.estado;
  }

  guardarEstado(nuevoEstado: Partial<EstadoCarritoVenta>): void {
    this.estado = { ...this.estado, ...nuevoEstado };
    try {
      sessionStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.estado));
    } catch {}
  }

  limpiarCarrito(): void {
    this.estado = this.estadoVacio();
    try {
      sessionStorage.removeItem(this.STORAGE_KEY);
    } catch {}
  }
}