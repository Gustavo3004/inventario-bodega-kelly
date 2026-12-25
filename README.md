# Bodega Kelly

Aplicación web para la gestión integral de una bodega: catálogo e inventario, punto de venta, fiados (crédito a vecinos), compras a proveedores mayoristas con lectura automática de boletas por IA, trazabilidad diaria y administración de usuarios por roles.

Desarrollada a medida para la bodega de mi mamá (Kelly), pensada para usarse desde el celular detrás del mostrador tanto como desde una computadora.

> **Estado del proyecto:** en desarrollo activo. Puesta en marcha con uso real en la bodega prevista para el 20 de diciembre de 2026.

## Demo

- Próximamente: https://bodegakelly.gustavosystem.com

## Tecnologías

**Frontend (`bodega-kelly-web`):**

- Angular 22 (standalone components, *zoneless* — sin `zone.js`, con `signal()`/`computed()` y `ChangeDetectorRef` para el control fino del renderizado).
- Bootstrap + Bootstrap Icons.
- Lectura de códigos de barras con la API `BarcodeDetector` (con polyfill para navegadores sin soporte nativo).
- Notificaciones en tiempo real entre dispositivos vía **Server-Sent Events**, con autenticación de un solo uso (ticket) porque `EventSource` no puede enviar cabeceras.
- PWA instalable (manifest + íconos).
- Estado del carrito persistido en `sessionStorage` y búsquedas recientes en `localStorage`.

**Backend (`sistema-local`):**

- Java 25 + Spring Boot 4.2.0 (Spring Web, Spring Data JPA/Hibernate, Spring Security 7.2.0, Bean Validation).
- Autenticación con **JWT**, invalidado automáticamente si el usuario cambia su contraseña.
- Autorización por rol a nivel de cada endpoint (`SUPERADMIN`, `ADMIN`, `VISOR`).
- Rate limiting en intentos de login y en lecturas de boleta por IA.
- Lectura de boletas de compra con **Google Gemini** (extrae proveedor, productos, cantidades y montos de una foto de la boleta).
- Base de datos **MySQL**.

## Funcionalidades principales

- **Vender:** punto de venta con buscador, categorías y marcas destacadas, carrito validado contra stock real, escáner de código de barras, cobro en efectivo (con cálculo de vuelto), Yape/Plin (QR) o fiado.
- **Inventario:** alta, edición y baja de productos; asistente para completar códigos de barras faltantes escaneando uno por uno; edición de código de barras directamente desde cualquier producto.
- **Fiados:** cuentas de crédito por vecino, con límite de crédito, registro de deudas y abonos, e historial de movimientos.
- **Compras mayoristas:** registro de compras a proveedores con lectura automática de la boleta por IA (sugiere productos del catálogo, cantidades y costos), manejo de proveedores.
- **Resumen:** panel del día con ventas, ganancia, fiados por cobrar y productos con stock bajo.
- **Trazabilidad** *(solo ADMIN/SUPERADMIN)*: historial día por día de ventas, movimientos de fiado y compras, filtrable por quién lo registró.
- **Gestión de usuarios** *(solo ADMIN/SUPERADMIN)*: altas, cambio de rol, activar/desactivar, reseteo de contraseña.
- **Mi cuenta:** cualquier usuario puede cambiar su propia contraseña.
- Todo se actualiza en tiempo real entre dispositivos (si alguien registra una venta desde el celular, se refleja al instante en la computadora de al lado).

## Roles

| Rol | Puede |
|---|---|
| `VISOR` | Ver catálogo, ventas, fiados y compras (solo lectura) |
| `ADMIN` | Todo lo de VISOR + vender, registrar/editar productos, fiados y compras, gestionar usuarios VISOR |
| `SUPERADMIN` | Todo lo anterior + gestionar usuarios ADMIN, ver trazabilidad y documentación de la API |

## Estructura del proyecto (referencia)

```text
├── Data_Base.ejemplo.sql        # Script SQL: crea bodegakelly_db, categorías y catálogo inicial
├── Iniciar_Bodega_Kelly.command # Atajo para macOS: levanta MySQL, backend y frontend juntos
├── deploy/
│   └── nginx.conf.example       # Config de referencia para servir el frontend en producción
├── sistema-local/               # Backend en Spring Boot
│   └── src/main/resources/
│       ├── application-github.properties  # Plantilla con valores de ejemplo (sin secretos)
│       └── application.properties         # Config real local, fuera de git (ver .gitignore)
└── bodega-kelly-web/             # Frontend en Angular
    ├── public/
    │   ├── pagos/                # QR de Yape/Plin (no se sube a git)
    │   └── productos/            # Imágenes del catálogo
    └── src/app/
        ├── pages/                # vender, inventario, fiados, comprasmayoristas, resumen,
        │                         # trazabilidad, usuarios, cuenta, login, inicio
        ├── services/
        └── guards/
```

