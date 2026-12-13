# Bodega Kelly (`bodega_kelly1.0`)

Aplicación web integral para la gestión de catálogo, inventario, compras, trazabilidad y punto de venta de **Bodega Kelly**, con soporte de cobro al contado, registro de fiados y control de stock.

> **Estado del proyecto:** Actualmente se encuentra en desarrollo activo y cuenta con amplias opciones de mejora y escalabilidad (como reportes avanzados, trazabilidad ampliada de compras a proveedores y nuevas métricas en el resumen).

## Lo empleado en el proyecto

* **Frontend (`bodega-kelly-web` - Angular):**

  * Componentes standalone (`Vender`, `Inventario`), `CommonModule`, `FormsModule` (`[(ngModel)]`) y `ChangeDetectorRef` (`cdr.detectChanges()`) para controlar el renderizado y la detección de cambios.

  * Guards funcionales de rutas (como `guestGuard` con `CanActivateFn`, `inject`, `AuthService` y `Router`) para redirigir a `/inicio` si el usuario ya está autenticado.

  * Estado persistente del carrito mediante servicio dedicado (`CarritoStateService`) e historial de búsquedas recientes guardado en `localStorage`.

* **Backend (`sistema-local` - Java & Spring Boot):**

  * API REST desarrollada con Spring Boot, JPA/Hibernate, Lombok y seguridad basada en **JWT (JSON Web Tokens)**.

  * Persistencia en base de datos relacional **MySQL** (`bodegakelly_db`).

* **Estilos, íconos y diseño adaptable:**

  * Integración de **Bootstrap** (`bootstrap.min.css`, `bootstrap.bundle.min.js`) y **Bootstrap Icons** (`bootstrap-icons.css`).

  * Diseño móvil limpio en la tabla de **Inventario** (`max-width: 767.98px` con `table-layout: auto`, `min-width: 660px` y scroll horizontal en `.table-responsive` para evitar que se encimen las letras), además de la lupa del buscador alineada a la derecha.

  * Recuadro de pago **Yape / Plin** encajado al borde con `.qr-frame-bw` (`padding: 0`, `overflow: hidden`) y `.qr-img-encajada` (`object-fit: cover`).

* **Assets estáticos:**

  * Carpeta `public/` configurada en `angular.json` (`{ "glob": "**/*", "input": "public" }`), sirviendo archivos como `/pagos/qr-yape-plin.png` (desde `public/pagos/qr-yape-plin.png`) y `/productos/...`.

## Funcionalidades principales

* **Catálogo y ventas (`Vender`):**

  * Búsqueda de productos con búsquedas recientes en `localStorage` y limpieza rápida de filtros.

  * Navegación por categorías principales, subcategorías y marcas destacadas.

  * Carrito con control de cantidades validado contra el stock disponible.

  * Cobro al contado (**Efectivo** con cálculo de vuelto y billetes rápidos, o **Yape / Plin** con QR y reintento de carga) y registro de **Fiado** (selección de vecino o alta rápida de cliente de fiado).

* **Gestión de inventario (`Inventario`):**

  * Buscador con ícono a la derecha y filtro por categoría/subcategoría.

  * Modales para crear, editar y eliminar productos, con cálculo de costo unitario desde unidades y costo por paquete, precio de venta, stock y ganancia estimada por unidad.

## Estructura del proyecto (referencia)

```text
├── Data_Inicial.sql            # Script SQL para crear y poblar bodegakelly_db
├── sistema-local/              # Backend en Spring Boot
│   └── src/main/resources/
│       └── application.properties
└── bodega-kelly-web/           # Frontend en Angular
    ├── public/
    │   ├── pagos/
    │   │   └── qr-yape-plin.png
    │   └── productos/
    ├── src/app/
    │   ├── pages/
    │   │   ├── vender/
    │   │   └── inventario/
    │   └── services/
    └── angular.json
```

## Instrucciones de instalación y ejecución

### 1. Abrir y ejecutar la base de datos en MySQL

1. Abre tu gestor de base de datos (**MySQL Workbench**, DBeaver, phpMyAdmin o terminal MySQL) e inicia el servicio de MySQL.
2. Abre y ejecuta el archivo **`Data_Inicial.sql`** para crear la base de datos **`bodegakelly_db`**, sus tablas, categorías y catálogo inicial de productos:

```sql
CREATE DATABASE bodegakelly_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bodegakelly_db;
```

*(O desde consola MySQL: `mysql -u <tu_usuario_mysql> -p < Data_Inicial.sql`.)*

### 2. Configurar la conexión y JWT en el backend

Verifica las credenciales de conexión a `bodegakelly_db` y la clave secreta JWT en `application.properties` (evita subir contraseñas o secretos reales a repositorios públicos):

```properties
# Base de datos MySQL
spring.datasource.url=jdbc:mysql://localhost:3306/bodegakelly_db?createDatabaseIfNotExist=true&useSSL=false&serverTimezone=America/Lima
spring.datasource.username=<tu_usuario_mysql>
spring.datasource.password=<tu_contraseña_mysql>

# Clave secreta para firmar los tokens JWT
jwt.secret=<tu_clave_secreta_jwt_segura>
```

### 3. Iniciar el backend (Spring Boot)

Abre una terminal, entra dentro de la carpeta del backend y levanta el servidor con Maven:

```bash
cd sistema-local
./mvnw spring-boot:run
```

*(Si tu carpeta del backend tiene otro nombre, reemplaza `sistema-local` por el nombre correspondiente. En Windows o con Maven global puedes usar `mvn spring-boot:run`.)*

### 4. Instalar dependencias y colocar recursos estáticos del frontend

En otra terminal, entra a la carpeta del frontend (`bodega-kelly-web`), instala las dependencias y verifica que el código QR esté ubicado en `public/pagos/qr-yape-plin.png` (se sirve en `/pagos/qr-yape-plin.png`):

```bash
cd bodega-kelly-web
npm install
```

### 5. Iniciar el frontend (Angular)

```bash
npm start
```

### 6. Acceder al sistema e iniciar sesión

Una vez que la base de datos esté activa y tanto el backend como el frontend estén corriendo, abre tu navegador en:

```text
http://localhost:4200
```

Inicia sesión con las credenciales de administrador por defecto y probar:

* **Usuario:** `admin`
* **Contraseña:** `@dm1n`
