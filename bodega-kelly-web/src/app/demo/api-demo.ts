import { Injectable } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, Subject, delay, filter, from, mergeMap, of, throwError } from 'rxjs';
import { EstadoDemo, Fila, USUARIO_DEMO, aTexto, estadoInicial } from './datos-demo';

/**
 * Modo demo: responde las llamadas a la API dentro del navegador.
 * Repite las reglas del backend (stock, límite de crédito, abonos), no guarda nada
 * y nunca deja salir una petición hacia el sistema real.
 */
class ErrorDemo extends Error {
  constructor(readonly estado: number, readonly cuerpo: unknown) {
    super();
  }
}
const invalido = (mensaje: string) => new ErrorDemo(400, mensaje);
const redondear = (n: number) => Math.round(n * 100) / 100;
const ahora = () => aTexto(new Date());
const hoy = () => ahora().slice(0, 10);
function soloHoy(fecha: string, que: string): void {
  if (!fecha.startsWith(hoy())) throw invalido(`Solo se pueden ${que} del día de hoy.`);
}

let datos: EstadoDemo = estadoInicial();
let modificado = false;

/* ---------- Tiempo real: lo que en el sistema llega por Server-Sent Events ---------- */
const CANALES = ['usuarios', 'ventas', 'productos', 'fiados', 'compras', 'marcas', 'productos-base'];
const eventos = new Subject<string>();
// Dos ventanas con la demo abierta comparten los datos, como dos dispositivos de la bodega.
const enlace = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('bodega-kelly-demo');

if (enlace) {
  enlace.onmessage = ({ data }) => {
    if (data.pide) {
      if (modificado) enlace.postMessage({ datos, canales: CANALES });
      return;
    }
    datos = data.datos;
    modificado = true;
    data.canales.forEach((c: string) => eventos.next(c));
  };
  enlace.postMessage({ pide: true });
}

function notificar(...canales: string[]): void {
  modificado = true;
  enlace?.postMessage({ datos, canales });
  canales.forEach((c) => eventos.next(c));
}

@Injectable()
export class TiempoRealDemo {
  escuchar(canal: string): Observable<string> {
    return eventos.pipe(filter((e) => e === canal));
  }
}

/* ---------- Catálogo ---------- */
interface Catalogo {
  categorias: Map<number, Fila>;
  marcas: Map<number, Fila>;
  plantillas: Map<number, Fila>;
  productos: Map<number, Fila>;
}
const GASEOSAS = 2;
let catalogo: Promise<Catalogo> | undefined;

function cargarCatalogo(): Promise<Catalogo> {
  return (catalogo ??= fetch(new URL('catalogo.json', document.baseURI))
    .then((r) => r.json())
    .then((json) => {
      const crudas = new Map<number, any[]>(json.categorias.map((c: any[]) => [c[0], c]));
      const categoria = (id: number): Fila => {
        const [, nombre, padre] = crudas.get(id)!;
        return { id, nombre, categoriaPadre: padre ? categoria(padre) : null };
      };
      const categorias = new Map([...crudas.keys()].map((id) => [id, categoria(id)]));
      const marcas = new Map<number, Fila>(json.marcas.map(([id, nombre]: any[]) => [id, { id, nombre }]));
      const plantillas = new Map<number, Fila>(
        json.plantillas.map(([id, nombreBase, marca]: any[]) => [id, { id, nombreBase, marca: marcas.get(marca) ?? null }])
      );
      const stock = [14, 22, 8, 31, 5, 17, 9, 26, 12, 3, 19, 11];
      const productos = new Map<number, Fila>(
        json.productos.map(([
          id, nombre, cat, precio, unidadMedida, unidadesPaquete, codigoBarras, marca, plantilla, cantidadGramaje, unidadGramaje
        ]: any[]) => {
          const costo = redondear(precio * 0.78); // costo de ejemplo, no el real
          // En la demo, las gaseosas también se venden por paquete, con un descuento de ejemplo.
          const porPaquete = cat === GASEOSAS && unidadesPaquete > 1;
          return [id, {
            id, nombre, codigoBarras: codigoBarras ?? null, imagenUrl: null, categoria: categorias.get(cat),
            marca: marcas.get(marca) ?? null, producto: plantillas.get(plantilla) ?? null,
            cantidadGramaje: cantidadGramaje ?? null, unidadGramaje: unidadGramaje ?? null,
            unidadMedida, unidadesPaquete, costoPaquete: redondear(costo * unidadesPaquete), costoCompraActual: costo,
            precioVentaPaquete: porPaquete ? Math.round(precio * unidadesPaquete * 1.84) / 2 : null,
            precioVentaActual: precio, stockActual: stock[id % stock.length], stockMinimo: 5, activo: true
          }];
        })
      );
      return { categorias, marcas, plantillas, productos };
    })
    .catch((e) => {
      catalogo = undefined;
      throw e;
    }));
}

