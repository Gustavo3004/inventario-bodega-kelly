export interface Categoria {
  id?: number;
  nombre: string;
  descripcion?: string;
}

export interface Producto {
  id?: number;
  codigoBarras?: string;
  nombre: string;
  unidadMedida: string;
  stockActual: number;
  stockMinimo: number;
  costoCompraActual: number;
  precioVentaActual: number;
  activo?: boolean;
  categoria: Categoria;
}

export interface ClienteFiado {
  id?: number;
  nombreCompleto: string;
  apodoReferencia?: string;
  telefono?: string;
  limiteCredito: number;
  saldoDeudaActual: number;
  activo?: boolean;
}

export interface DashboardResumen {
  ventasHoy: number;
  gananciaNetaHoy: number;
  totalFiadosPorCobrar: number;
  cantidadProductosStockBajo: number;
}

export interface VentaRequest {
  metodoPago: 'EFECTIVO' | 'YAPE_PLIN' | 'FIADO';
  clienteFiadoId?: number | null;
  items: { productoId: number; cantidad: number }[];
}

export interface CompraAbastecimiento {
  productoId: number;
  cantidadComprada: number;
  costoUnitarioCompra: number;
  precioVentaNuevo: number;
  proveedor?: string;
}

export interface AbonoFiado {
  clienteId: number;
  monto: number;
  nota?: string;
}

export interface MovimientoFiado {
  id: number;
  tipoMovimiento: 'CARGO' | 'ABONO';
  monto: number;
  nota: string;
  fechaMovimiento: string;
}
