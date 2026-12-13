DROP DATABASE IF EXISTS bodegakelly_db;
CREATE DATABASE bodegakelly_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE bodegakelly_db;

-- ==========================================
-- 1. CATEGORÍAS Y SUBCATEGORÍAS
-- ==========================================
CREATE TABLE categorias (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    categoria_padre_id BIGINT NULL,
    CONSTRAINT fk_categoria_padre FOREIGN KEY (categoria_padre_id) REFERENCES categorias(id) ON DELETE SET NULL
);

-- ==========================================
-- 2. PRODUCTOS
-- ==========================================
CREATE TABLE productos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    codigo_barras VARCHAR(50) UNIQUE NULL,
    imagen_url VARCHAR(500) NULL,
    categoria_id BIGINT NOT NULL,
    unidad_medida VARCHAR(20) NOT NULL DEFAULT 'UNIDAD',
    unidades_paquete INT NOT NULL DEFAULT 1,
    costo_paquete DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    costo_compra_actual DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    precio_venta_actual DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    stock_actual DECIMAL(10, 3) NOT NULL DEFAULT 0.000,
    stock_minimo DECIMAL(10, 3) NOT NULL DEFAULT 5.000,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_actualizacion DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_producto_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id)
);

-- ==========================================
-- 2.1 PROVEEDORES Y COMPRAS MAYORISTAS
-- ==========================================
CREATE TABLE proveedores (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(120) NOT NULL,
    telefono VARCHAR(25) NULL,
    referencia VARCHAR(160) NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_proveedor_nombre (nombre)
);

CREATE TABLE compras_mayoristas (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    proveedor_id BIGINT NULL,
    mayorista VARCHAR(120) NOT NULL,
    fecha_compra DATE NOT NULL,
    nota VARCHAR(150) NULL,
    total_compra DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    creado_en DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_compra_proveedor FOREIGN KEY (proveedor_id) REFERENCES proveedores(id) ON DELETE SET NULL
);

CREATE TABLE detalle_compras_mayoristas (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    compra_id BIGINT NOT NULL,
    producto_id BIGINT NULL,
    producto_nombre VARCHAR(150) NOT NULL,
    unidades INT NOT NULL DEFAULT 1,
    costo_paquete DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    CONSTRAINT fk_detalle_compra_mayorista FOREIGN KEY (compra_id) REFERENCES compras_mayoristas(id) ON DELETE CASCADE,
    CONSTRAINT fk_detalle_compra_producto FOREIGN KEY (producto_id) REFERENCES productos(id) ON DELETE SET NULL
);

-- ==========================================
-- 3. CLIENTES Y MOVIMIENTOS DE FIADO
-- ==========================================
CREATE TABLE clientes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    telefono VARCHAR(20) NULL,
    apodo_referencia VARCHAR(150) NULL,
    saldo_deuda_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE clientes_fiado (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    nombre_completo VARCHAR(255) NULL DEFAULT NULL,
    telefono VARCHAR(20) NULL,
    apodo_referencia VARCHAR(150) NULL,
    saldo_deuda_actual DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    activo BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE movimientos_fiado (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cliente_fiado_id BIGINT NULL DEFAULT NULL,
    fecha_movimiento DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tipo VARCHAR(30) NOT NULL DEFAULT 'ABONO',
    monto DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    metodo_pago VARCHAR(20) NOT NULL DEFAULT 'EFECTIVO',
    observacion VARCHAR(255) NULL,
    CONSTRAINT fk_mov_cliente_fiado FOREIGN KEY (cliente_fiado_id) REFERENCES clientes_fiado(id)
);

CREATE TABLE abonos_clientes (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cliente_id BIGINT NOT NULL,
    fecha_abono DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    monto DECIMAL(10, 2) NOT NULL,
    metodo_pago VARCHAR(20) NOT NULL DEFAULT 'EFECTIVO',
    observacion VARCHAR(255) NULL,
    CONSTRAINT fk_abono_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id)
);

-- ==========================================
-- 4. VENTAS Y DETALLE DE VENTAS
-- ==========================================
CREATE TABLE ventas (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    fecha_venta DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tipo_pago VARCHAR(20) NOT NULL DEFAULT 'CONTADO',
    metodo_pago VARCHAR(20) NOT NULL,
    total_venta DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    ganancia_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    ganancia_neta DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    cliente_id BIGINT NULL,
    cliente_fiado_id BIGINT NULL,
    CONSTRAINT fk_venta_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id),
    CONSTRAINT fk_venta_cliente_fiado FOREIGN KEY (cliente_fiado_id) REFERENCES clientes_fiado(id)
);