async function listarProductos(soloActivos = true): Promise<Fila[]> {
  const { productos } = await cargarCatalogo();
  const todos = new Map(productos);
  for (const p of Object.values(datos.productos)) todos.set(p['id'], p);
  return [...todos.values()].filter((p) => !soloActivos || p['activo']);
}

const listarMarcas = async () => [...(await cargarCatalogo()).marcas.values(), ...datos.marcas];
const listarPlantillas = async () => [...(await cargarCatalogo()).plantillas.values(), ...datos.plantillas];

/** La pantalla envía la marca y la plantilla solo con su id: aquí se completan. */
async function conMarcaYPlantilla(producto: Fila): Promise<Fila> {
  const busca = (lista: Fila[], ref: Fila | null) => lista.find((x) => x['id'] === ref?.['id']) ?? null;
  return {
    ...producto,
    marca: busca(await listarMarcas(), producto['marca']),
    producto: busca(await listarPlantillas(), producto['producto'])
  };
}

async function buscarProducto(id: number): Promise<Fila> {
  const base = datos.productos[id] ?? (await cargarCatalogo()).productos.get(id);
  if (!base) throw invalido('Producto no encontrado ID: ' + id);
  return { ...base };
}

/* ---------- Fiados ---------- */
function buscarCliente(id: number): Fila {
  const cliente = datos.clientes.find((c) => c['id'] === id && c['activo']);
  if (!cliente) throw invalido('Cliente de fiado no encontrado');
  return cliente;
}

function anotar(cliente: Fila, tipo: 'CARGO' | 'ABONO', monto: number, nota: string, items: Fila[] = []): void {
  if (tipo === 'CARGO') {
    const saldo = redondear(cliente['saldoActual'] + monto);
    if (cliente['limiteCredito'] != null && saldo > cliente['limiteCredito']) {
      throw invalido(`El fiado supera el límite de crédito de S/ ${Number(cliente['limiteCredito']).toFixed(2)}`);
    }
    cliente['saldoActual'] = saldo;
  } else {
    if (cliente['saldoActual'] <= 0) throw invalido(`El cliente '${cliente['nombre']}' no tiene saldo pendiente`);
    if (monto > cliente['saldoActual']) {
      throw invalido(`El abono (S/ ${monto}) no puede superar el saldo pendiente (S/ ${cliente['saldoActual']})`);
    }
    cliente['saldoActual'] = redondear(cliente['saldoActual'] - monto);
  }
  mover(cliente, tipo, monto, nota, items);
}

function mover(cliente: Fila, tipo: 'CARGO' | 'ABONO', monto: number, nota: string, items: Fila[] = []): void {
  datos.movimientos.push({
    id: ++datos.ultimoId, clienteId: cliente['id'], tipo, monto, nota, fecha: ahora(), items,
    registradoPor: USUARIO_DEMO.username, rolRegistrador: USUARIO_DEMO.rol
  });
}

/** Desde cuándo no paga cada deudor: último abono o primer fiado de la deuda actual. */
function sinPagarDesde(): Record<number, string> {
  const saldos: Record<number, number> = {};
  const desde: Record<number, string> = {};
  for (const m of datos.movimientos) {
    const id = m['clienteId'];
    saldos[id] = redondear((saldos[id] ?? 0) + (m['tipo'] === 'ABONO' ? -m['monto'] : m['monto']));
    if (saldos[id] <= 0) delete desde[id];
    else if (m['tipo'] === 'ABONO') desde[id] = m['fecha'];
    else desde[id] ??= m['fecha'];
  }
  return desde;
}

const igual = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const recientes = (lista: Fila[]) => [...lista].sort((a, b) => b['fecha'].localeCompare(a['fecha']) || b['id'] - a['id']);
const delDia = (lista: Fila[], dia: string) => recientes(lista.filter((x) => x['fecha'].startsWith(dia)));
const conCliente = (m: Fila) => ({ ...m, cliente: datos.clientes.find((c) => c['id'] === m['clienteId'])?.['nombre'] ?? 'Cliente' });

