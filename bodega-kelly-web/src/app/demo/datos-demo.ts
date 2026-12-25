/** Datos inventados con los que arranca la demo. Solo el catálogo es el de la bodega. */
export type Fila = Record<string, any>;

export interface EstadoDemo {
  clientes: Fila[];
  movimientos: Fila[];
  ventas: Fila[];
  compras: Fila[];
  proveedores: Fila[];
  usuarios: Fila[];
  /** Lo nuevo o cambiado respecto al catálogo. */
  productos: Record<number, Fila>;
  marcas: Fila[];
  plantillas: Fila[];
  ultimoId: number;
}

export const USUARIO_DEMO = { username: 'demo', email: null, nombreCompleto: 'Demo', rol: 'ADMIN' };

const dos = (n: number) => String(n).padStart(2, '0');

/** Fecha local sin zona horaria, igual que la entrega el backend. */
export const aTexto = (d: Date) =>
  `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}:${dos(d.getSeconds())}`;

const haceDias = (dias: number, hora = 11) => {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  d.setHours(hora, 20, 0, 0);
  return aTexto(d);
};

/** Un momento de hoy: nunca cae en el futuro ni en el día anterior. */
const hoyHace = (minutos: number) => {
  const inicio = new Date().setHours(0, 0, 0, 0);
  return aTexto(new Date(Math.max(inicio, Date.now() - minutos * 60_000)));
};

export function estadoInicial(): EstadoDemo {
  const cliente = (id: number, nombre: string, referencia: string, saldoActual: number, limiteCredito: number): Fila => ({
    id, nombre, referencia, telefono: null, saldoActual, limiteCredito, activo: true
  });
  let mov = 0;
  const movimiento = (clienteId: number, tipo: 'CARGO' | 'ABONO', monto: number, nota: string, fecha: string): Fila => ({
    id: ++mov, clienteId, tipo, monto, nota, fecha, items: [], registradoPor: 'demo', rolRegistrador: 'ADMIN'
  });
  let ven = 0;
  const venta = (metodoPago: string, total: number, gananciaNeta: number, fecha: string): Fila => ({
    id: ++ven, fecha, metodoPago, total, gananciaNeta, items: [], anulada: false, clienteId: null, clienteFiado: null,
    registradoPor: 'demo', rolRegistrador: 'ADMIN'
  });

  return {
    clientes: [
      cliente(1, 'Rosa', 'Vecina del 2.º piso', 48.5, 100),
      cliente(2, 'Julio', 'Taller de la esquina', 32, 80),
      cliente(3, 'Carmen', 'Edificio azul', 21.3, 60),
      cliente(4, 'Pedro', 'Puerta 4', 12, 50),
      cliente(5, 'Mario', 'Paradero', 7.5, 40),
      cliente(6, 'Lucía', 'Al frente', 0, 50)
    ],
    movimientos: [
      movimiento(4, 'CARGO', 12, 'Detergente y jabón', haceDias(34)),
      movimiento(1, 'CARGO', 45, 'Arroz, aceite y azúcar', haceDias(20)),
      movimiento(6, 'CARGO', 18, 'Leche y avena', haceDias(15)),
      movimiento(2, 'CARGO', 29.5, 'Gaseosas y galletas', haceDias(12)),
      movimiento(2, 'ABONO', 10, 'Efectivo', haceDias(8)),
      movimiento(1, 'ABONO', 20, 'Yape / Plin', haceDias(5)),
      movimiento(3, 'CARGO', 31.3, 'Fideos, atún y aceite', haceDias(3)),
      movimiento(1, 'CARGO', 23.5, 'Leche y detergente', haceDias(2)),
      movimiento(5, 'CARGO', 7.5, 'Gaseosa y galletas', hoyHace(190)),
      movimiento(3, 'ABONO', 10, 'Efectivo', hoyHace(140)),
      movimiento(2, 'CARGO', 12.5, 'Pan, leche y huevos', hoyHace(75)),
      movimiento(6, 'ABONO', 18, 'Yape / Plin', hoyHace(20))
    ],
    ventas: [
      venta('EFECTIVO', 9.5, 2.1, hoyHace(230)),
      venta('YAPE_PLIN', 24.8, 5.5, hoyHace(165)),
      venta('EFECTIVO', 6, 1.3, hoyHace(110)),
      venta('YAPE_PLIN', 32, 7, hoyHace(50)),
      venta('EFECTIVO', 18.5, 4.1, hoyHace(12))
    ],
    compras: [
      {
        id: 1, proveedorId: 2, mayorista: 'Mayorista B', fecha: haceDias(6, 9), nota: 'Boleta N.1', total: 92, archivoBoleta: null,
        items: [
          { productoId: 13, producto: 'Pepsi 1.5L', unidades: 12, costoPaquete: 40 },
          { productoId: null, producto: 'Galletas surtidas', unidades: 24, costoPaquete: 52 }
        ]
      },
      {
        id: 2, proveedorId: 1, mayorista: 'Mayorista A', fecha: haceDias(2, 9), nota: 'Boleta N.2', total: 186.4, archivoBoleta: null,
        items: [
          { productoId: 1, producto: 'Inca Kola 600ml', unidades: 24, costoPaquete: 66.4 },
          { productoId: null, producto: 'Arroz en saco', unidades: 1, costoPaquete: 120 }
        ]
      }
    ],
    proveedores: [
      { id: 1, nombre: 'Mayorista A', telefono: null, referencia: 'Bebidas y abarrotes', activo: true },
      { id: 2, nombre: 'Mayorista B', telefono: null, referencia: 'Galletas y snacks', activo: true }
    ],
    usuarios: [
      { id: 1, username: 'demo', email: '', nombreCompleto: 'Demo', rol: 'ADMIN', activo: true },
      { id: 2, username: 'visor', email: '', nombreCompleto: 'Usuario de consulta', rol: 'VISOR', activo: true }
    ],
    productos: {},
    marcas: [],
    plantillas: [],
    ultimoId: 100_000
  };
}