CREATE TABLE detalle_ventas (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    venta_id BIGINT NOT NULL,
    producto_id BIGINT NOT NULL,
    cantidad DECIMAL(10, 3) NOT NULL,
    precio_unitario_historico DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    costo_unitario_historico DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    subtotal DECIMAL(10, 2) NOT NULL,
    CONSTRAINT fk_detalle_venta FOREIGN KEY (venta_id) REFERENCES ventas(id) ON DELETE CASCADE,
    CONSTRAINT fk_detalle_producto FOREIGN KEY (producto_id) REFERENCES productos(id)
);

-- ==========================================
-- 4.1 USUARIOS Y ROLES (JWT)
-- ==========================================
CREATE TABLE usuarios (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(120) NULL,
    password VARCHAR(255) NOT NULL,
    nombre_completo VARCHAR(100) NOT NULL,
    rol VARCHAR(30) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    codigo_recuperacion VARCHAR(20) NULL,
    expiracion_codigo DATETIME NULL
);

-- ==========================================
-- 4.2 USUARIOS INICIALES FIJOS (BCRYPT)
-- admin    -> @dm1n
-- 41189125 -> Gustavo18
-- ==========================================

/* INSERT INTO usuarios (username, email, password, nombre_completo, rol, activo) VALUES
('admin', 'gustavorobles3014@gmail.com', '$2a$10$wW5/g8M9lF1x0p.oN8kIYeC2xG7aM8tK0rN4lI5qO2sT6uP1wA3bC', 'Gustavo - Administrador Bodega Kelly', 'ADMIN', TRUE),
('41189125', 'gustavorobles3014@gmail.com', '$2a$10$9xK3lP8mQ2wR7yT1uI5oPeV4nB6cM9zX0aS2dF4gH7jK8lZ1qW3eR', 'Kelly - Bodega Kelly', 'VISOR', TRUE);
*/

-- ==========================================
-- 4.3 PROVEEDORES INICIALES
-- ==========================================
INSERT INTO proveedores (nombre, telefono, referencia, activo) VALUES
('Señor Ángel', NULL, 'Distribuidor bebidas y abarrotes', TRUE);

-- ==========================================
-- 5. CATEGORÍAS Y SUBCATEGORÍAS
-- ==========================================

-- 5.1 BEBIDAS (IDs fijos 1..6)
INSERT INTO categorias (id, nombre, categoria_padre_id) VALUES
(1, 'Bebidas', NULL),
(2, 'Gaseosas', 1),
(3, 'Energizantes', 1),
(4, 'Rehidratantes', 1),
(5, 'Jugos', 1),
(6, 'Aguas minerales', 1);

-- 5.2 SNACKS Y GOLOSINAS
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Snacks y Golosinas', NULL);
SET @cat_snacks = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Galletas Dulces y Rellenas', @cat_snacks),
('Galletas Saladas y Soda', @cat_snacks),
('Wafers y Chocolates', @cat_snacks),
('Piqueos y Snacks', @cat_snacks),
('Caramelos y Chupetes', @cat_snacks);

-- 5.3 ABARROTES
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Abarrotes', NULL);
SET @cat_abarrotes = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Arroz y Menestras', @cat_abarrotes),
('Fideos y Pastas', @cat_abarrotes),
('Aceites y Vinagres', @cat_abarrotes),
('Azúcar, Sal y Condimentos', @cat_abarrotes),
('Conservas y Enlatados', @cat_abarrotes),
('Desayunos (Café, Té, Avena, Cocoa)', @cat_abarrotes);

-- 5.4 LÁCTEOS Y HUEVOS
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Lácteos y Huevos', NULL);
SET @cat_lacteos = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Leches (Evaporada y UHT)', @cat_lacteos),
('Yogures', @cat_lacteos),
('Quesos y Mantequillas', @cat_lacteos),
('Huevos y Embutidos', @cat_lacteos);

-- 5.5 PANADERÍA Y PASTELERÍA
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Panadería y Pastelería', NULL);
SET @cat_panaderia = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Pan de Molde y Tostadas', @cat_panaderia),
('Kekes y Bizcochos', @cat_panaderia);