/* ---------- Operaciones que cambian varias cosas ---------- */
async function registrarVenta(pedido: Fila): Promise<Fila> {
  if (!pedido?.['items']?.length) throw invalido('La venta debe contener al menos un producto.');
  const metodoPago = pedido['metodoPago'] ?? 'EFECTIVO';
  if (metodoPago === 'FIADO' && pedido['clienteFiadoId'] == null) {
    throw invalido('Debe seleccionar un cliente para registrar un fiado.');
  }
  let total = 0;
  let ganancia = 0;
  const cambiados = new Map<number, Fila>(); // unidades y paquete del mismo producto descuentan del mismo stock
  const items: Fila[] = [];
  for (const { productoId, cantidad, precioUnitario } of pedido['items']) {
    const producto = cambiados.get(Number(productoId)) ?? (await buscarProducto(Number(productoId)));
    if (producto['stockActual'] < cantidad) {
      throw invalido(`Stock insuficiente para '${producto['nombre']}'. Disponible: ${producto['stockActual']}`);
    }
    producto['stockActual'] -= cantidad;
    cambiados.set(producto['id'], producto);
    const precio = precioUnitario ?? producto['precioVentaActual'];
    total += precio * cantidad;
    ganancia += (precio - producto['costoCompraActual']) * cantidad;
    items.push({
      productoId: producto['id'], productoNombre: producto['nombre'], cantidad, precioUnitario: precio, subtotal: redondear(precio * cantidad)
    });
  }
  total = redondear(total);
  const cliente = metodoPago === 'FIADO' ? buscarCliente(Number(pedido['clienteFiadoId'])) : null;
  if (cliente) anotar(cliente, 'CARGO', total, items.map((i) => `${i['cantidad']}x ${i['productoNombre']}`).join(', '), items);
  cambiados.forEach((p) => (datos.productos[p['id']] = p));
  const venta = {
    id: ++datos.ultimoId, fecha: ahora(), metodoPago, total, gananciaNeta: redondear(ganancia), items, anulada: false,
    clienteId: cliente?.['id'] ?? null, clienteFiado: cliente?.['nombre'] ?? null,
    registradoPor: USUARIO_DEMO.username, rolRegistrador: USUARIO_DEMO.rol
  };
  datos.ventas.push(venta);
  notificar('ventas', 'productos', ...(cliente ? ['fiados'] : []));
  return venta;
}

/** No borra la venta: la marca como anulada, devuelve el stock y descuenta la deuda si era fiada. */
async function anularVenta(id: number): Promise<Fila> {
  const venta = datos.ventas.find((v) => v['id'] === id);
  if (!venta) throw invalido('Venta no encontrada.');
  if (venta['anulada']) throw invalido('Esta venta ya estaba anulada.');
  soloHoy(venta['fecha'], 'anular ventas');
  for (const i of venta['items']) {
    const producto = await buscarProducto(i['productoId']);
    producto['stockActual'] += i['cantidad'];
    datos.productos[producto['id']] = producto;
  }
  const cliente = datos.clientes.find((c) => c['id'] === venta['clienteId']);
  if (cliente) {
    cliente['saldoActual'] = Math.max(0, redondear(cliente['saldoActual'] - venta['total']));
    mover(cliente, 'ABONO', venta['total'], `Reversión por anulación de venta #${id}`);
  }
  venta['anulada'] = true;
  notificar('ventas', 'productos', ...(cliente ? ['fiados'] : []));
  return venta;
}