## Instrucciones de instalación y ejecución

### 1. Crear la base de datos

Con MySQL corriendo, ejecuta el script de la raíz del proyecto:

```bash
mysql -u <tu_usuario_mysql> -p < Data_Base.ejemplo.sql
```

Esto crea la base `bodegakelly_db` con las categorías y el catálogo inicial de productos. Los usuarios (superadmin y un admin) **no** se crean por SQL: se crean solos la primera vez que arranca el backend, según lo que configures en el siguiente paso.

### 2. Configurar el backend

Copia `sistema-local/src/main/resources/application-github.properties` como `application.properties` (en la misma carpeta) y completa tus propios valores — nunca subas contraseñas o secretos reales a un repositorio público:

```properties
spring.datasource.url=jdbc:mysql://localhost:3306/bodegakelly_db?useSSL=false&serverTimezone=America/Lima
spring.datasource.username=<tu_usuario_mysql>
spring.datasource.password=<tu_contraseña_mysql>

# Clave para firmar los JWT (usa una cadena larga y aleatoria propia)
app.jwt.secret=<tu_clave_secreta_jwt>

# Usuario SUPERADMIN y ADMIN que se crean automáticamente al primer arranque
app.seed.superadmin.username=superadmin
app.seed.superadmin.email=<tu_correo>
app.seed.superadmin.password=<una_contraseña_segura>

app.seed.kelly.username=kelly
app.seed.kelly.email=<otro_correo>
app.seed.kelly.password=<otra_contraseña_segura>

# Opcional: lectura de boletas por IA (si no se configura, esa función queda deshabilitada)
app.gemini.api-key=<tu_api_key_de_gemini>
```

`application.properties` ya está en `.gitignore`: tus credenciales reales nunca se suben al repo.

### 3. Iniciar el backend

```bash
cd sistema-local
./mvnw spring-boot:run
```

### 4. Iniciar el frontend

```bash
cd bodega-kelly-web
npm install
npm start
```

### 5. Acceder al sistema

Abre `http://localhost:4200` e inicia sesión con el usuario y la contraseña que configuraste en `app.seed.superadmin.*` (o `app.seed.kelly.*`) en el paso 2.

> En macOS, el archivo `Iniciar_Bodega_Kelly.command` hace los pasos 3 y 4 de un solo doble clic (y muestra la IP para entrar desde el celular en la misma red Wi-Fi).

### Si se pierde el acceso al SUPERADMIN

No hay que tocar la base de datos a mano. En `application.properties`:

1. Pon `app.seed.forzar-reset-superadmin=true`.
2. Define la contraseña nueva en `app.seed.superadmin.password`.
3. Reinicia el backend una sola vez (la contraseña queda restablecida al arrancar).
4. Vuelve a poner `app.seed.forzar-reset-superadmin=false` para que no se repita en cada reinicio.

### Respaldo automático de la base de datos (en el servidor)

`deploy/backup-db.sh` hace un `mysqldump` comprimido leyendo las credenciales
directamente de `application.properties` (no hay que duplicarlas). Guarda los
respaldos en `/root/backups-bodega-kelly` y borra los de más de 14 días.

Para que corra solo todos los días a las 3am:

```bash
chmod +x deploy/backup-db.sh
crontab -e
# agregar esta línea:
0 3 * * * /ruta/completa/al/proyecto/deploy/backup-db.sh >> /root/backups-bodega-kelly/backup.log 2>&1
```

Esto protege contra un error humano o un bug (se puede restaurar un día
anterior), pero no contra la pérdida del droplet completo. Para eso, lo ideal
es copiar también esos `.sql.gz` fuera del servidor (por ejemplo con `rclone`
a Google Drive) — queda pendiente para cuando el proyecto ya esté estable.

### Monitoreo: enterarse si el servidor se cae

El backend expone `GET /actuator/health` sin login (solo dice "UP" o "DOWN",
sin detalles internos). Para que avise si se cae sin depender de que alguien
lo note a simple vista:

1. Crea una cuenta gratis en [UptimeRobot](https://uptimerobot.com).
2. Agrega un monitor tipo "HTTP(s)" apuntando a
   `https://bodegakelly.gustavosystem.com/actuator/health`, cada 5 minutos.
3. Configura la alerta por correo (o Telegram) para cuando deje de responder.

Toma 5 minutos y es gratis; hazlo apenas el dominio esté apuntando al droplet.
