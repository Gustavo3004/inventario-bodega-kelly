# Bodega Kelly — Sistema de Gestión de Inventario, Compras y Fiados

Aplicación web personal desarrollada para el uso diario en **Bodega Kelly**, pensada para facilitar el control de inventario, registro de compras, ventas y seguimiento de fiados de clientes habituales.

## Uso principal en la bodega
- **Control de fiados y compras:** Apoyo en el registro y seguimiento de compras de mercadería y fiados del día a día para no perder cuentas ni movimientos.
- **Inventario y catálogo:** Consulta rápida de productos por categoría, presentación (paquete) y costo unitario, con búsqueda ágil y vista adaptada a celular y pantalla amplia.
- **Registro de ventas y cobros:** Flujo de venta con selección de productos y distintos medios de pago, incluyendo soporte visual para cobros con QR (Yape / Plin).

## Estructura del repositorio
- `bodega-kelly-web/`: Aplicación frontend desarrollada con **Angular** (incluyendo vista de inventario, módulo de ventas y recursos estáticos en `public/`, como imágenes de pago en `public/pagos/`).
- `sistema-local/`: Módulo/servicio local del proyecto.

## Ejecución en entorno local

### Frontend (`bodega-kelly-web/`)
Requiere Node.js y Angular CLI. Desde la carpeta `bodega-kelly-web`:

```bash
npm install
ng serve
```

## Abre http://localhost:4200/ en el navegador.

```
ng build
ng test
```
