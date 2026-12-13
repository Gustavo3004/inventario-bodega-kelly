# Bodega Kelly (`bodega-kelly-web`)

Aplicación web en Angular para la gestión de catálogo, inventario y punto de venta de **Bodega Kelly**, con soporte de cobro al contado, registro de fiados y control de stock.

## Lo empleado en el proyecto

- **Frontend en Angular:**
  - Componentes standalone (`Vender`, `Inventario`), `CommonModule`, `FormsModule` (`[(ngModel)]`) y `ChangeDetectorRef` (`cdr.detectChanges()`) para controlar el renderizado y la detección de cambios.
  - Guards funcionales de rutas (como `guestGuard` con `CanActivateFn`, `inject`, `AuthService` y `Router`) para redirigir a `/inicio` si el usuario ya está autenticado.
  - Estado persistente del carrito mediante servicio dedicado (`CarritoStateService`) e historial de búsquedas recientes guardado en `localStorage`.
- **Estilos, íconos y diseño adaptable:**
  - Integración de **Bootstrap** (`bootstrap.min.css`, `bootstrap.bundle.min.js`) y **Bootstrap Icons** (`bootstrap-icons.css`).
  - Diseño móvil limpio en la tabla de **Inventario** (`max-width: 767.98px` con `table-layout: auto`, `min-width: 660px` y scroll horizontal en `.table-responsive` para evitar que se encimen las letras), además de la lupa del buscador alineada a la derecha.
  - Recuadro de pago **Yape / Plin** encajado al borde con `.qr-frame-bw` (`padding: 0`, `overflow: hidden`) y `.qr-img-encajada` (`object-fit: cover`).
- **Assets estáticos:**
  - Carpeta `public/` configurada en `angular.json` (`{ "glob": "**/*", "input": "public" }`), sirviendo archivos como `/pagos/qr-yape-plin.png` (desde `public/pagos/qr-yape-plin.png`) y `/productos/...`.

## Funcionalidades principales

- **Catálogo y ventas (`Vender`):**
  - Búsqueda de productos con búsquedas recientes en `localStorage` y limpieza rápida de filtros.
  - Navegación por categorías principales, subcategorías y marcas destacadas.
  - Carrito con control de cantidades validado contra el stock disponible.
  - Cobro al contado (**Efectivo** con cálculo de vuelto y billetes rápidos, o **Yape / Plin** con QR y reintento de carga) y registro de **Fiado** (selección de vecino o alta rápida de cliente de fiado).
- **Gestión de inventario (`Inventario`):**
  - Buscador con ícono a la derecha y filtro por categoría/subcategoría.
  - Modales para crear, editar y eliminar productos, con cálculo de costo unitario desde unidades y costo por paquete, precio de venta, stock y ganancia estimada por unidad.

## Estructura del proyecto (referencia)

```text
├── public/
│   ├── pagos/
│   │   └── qr-yape-plin.png
│   └── productos/
├── src/
│   ├── app/
│   │   ├── pages/
│   │   │   ├── vender/
│   │   │   └── inventario/
│   │   └── services/
│   └── angular.json
```

## Instrucciones de instalación y ejecución

### 1. Instalar dependencias

```bash
npm install
```

### 2. Configurar y colocar recursos estáticos

Verifica que `angular.json` incluya la carpeta `public` en `assets` y coloca el código QR en `public/pagos/qr-yape-plin.png` (se accede desde la ruta web `/pagos/qr-yape-plin.png`, sin escribir `public/` en el `src` del `<img>`).

### 3. Ejecutar en modo desarrollo

```bash
ng serve
```

Abre `http://localhost:4200` en el navegador. Si agregas archivos en `public/` mientras `ng serve` ya está corriendo, reinicia el servidor con `Ctrl + C` y vuelve a ejecutar `ng serve`, luego recarga sin caché (`Cmd + Shift + R` en macOS).

### 4. Compilar para producción

```bash
ng build
```