async function registrarCompra(pedido: Fila): Promise<Fila> {
  const items = (pedido['items'] ?? []).filter((i: Fila) => i['producto']?.trim());
  if (!items.length) throw invalido('Agrega al menos un producto a la compra.');
  const proveedor = datos.proveedores.find((p) => p['id'] === pedido['proveedorId']);
  const mayorista = proveedor?.['nombre'] ?? pedido['mayorista']?.trim();
  if (!mayorista) throw invalido('Selecciona o indica el mayorista / proveedor.');
  const suma = redondear(items.reduce((s: number, i: Fila) => s + Number(i['costoPaquete'] ?? 0), 0));
  const total = Number(pedido['total']) > 0 ? Number(pedido['total']) : suma;
  if (total <= 0) throw invalido('El total de la compra debe ser mayor a 0.');
  const cambiados = new Map<number, Fila>();
  for (const i of items) {
    if (!(i['unidades'] > 0)) throw invalido(`Las unidades para '${i['producto']}' deben ser mayores a 0.`);
    if (i['productoId'] == null) continue;
    const producto = cambiados.get(Number(i['productoId'])) ?? (await buscarProducto(Number(i['productoId'])));
    producto['stockActual'] += i['unidades'];
    producto['unidadesPaquete'] = i['unidades'];
    if (i['costoPaquete'] > 0) {
      const costo = redondear(i['costoPaquete'] / i['unidades']);
      const precio = producto['precioVentaActual'];
      if (precio > 0 && costo > precio) {
        throw invalido(`El costo por unidad de '${i['producto']}' (S/ ${costo}) quedaría mayor al precio de venta (S/ ${precio}). ` +
          'Revisa las unidades: puede que el costo cargado sea el de la caja/paquete completo y no el de una sola unidad.');
      }
      producto['costoPaquete'] = i['costoPaquete'];
      producto['costoCompraActual'] = costo;
    }
    cambiados.set(producto['id'], producto);
  }
  cambiados.forEach((p) => (datos.productos[p['id']] = p));
  const compra = {
    id: ++datos.ultimoId, proveedorId: proveedor?.['id'] ?? null, mayorista, fecha: pedido['fecha'] ?? ahora(),
    nota: pedido['nota']?.trim() || `Boleta N.${datos.compras.length + 1}`, total, items, archivoBoleta: pedido['archivoBoleta'] ?? null
  };
  datos.compras.push(compra);
  notificar('compras', 'productos');
  return compra;
}

async function eliminarCompra(id: number): Promise<void> {
  const compra = datos.compras.find((c) => c['id'] === id);
  if (!compra) throw invalido('La compra no existe.');
  soloHoy(compra['fecha'], 'eliminar compras');
  for (const i of compra['items']) {
    if (i['productoId'] == null) continue;
    const producto = await buscarProducto(i['productoId']);
    producto['stockActual'] = Math.max(0, producto['stockActual'] - i['unidades']);
    datos.productos[producto['id']] = producto;
  }
  datos.compras = datos.compras.filter((c) => c !== compra);
  notificar('compras', 'productos');
}

/* ---------- Rutas ---------- */
const boletas = new Map<string, Blob>();
const soloDemo = (que: string) => new ErrorDemo(400, { message: `${que} no está disponible en la demo.` });