-- 5.6 LIMPIEZA DEL HOGAR
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Limpieza del Hogar', NULL);
SET @cat_limpieza = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Detergentes y Suavizantes', @cat_limpieza),
('Lejías y Desinfectantes', @cat_limpieza),
('Lavavajillas y Esponjas', @cat_limpieza),
('Papel Higiénico y Toalla', @cat_limpieza);

-- 5.7 CUIDADO PERSONAL
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Cuidado Personal', NULL);
SET @cat_cuidado = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Jabones y Cuidado Corporal', @cat_cuidado),
('Champú y Acondicionador', @cat_cuidado),
('Cuidado Bucal', @cat_cuidado),
('Pañales y Toallas Higiénicas', @cat_cuidado);

-- 5.8 HELADOS
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Helados', NULL);
SET @cat_helados = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('De crema', @cat_helados),
('De hielo', @cat_helados),
('En vasito', @cat_helados),
('De cono', @cat_helados),
('Otros', @cat_helados);

-- 5.9 ÚTILES ESCOLARES
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Útiles Escolares', NULL);
SET @cat_utiles = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Cuadernos y Blocks', @cat_utiles),
('Lapiceros, Lápices y Colores', @cat_utiles),
('Papelería y Manualidades', @cat_utiles);

-- 5.10 BAZAR Y DESCARTABLES
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Bazar y Descartables', NULL);
SET @cat_bazar = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Descartables y Bolsas', @cat_bazar),
('Ferretería y Hogar', @cat_bazar);

-- 5.11 FRUTAS Y VERDURAS
INSERT INTO categorias (nombre, categoria_padre_id) VALUES ('Frutas y Verduras', NULL);
SET @cat_frutas = LAST_INSERT_ID();
INSERT INTO categorias (nombre, categoria_padre_id) VALUES
('Verduras y Tubérculos', @cat_frutas),
('Frutas Frescas', @cat_frutas);