async function responder(req: HttpRequest<unknown>): Promise<unknown> {
  const url = new URL(req.urlWithParams, location.href);
  const corte = url.pathname.indexOf('/api/');
  if (corte < 0 || url.hostname.endsWith('openfoodfacts.org')) throw new ErrorDemo(404, null);
  const [recurso, a, b, c] = url.pathname.slice(corte + 5).split('/');
  const id = Number(a);
  const cuerpo = (req.body ?? {}) as Fila;

  switch (`${req.method} ${recurso}`) {
    case 'GET categorias':
      return [...(await cargarCatalogo()).categorias.values()];

    case 'GET marcas':
      return listarMarcas();
    case 'POST marcas': {
      const nombre = cuerpo['nombre']?.trim();
      if (!nombre) throw new ErrorDemo(400, { message: 'El nombre de la marca es obligatorio.' });
      if ((await listarMarcas()).some((m) => igual(m['nombre'], nombre))) {
        throw new ErrorDemo(400, { message: 'Ya existe una marca con ese nombre.' });
      }
      const nueva = { id: ++datos.ultimoId, nombre };
      datos.marcas.push(nueva);
      notificar('marcas');
      return nueva;
    }
    case 'GET productos-base':
      return listarPlantillas();
    case 'POST productos-base': {
      const nombreBase = cuerpo['nombreBase']?.trim();
      if (!nombreBase) throw new ErrorDemo(400, { message: 'El nombre de la plantilla es obligatorio.' });
      if ((await listarPlantillas()).some((b) => igual(b['nombreBase'], nombreBase) && !b['marca'])) {
        throw new ErrorDemo(400, { message: 'Ya existe una plantilla con ese nombre para esa marca.' });
      }
      const nueva = { id: ++datos.ultimoId, nombreBase, marca: null };
      datos.plantillas.push(nueva);
      notificar('productos-base');
      return nueva;
    }

    case 'GET productos':
      if (a === 'stock-bajo') return (await listarProductos()).filter((p) => p['stockActual'] <= p['stockMinimo']);
      return listarProductos(a !== 'todos');
    case 'POST productos': {
      const nuevo: Fila = await conMarcaYPlantilla({ activo: true, stockMinimo: 5, ...cuerpo, id: ++datos.ultimoId });
      datos.productos[nuevo['id']] = nuevo;
      notificar('productos');
      return nuevo;
    }
    case 'PUT productos': {
      const seVacian = ['codigoBarras', 'marca', 'producto', 'cantidadGramaje', 'unidadGramaje', 'precioVentaPaquete'];
      const enviado = Object.fromEntries(Object.entries(cuerpo).filter(([k, v]) => v != null || seVacian.includes(k)));
      const producto = await conMarcaYPlantilla({ ...(await buscarProducto(id)), ...enviado, id });
      datos.productos[id] = producto;
      notificar('productos');
      return producto;
    }
    case 'DELETE productos':
      datos.productos[id] = { ...(await buscarProducto(id)), activo: false, codigoBarras: null };
      notificar('productos');
      return null;

    case 'GET ventas': {
      const todas = delDia(datos.ventas, hoy());
      if (a === 'hoy') return todas;
      const ventas = todas.filter((v) => !v['anulada']);
      return {
        ventasHoy: redondear(ventas.reduce((s, v) => s + v['total'], 0)),
        gananciaNetaHoy: redondear(ventas.reduce((s, v) => s + v['gananciaNeta'], 0)),
        totalFiadosPorCobrar: redondear(datos.clientes.reduce((s, x) => s + (x['activo'] ? x['saldoActual'] : 0), 0)),
        cantidadProductosStockBajo: (await listarProductos()).filter((p) => p['stockActual'] <= p['stockMinimo']).length
      };
    }
    case 'POST ventas':
      return registrarVenta(cuerpo);
    case 'DELETE ventas':
      return anularVenta(id);

    case 'GET fiados':
      if (a === 'sin-pagar-desde') return sinPagarDesde();
      if (a === 'hoy') return delDia(datos.movimientos, hoy()).map(conCliente);
      if (b) {
        return recientes(datos.movimientos.filter((m) => m['clienteId'] === Number(b)))
          .map((m) => ({ ...m, tipoMovimiento: m['tipo'], fechaMovimiento: m['fecha'] }));
      }
      return datos.clientes.filter((x) => x['activo']).sort((x, y) => y['saldoActual'] - x['saldoActual']);
    case 'POST fiados': {
      if (a === 'clientes') {
        if (!cuerpo['nombre']?.trim()) throw invalido('El nombre del cliente es obligatorio');
        const nuevo = { ...cuerpo, id: ++datos.ultimoId, saldoActual: 0, activo: true };
        datos.clientes.push(nuevo);
        notificar('fiados');
        return nuevo;
      }
      const cliente = buscarCliente(Number(cuerpo['clienteId']));
      const monto = redondear(Number(cuerpo['monto']));
      if (!(monto >= 0.01)) throw invalido('El monto debe ser de al menos S/ 0.01');
      if (a === 'abonar') anotar(cliente, 'ABONO', monto, cuerpo['nota']?.trim() || 'Abono');
      else anotar(cliente, 'CARGO', monto, cuerpo['nota']?.trim() || 'Fiado directo');
      notificar('fiados');
      return cliente;
    }
    case 'PUT fiados': {
      const cliente = buscarCliente(Number(b));
      const { nombre, telefono, referencia, limiteCredito } = cuerpo;
      Object.assign(cliente, { nombre, telefono, referencia, limiteCredito });
      notificar('fiados');
      return cliente;
    }
    case 'DELETE fiados':
      if (a === 'clientes') {
        const cliente = buscarCliente(Number(b));
        if (cliente['saldoActual'] > 0) throw invalido('No se puede eliminar un cliente con deuda pendiente.');
        cliente['activo'] = false;
      } else {
        const mov = datos.movimientos.find((m) => m['id'] === Number(b));
        if (!mov) throw invalido('Movimiento de fiado no encontrado');
        soloHoy(mov['fecha'], 'eliminar movimientos');
        const cliente = datos.clientes.find((x) => x['id'] === mov['clienteId']);
        if (cliente) {
          const signo = mov['tipo'] === 'ABONO' ? 1 : -1;
          cliente['saldoActual'] = Math.max(0, redondear(cliente['saldoActual'] + signo * mov['monto']));
        }
        datos.movimientos = datos.movimientos.filter((m) => m !== mov);
      }
      notificar('fiados');
      return null;

    case 'GET compras-mayoristas':
      if (a === 'boleta-archivo') {
        const archivo = boletas.get(b);
        if (!archivo) throw new ErrorDemo(404, null);
        return archivo;
      }
      return [...datos.compras].sort((x, y) => y['id'] - x['id']);
    case 'POST compras-mayoristas':
      if (a === 'leer-boleta') {
        throw new ErrorDemo(400, { message: 'La lectura con IA está apagada en la demo. Escribe los productos a mano.' });
      }
      if (a === 'boleta-archivo') {
        const archivo = (req.body as FormData).get('archivo') as Blob;
        const nombre = `${crypto.randomUUID()}.jpg`;
        boletas.set(nombre, archivo);
        return { nombre };
      }
      return registrarCompra(cuerpo);
    case 'DELETE compras-mayoristas':
      await eliminarCompra(id);
      return null;

    case 'GET proveedores':
      return datos.proveedores.filter((p) => p['activo']);
    case 'POST proveedores': {
      if (!cuerpo['nombre']?.trim()) throw invalido('El nombre del proveedor es obligatorio.');
      const nuevo = { ...cuerpo, id: ++datos.ultimoId, activo: true };
      datos.proveedores.push(nuevo);
      notificar('compras');
      return nuevo;
    }
    case 'PUT proveedores':
    case 'DELETE proveedores': {
      const proveedor = datos.proveedores.find((p) => p['id'] === id);
      if (!proveedor) throw invalido('El proveedor seleccionado no existe.');
      Object.assign(proveedor, req.method === 'PUT' ? cuerpo : { activo: false }, { id });
      notificar('compras');
      return proveedor;
    }

    case 'GET trazabilidad': {
      const dia = url.searchParams.get('fecha') ?? hoy();
      return { fecha: dia, ventas: delDia(datos.ventas, dia), movimientosFiado: delDia(datos.movimientos, dia).map(conCliente) };
    }

    case 'POST auth': {
      if (a === 'login') return { token: 'demo', ...USUARIO_DEMO };
      const { username, email, nombreCompleto, rol } = cuerpo;
      if (rol !== 'VISOR') throw new ErrorDemo(403, { message: 'Un ADMIN solo puede crear usuarios VISOR' });
      datos.usuarios.push({ id: ++datos.ultimoId, username, email: email ?? '', nombreCompleto, rol, activo: true });
      notificar('usuarios');
      return { message: 'Usuario creado correctamente', username, rol };
    }
    case 'GET auth':
      return datos.usuarios;
    case 'PUT auth':
    case 'DELETE auth': {
      if (a === 'cambiar-password' || c === 'password') throw soloDemo('Cambiar contraseñas');
      const usuario = datos.usuarios.find((u) => u['id'] === Number(b));
      if (!usuario || usuario['rol'] !== 'VISOR') {
        throw new ErrorDemo(403, { message: 'Un ADMIN solo puede gestionar usuarios VISOR' });
      }
      if (req.method === 'DELETE') datos.usuarios = datos.usuarios.filter((u) => u !== usuario);
      else if (c === 'estado') usuario['activo'] = cuerpo['activo'];
      else if (cuerpo['rol'] !== 'VISOR') throw new ErrorDemo(403, { message: 'Un ADMIN solo puede gestionar usuarios VISOR' });
      notificar('usuarios');
      return { message: 'Listo', username: usuario['username'], rol: usuario['rol'], activo: usuario['activo'] };
    }
  }
  throw new ErrorDemo(404, { message: 'Eso no está disponible en la demo.' });
}

const copiar = (valor: unknown) => (valor instanceof Blob ? valor : structuredClone(valor));

export const apiDemoInterceptor: HttpInterceptorFn = (req) =>
  from(
    responder(req).then(
      (body) => new HttpResponse({ status: 200, url: req.url, body: copiar(body) }),
      (e) => new HttpErrorResponse({ status: e instanceof ErrorDemo ? e.estado : 500, url: req.url, error: e?.cuerpo ?? null })
    )
  ).pipe(
    delay(120), // un respiro parecido al de una red normal
    mergeMap((r) => (r instanceof HttpErrorResponse ? throwError(() => r) : of(r)))
  );