-- ==========================================
-- 6.1 CATÁLOGO ACTUALIZADO DE BEBIDAS (86 PRODUCTOS)
-- ==========================================
INSERT INTO productos (nombre, categoria_id, unidad_medida, unidades_paquete, costo_paquete, costo_compra_actual, precio_venta_actual, stock_actual, stock_minimo, activo) VALUES
-- Gaseosas (categoria_id = 2)
('Inca Kola 600ml', 2, 'UNIDAD', 12, 34.00, 2.83, 3.50, 7, 5, TRUE),
('Inca Kola de Vidrio 1L', 2, 'UNIDAD', 12, 42.00, 3.50, 4.50, 0, 5, TRUE),
('Inca Kola de Plástico 1,5L', 2, 'UNIDAD', 6, 40.00, 6.67, 8.00, 1, 5, TRUE),
('Inca Kola 3L', 2, 'UNIDAD', 4, 45.00, 11.25, 14.00, 0, 5, TRUE),
('Inca Kola Gordita 625ml', 2, 'UNIDAD', 12, 36.00, 3.00, 3.50, 3, 5, TRUE),
('Coca Cola 600ml', 2, 'UNIDAD', 12, 34.00, 2.83, 3.50, 2, 5, TRUE),
('Coca Cola de Vidrio 1L', 2, 'UNIDAD', 12, 42.00, 3.50, 4.50, 0, 5, TRUE),
('Coca Cola de Vidrio 1,5L', 2, 'UNIDAD', 8, 38.00, 4.75, 6.00, 4, 5, TRUE),
('Coca Cola de Plástico 1,5L', 2, 'UNIDAD', 6, 40.00, 6.67, 8.00, 4, 5, TRUE),
('Coca Cola 3L', 2, 'UNIDAD', 4, 45.00, 11.25, 14.00, 0, 5, TRUE),
('Coca Cola Pirañita 192ml', 2, 'UNIDAD', 24, 24.00, 1.00, 1.30, 6, 5, TRUE),
('Coca Cola de Vidrio 296ml', 2, 'UNIDAD', 24, 34.00, 1.42, 2.00, 6, 5, TRUE),
('Inca Kola Pirañita 192ml', 2, 'UNIDAD', 24, 24.00, 1.00, 1.30, 6, 5, TRUE),
('Inca Kola de Vidrio 296ml', 2, 'UNIDAD', 24, 34.00, 1.42, 2.00, 6, 5, TRUE),
('Inca Kola Zero 600ml', 2, 'UNIDAD', 12, 34.00, 2.83, 3.50, 4, 5, TRUE),
('Coca Cola Zero 600ml', 2, 'UNIDAD', 12, 34.00, 2.83, 3.50, 0, 5, TRUE),
('Big Cola 400ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.50, 13, 5, TRUE),
('Pepsi 450ml', 2, 'UNIDAD', 15, 21.00, 1.40, 2.00, 3, 5, TRUE),
('Pepsi Enana 355ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.50, 13, 5, TRUE),
('Concordia sabor Piña 355ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.50, 5, 5, TRUE),
('Cool Fresh sabor Piña 350ml', 2, 'UNIDAD', 15, 11.00, 0.73, 1.20, 3, 5, TRUE),
('Kolita sabor Kola Roja 400ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.50, 10, 5, TRUE),
('KR sabor Piña 350ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.50, 3, 5, TRUE),
('KR sabor Naranja 400ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.50, 3, 5, TRUE),
('Pepsi 1.5L', 2, 'UNIDAD', 6, 20.00, 3.33, 4.50, 1, 5, TRUE),
('Guaraná 1L', 2, 'UNIDAD', 6, 17.90, 2.98, 3.50, 3, 5, TRUE),
('Pepsi 750ml', 2, 'UNIDAD', 12, 25.00, 2.08, 3.00, 3, 5, TRUE),
('Guaraná 3.01L', 2, 'UNIDAD', 4, 28.00, 7.00, 9.00, 1, 5, TRUE),
('Sprite 3L', 2, 'UNIDAD', 4, 28.00, 7.00, 9.00, 1, 5, TRUE),
('Sprite 500ml', 2, 'UNIDAD', 12, 23.00, 1.92, 2.50, 0, 5, TRUE),
('Oro Kola 400ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.50, 20, 5, TRUE),
('Guaraná 300ml', 2, 'UNIDAD', 15, 11.00, 0.73, 1.20, 5, 5, TRUE),
('Guaraná 450ml', 2, 'UNIDAD', 15, 21.00, 1.40, 2.00, 18, 5, TRUE),
('Fanta 3L', 2, 'UNIDAD', 4, 28.00, 7.00, 9.00, 2, 5, TRUE),
('Kolita 1.7L', 2, 'UNIDAD', 6, 19.00, 3.17, 4.50, 2, 5, TRUE),
('7UP 1.5L', 2, 'UNIDAD', 6, 20.00, 3.33, 4.50, 1, 5, TRUE),
('Guaraná sabor Fresa 300ml', 2, 'UNIDAD', 15, 13.00, 0.87, 1.30, 1, 5, TRUE),
('Guaraná sabor Fresa 450ml', 2, 'UNIDAD', 15, 21.00, 1.40, 2.00, 18, 5, TRUE),
('Fanta 500ml', 2, 'UNIDAD', 12, 22.00, 1.83, 3.00, 1, 5, TRUE),
('Coca Cola Retornable 2.5L', 2, 'UNIDAD', 3, 20.00, 6.67, 8.50, 5, 5, TRUE),
('Pepsi 3L', 2, 'UNIDAD', 4, 28.00, 7.00, 9.00, 5, 5, TRUE),
('Fanta Kola Inglesa 500ml', 2, 'UNIDAD', 12, 22.00, 1.83, 3.00, 1, 5, TRUE),
('Fanta Kola Inglesa Pirañita 192ml', 2, 'UNIDAD', 24, 24.00, 1.00, 1.30, 6, 5, TRUE),
('Fanta Pirañita 192ml', 2, 'UNIDAD', 24, 24.00, 1.00, 1.30, 6, 5, TRUE),
('Fanta Kola Inglesa 3L', 2, 'UNIDAD', 4, 28.00, 7.00, 9.00, 6, 5, TRUE),

-- Energizantes (categoria_id = 3)
('Volt 300ml', 3, 'UNIDAD', 12, 21.00, 1.75, 2.50, 5, 5, TRUE),
('Fury Energy 350ml', 3, 'UNIDAD', 12, 20.00, 1.67, 2.50, 5, 5, TRUE),
('Monster', 3, 'UNIDAD', 4, 24.00, 6.00, 8.50, 4, 5, TRUE),
('Volt sabor BlueBerry 300ml', 3, 'UNIDAD', 12, 21.00, 1.75, 2.50, 1, 5, TRUE),

-- Rehidratantes (categoria_id = 4)
('Sporade 500ml', 4, 'UNIDAD', 12, 21.00, 1.75, 2.50, 6, 5, TRUE),
('Gatorade 500ml', 4, 'UNIDAD', 12, 20.00, 1.67, 2.50, 6, 5, TRUE),
('Sporade 1,5L', 4, 'UNIDAD', 6, 25.00, 4.17, 6.00, 4, 5, TRUE),
('Powerlyte 625ml', 4, 'UNIDAD', 6, 10.50, 1.75, 3.00, 1, 5, TRUE),
('Gatorade sabor Uva 500ml', 4, 'UNIDAD', 12, 21.00, 1.75, 2.50, 4, 5, TRUE),
('Gatorade sabor Blueberry 500ml', 4, 'UNIDAD', 12, 21.00, 1.75, 2.50, 0, 5, TRUE),
('Sporade sabor Mandarina 500ml', 4, 'UNIDAD', 12, 20.00, 1.67, 2.50, 0, 5, TRUE),

-- Jugos (categoria_id = 5)
('Kero Aloe sabor Uva', 5, 'UNIDAD', 6, 22.51, 3.75, 4.50, 3, 5, TRUE),
('Lipton sabor Durazno 500ml', 5, 'UNIDAD', 12, 18.00, 1.50, 2.00, 5, 5, TRUE),
('Lipton sabor Limón 500ml', 5, 'UNIDAD', 12, 18.00, 1.50, 2.00, 5, 5, TRUE),
('Frugos del Valle Citrus 500ml', 5, 'UNIDAD', 12, 14.00, 1.17, 2.00, 5, 5, TRUE),
('Frugos del Valle Fruit Punch 500ml', 5, 'UNIDAD', 12, 14.00, 1.17, 2.00, 5, 5, TRUE),
('Frugos del Valle Durazno 300ml', 5, 'UNIDAD', 12, 22.00, 1.83, 2.50, 5, 5, TRUE),
('Pulp Durazno 1.5L', 5, 'UNIDAD', 6, 25.00, 4.17, 6.50, 5, 5, TRUE),
('Frugos del Valle Durazno 1.5L', 5, 'UNIDAD', 8, 42.00, 5.25, 6.50, 5, 5, TRUE),
('Frugos del Valle Durazno 970ml', 5, 'UNIDAD', 12, 44.00, 3.67, 4.50, 5, 5, TRUE),
('Frugos del Valle Citrus 1.5L', 5, 'UNIDAD', 6, 19.00, 3.17, 4.50, 5, 5, TRUE),
('Frugos del Valle Fruit Punch 1.5L', 5, 'UNIDAD', 6, 19.00, 3.17, 4.50, 5, 5, TRUE),
('Cifrut Citrus Punch 500ml', 5, 'UNIDAD', 12, 13.00, 1.08, 1.50, 5, 5, TRUE),
('Cifrut Fruit Punch 500ml', 5, 'UNIDAD', 12, 13.00, 1.08, 1.50, 6, 5, TRUE),
('Hey Fit Tango Twist 600ml', 5, 'UNIDAD', 12, 22.00, 1.83, 2.50, 6, 5, TRUE),
('Hey Fit Piña Colada 600ml', 5, 'UNIDAD', 12, 22.00, 1.83, 2.50, 6, 5, TRUE),

-- Aguas minerales (categoria_id = 6)
('Agua Cielo 2.5L', 6, 'UNIDAD', 6, 15.00, 2.50, 3.50, 5, 5, TRUE),
('Agua Cielo 1L', 6, 'UNIDAD', 6, 11.00, 1.83, 2.50, 5, 5, TRUE),
('Agua Cielo 625ml', 6, 'UNIDAD', 15, 12.00, 0.80, 1.50, 5, 5, TRUE),
('Agua San Carlos 500ml', 6, 'UNIDAD', 20, 11.00, 0.55, 1.00, 5, 5, TRUE),
('Agua San Mateo 600ml', 6, 'UNIDAD', 15, 21.00, 1.40, 2.00, 5, 5, TRUE),
('Agua San Mateo con gas 600ml', 6, 'UNIDAD', 15, 24.00, 1.60, 2.00, 5, 5, TRUE),
('Agua Loa 1L', 6, 'UNIDAD', 12, 20.00, 1.67, 2.50, 5, 5, TRUE),
('Agua Loa 625ml', 6, 'UNIDAD', 15, 12.00, 0.80, 1.20, 5, 5, TRUE),
('Agua San Mateo 2.5L', 6, 'UNIDAD', 6, 19.00, 3.17, 4.50, 5, 5, TRUE),
('Agua Loa sabor Manzana con gas 625ml', 6, 'UNIDAD', 12, 15.00, 1.25, 1.50, 5, 5, TRUE),
('Agua Loa sabor Piña con gas 625ml', 6, 'UNIDAD', 12, 15.00, 1.25, 1.50, 5, 5, TRUE),
('Agua San Luis sabor Manzana con gas 625ml', 6, 'UNIDAD', 15, 24.00, 1.60, 2.50, 5, 5, TRUE),
('Agua San Luis 625ml', 6, 'UNIDAD', 15, 20.00, 1.33, 2.00, 5, 5, TRUE),
('Agua San Luis sabor Arándano con gas 625ml', 6, 'UNIDAD', 15, 22.00, 1.47, 2.50, 5, 5, TRUE),
('Agua Loa 3L', 6, 'UNIDAD', 12, 31.50, 2.63, 3.50, 5, 5, TRUE),
('Agua Galón Marina 10.5L', 6, 'UNIDAD', 1, 4.50, 4.50, 5.50, 6, 5, TRUE),
('Agua San Luis con gas 625ml', 6, 'UNIDAD', 15, 23.50, 1.57, 2.50, 5, 5, TRUE);

-- ==========================================
-- 6.2 SNACKS, GOLOSINAS Y HELADOS (SEPARADOS Y CON GRAMAJE/ML)
-- ==========================================
INSERT INTO productos (nombre, categoria_id, unidad_medida, unidades_paquete, costo_paquete, costo_compra_actual, precio_venta_actual, stock_actual, stock_minimo, activo) VALUES
-- Piqueos y Snacks
('Chizitos Sabor a Queso 38g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 10, 5, TRUE),
('Tortees Clásicos 42g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 10, 5, TRUE),
('Bucky Chifles Salados 35g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 10, 5, TRUE),
('Bucky Chifles Dulces 35g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 8, 5, TRUE),
('Doritos 42g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.00, 8, 5, TRUE),
('Takis Fuego 45g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.00, 8, 5, TRUE),
('Cuates 42g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 8, 5, TRUE),
('Inka Chips Sal de Mar 33g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.00, 10, 5, TRUE),
('Inka Chips Jalapeño 33g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.00, 8, 5, TRUE),
('Bucky Papi Chips 35g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 12, 5, TRUE),
('Zuck Snack 35g', (SELECT id FROM categorias WHERE nombre = 'Piqueos y Snacks' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 10, 5, TRUE),

-- Galletas, Wafers, Chocolates y Caramelos
('Galleta Casino 43g', (SELECT id FROM categorias WHERE nombre = 'Galletas Dulces y Rellenas' LIMIT 1), 'UNIDAD', 12, 9.60, 0.80, 1.00, 15, 5, TRUE),
('Galleta Oreo 36g', (SELECT id FROM categorias WHERE nombre = 'Galletas Dulces y Rellenas' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 12, 5, TRUE),
('Galleta Margarita 35g', (SELECT id FROM categorias WHERE nombre = 'Galletas Dulces y Rellenas' LIMIT 1), 'UNIDAD', 12, 9.60, 0.80, 1.00, 12, 5, TRUE),
('Galleta Soda Field 34g', (SELECT id FROM categorias WHERE nombre = 'Galletas Saladas y Soda' LIMIT 1), 'UNIDAD', 12, 8.40, 0.70, 1.00, 15, 5, TRUE),
('Galleta Wafer Nik 29g', (SELECT id FROM categorias WHERE nombre = 'Wafers y Chocolates' LIMIT 1), 'UNIDAD', 12, 9.60, 0.80, 1.00, 15, 5, TRUE),
('Sublime Clásico 30g', (SELECT id FROM categorias WHERE nombre = 'Wafers y Chocolates' LIMIT 1), 'UNIDAD', 12, 15.60, 1.30, 1.80, 12, 5, TRUE),
('Gomitas Trululu 15g', (SELECT id FROM categorias WHERE nombre = 'Caramelos y Chupetes' LIMIT 1), 'UNIDAD', 24, 9.60, 0.40, 0.50, 20, 8, TRUE),
('Chupete Globo Pop', (SELECT id FROM categorias WHERE nombre = 'Caramelos y Chupetes' LIMIT 1), 'UNIDAD', 24, 9.60, 0.40, 0.50, 24, 8, TRUE),
('Caramelos Halls 25g', (SELECT id FROM categorias WHERE nombre = 'Caramelos y Chupetes' LIMIT 1), 'UNIDAD', 12, 9.60, 0.80, 1.00, 12, 5, TRUE),

-- Helados: De crema, De hielo, En vasito, De cono, Otros
('Helado Ron con Pasas 70ml', (SELECT id FROM categorias WHERE nombre = 'De crema' LIMIT 1), 'UNIDAD', 12, 24.00, 2.00, 3.00, 12, 5, TRUE),
('Helado Fresa Artika 70ml', (SELECT id FROM categorias WHERE nombre = 'De crema' LIMIT 1), 'UNIDAD', 12, 24.00, 2.00, 3.00, 12, 5, TRUE),
('Helado Lúcuma Artika 70ml', (SELECT id FROM categorias WHERE nombre = 'De crema' LIMIT 1), 'UNIDAD', 12, 24.00, 2.00, 3.00, 12, 5, TRUE),
('Helado Alaska 70ml', (SELECT id FROM categorias WHERE nombre = 'De hielo' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.00, 12, 5, TRUE),
('Helado Peziduri Pote 900ml', (SELECT id FROM categorias WHERE nombre = 'En vasito' LIMIT 1), 'UNIDAD', 6, 36.00, 6.00, 8.50, 6, 3, TRUE),
('Helado Cono Variado 110ml', (SELECT id FROM categorias WHERE nombre = 'De cono' LIMIT 1), 'UNIDAD', 12, 30.00, 2.50, 3.50, 10, 4, TRUE),
('Helado Sándwich Yana 85ml', (SELECT id FROM categorias WHERE nombre = 'Otros' LIMIT 1), 'UNIDAD', 12, 24.00, 2.00, 3.00, 12, 5, TRUE),
('Marciano de Fruta', (SELECT id FROM categorias WHERE nombre = 'Otros' LIMIT 1), 'UNIDAD', 20, 10.00, 0.50, 1.00, 20, 8, TRUE);

-- ==========================================
-- 6.3 LIMPIEZA, CUIDADO PERSONAL, ÚTILES ESCOLARES Y BAZAR
-- ==========================================
INSERT INTO productos (nombre, categoria_id, unidad_medida, unidades_paquete, costo_paquete, costo_compra_actual, precio_venta_actual, stock_actual, stock_minimo, activo) VALUES
-- Limpieza del Hogar
('Detergente en Bolsa 160g', (SELECT id FROM categorias WHERE nombre = 'Detergentes y Suavizantes' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.00, 12, 5, TRUE),
('Suavizante Sachet 80ml', (SELECT id FROM categorias WHERE nombre = 'Detergentes y Suavizantes' LIMIT 1), 'UNIDAD', 12, 12.00, 1.00, 1.50, 12, 5, TRUE),
('Lejía 245g', (SELECT id FROM categorias WHERE nombre = 'Lejías y Desinfectantes' LIMIT 1), 'UNIDAD', 12, 14.40, 1.20, 1.80, 12, 5, TRUE),
('Lavavajilla Ayudín Pasta 150g', (SELECT id FROM categorias WHERE nombre = 'Lavavajillas y Esponjas' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.20, 10, 4, TRUE),
('Esponja Verde Scotch-Brite', (SELECT id FROM categorias WHERE nombre = 'Lavavajillas y Esponjas' LIMIT 1), 'UNIDAD', 12, 14.40, 1.20, 2.00, 12, 4, TRUE),
('Papel Higiénico 1 Rollo', (SELECT id FROM categorias WHERE nombre = 'Papel Higiénico y Toalla' LIMIT 1), 'UNIDAD', 12, 15.60, 1.30, 1.80, 15, 6, TRUE),

-- Cuidado Personal
('Máquina de Afeitar Gillette', (SELECT id FROM categorias WHERE nombre = 'Jabones y Cuidado Corporal' LIMIT 1), 'UNIDAD', 12, 24.00, 2.00, 3.00, 12, 4, TRUE),
('Jabón de Tocador 110g', (SELECT id FROM categorias WHERE nombre = 'Jabones y Cuidado Corporal' LIMIT 1), 'UNIDAD', 12, 26.40, 2.20, 3.00, 10, 4, TRUE),
('Champú Sachet 10ml', (SELECT id FROM categorias WHERE nombre = 'Champú y Acondicionador' LIMIT 1), 'UNIDAD', 12, 10.80, 0.90, 1.20, 20, 8, TRUE),
('Pasta Dental Colgate 75ml', (SELECT id FROM categorias WHERE nombre = 'Cuidado Bucal' LIMIT 1), 'UNIDAD', 12, 30.00, 2.50, 3.50, 10, 4, TRUE),
('Cepillo Dental Clásico', (SELECT id FROM categorias WHERE nombre = 'Cuidado Bucal' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.50, 10, 4, TRUE),
('Toallas Higiénicas Nosotras x10', (SELECT id FROM categorias WHERE nombre = 'Pañales y Toallas Higiénicas' LIMIT 1), 'PAQUETE', 12, 36.00, 3.00, 4.50, 8, 4, TRUE),
('Pañal Huggies Unidad', (SELECT id FROM categorias WHERE nombre = 'Pañales y Toallas Higiénicas' LIMIT 1), 'UNIDAD', 20, 20.00, 1.00, 1.50, 20, 8, TRUE),

-- Útiles Escolares
('Cuaderno A4 Rayado', (SELECT id FROM categorias WHERE nombre = 'Cuadernos y Blocks' LIMIT 1), 'UNIDAD', 10, 30.00, 3.00, 4.50, 10, 4, TRUE),
('Cuaderno A4 Cuadriculado', (SELECT id FROM categorias WHERE nombre = 'Cuadernos y Blocks' LIMIT 1), 'UNIDAD', 10, 30.00, 3.00, 4.50, 10, 4, TRUE),
('Lapicero Azul Faber-Castell', (SELECT id FROM categorias WHERE nombre = 'Lapiceros, Lápices y Colores' LIMIT 1), 'UNIDAD', 12, 9.60, 0.80, 1.50, 15, 5, TRUE),
('Lapicero Negro Faber-Castell', (SELECT id FROM categorias WHERE nombre = 'Lapiceros, Lápices y Colores' LIMIT 1), 'UNIDAD', 12, 9.60, 0.80, 1.50, 15, 5, TRUE),
('Lápiz 2B Faber-Castell', (SELECT id FROM categorias WHERE nombre = 'Lapiceros, Lápices y Colores' LIMIT 1), 'UNIDAD', 12, 8.40, 0.70, 1.20, 15, 5, TRUE),
('Caja de Colores x12', (SELECT id FROM categorias WHERE nombre = 'Lapiceros, Lápices y Colores' LIMIT 1), 'CAJA', 12, 48.00, 4.00, 6.00, 8, 3, TRUE),
('Goma en Barra Artesco', (SELECT id FROM categorias WHERE nombre = 'Papelería y Manualidades' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.50, 10, 4, TRUE),
('Cinta Adhesiva', (SELECT id FROM categorias WHERE nombre = 'Papelería y Manualidades' LIMIT 1), 'UNIDAD', 12, 18.00, 1.50, 2.50, 10, 4, TRUE),
('Cartulina Blanca Pliego', (SELECT id FROM categorias WHERE nombre = 'Papelería y Manualidades' LIMIT 1), 'UNIDAD', 25, 12.50, 0.50, 1.00, 25, 8, TRUE),

-- Bazar y Descartables
('Vasos Descartables Paquete x50', (SELECT id FROM categorias WHERE nombre = 'Descartables y Bolsas' LIMIT 1), 'PAQUETE', 10, 25.00, 2.50, 3.50, 10, 4, TRUE),
('Bolsas Descartables Paquete x100', (SELECT id FROM categorias WHERE nombre = 'Descartables y Bolsas' LIMIT 1), 'PAQUETE', 10, 20.00, 2.00, 3.00, 10, 4, TRUE),
('Pilas AA Par', (SELECT id FROM categorias WHERE nombre = 'Ferretería y Hogar' LIMIT 1), 'PAQUETE', 12, 24.00, 2.00, 3.00, 12, 4, TRUE),
('Encendedor Clásico', (SELECT id FROM categorias WHERE nombre = 'Ferretería y Hogar' LIMIT 1), 'UNIDAD', 25, 20.00, 0.80, 1.50, 15, 5, TRUE);

SELECT * FROM proveedores;
SELECT * FROM usuarios;
SELECT * FROM ventas;
SELECT * FROM proveedores;