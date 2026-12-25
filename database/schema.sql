CREATE DATABASE IF NOT EXISTS `db_agendaRueca` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `db_agendaRueca`;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `hilado_compra`;
DROP TABLE IF EXISTS `consulta`;
DROP TABLE IF EXISTS `cliente`;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE IF NOT EXISTS `cliente` (
  `PK_CLIENTE` INT NOT NULL AUTO_INCREMENT,
  `clave_cliente` VARCHAR(260) NOT NULL,
  `nombre` VARCHAR(120) NOT NULL,
  `contacto` VARCHAR(120) DEFAULT NULL,
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`PK_CLIENTE`),
  UNIQUE KEY `UQ_CLIENTE_CLAVE` (`clave_cliente`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `consulta` (
  `PK_CONSULTA` INT NOT NULL AUTO_INCREMENT,
  `FK_CLIENTE` INT DEFAULT NULL,
  `nombre` VARCHAR(120) NOT NULL,
  `contacto` VARCHAR(120) DEFAULT NULL,
  `nota` TEXT NULL,
  `fecha` DATE NOT NULL,
  `estado` ENUM('interested', 'bought', 'finished', 'archived') NOT NULL DEFAULT 'interested',
  `hilado_interes` VARCHAR(200) DEFAULT NULL,
  `observacion_cierre` TEXT NULL,
  `fecha_contacto` DATE DEFAULT NULL,
  `automatico` TINYINT(1) NOT NULL DEFAULT 0,
  `FK_CONSULTA_PADRE` INT DEFAULT NULL,
  `numero_remito` VARCHAR(40) DEFAULT NULL,
  `codigo_postal` VARCHAR(20) DEFAULT NULL,
  `provincia` VARCHAR(100) DEFAULT NULL,
  `costo_envio` DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  `fecha_creacion` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`PK_CONSULTA`),
  KEY `IDX_CONSULTA_FECHA` (`fecha`),
  KEY `IDX_CONSULTA_ESTADO` (`estado`),
  KEY `IDX_CONSULTA_CLIENTE` (`FK_CLIENTE`),
  KEY `IDX_CONSULTA_PADRE` (`FK_CONSULTA_PADRE`),
  CONSTRAINT `FK_CONSULTA_CLIENTE` FOREIGN KEY (`FK_CLIENTE`) REFERENCES `cliente` (`PK_CLIENTE`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `FK_CONSULTA_PADRE_CONSULTA` FOREIGN KEY (`FK_CONSULTA_PADRE`) REFERENCES `consulta` (`PK_CONSULTA`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `hilado_compra` (
  `PK_HILADO_COMPRA` INT NOT NULL AUTO_INCREMENT,
  `FK_CONSULTA` INT NOT NULL,
  `descripcion` VARCHAR(300) DEFAULT NULL,
  `color` VARCHAR(100) DEFAULT NULL,
  `peso_solicitado` DECIMAL(10, 3) DEFAULT NULL,
  `peso_real` DECIMAL(10, 3) DEFAULT NULL,
  `precio_por_kg` DECIMAL(10, 2) DEFAULT NULL,
  `orden` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`PK_HILADO_COMPRA`),
  KEY `IDX_HILADO_CONSULTA` (`FK_CONSULTA`),
  CONSTRAINT `FK_HILADO_CONSULTA` FOREIGN KEY (`FK_CONSULTA`) REFERENCES `consulta` (`PK_CONSULTA`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `tarifa_envio` (
  `PK_TARIFA_ENVIO` INT NOT NULL AUTO_INCREMENT,
  `provincia` VARCHAR(100) NOT NULL,
  `costo_base` DECIMAL(10, 2) NOT NULL,
  `costo_por_kg` DECIMAL(10, 2) NOT NULL,
  `demora_estimada` VARCHAR(60) DEFAULT NULL,
  PRIMARY KEY (`PK_TARIFA_ENVIO`),
  UNIQUE KEY `UQ_TARIFA_PROVINCIA` (`provincia`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `tarifa_envio` (`provincia`, `costo_base`, `costo_por_kg`, `demora_estimada`) VALUES
  ('Ciudad Autónoma de Buenos Aires', 1800.00, 350.00, '1 a 2 días'),
  ('Buenos Aires', 2200.00, 400.00, '2 a 3 días'),
  ('Catamarca', 3400.00, 620.00, '4 a 6 días'),
  ('Chaco', 3100.00, 580.00, '3 a 5 días'),
  ('Chubut', 4200.00, 750.00, '5 a 7 días'),
  ('Córdoba', 2700.00, 480.00, '2 a 4 días'),
  ('Corrientes', 3200.00, 600.00, '3 a 5 días'),
  ('Entre Ríos', 2600.00, 470.00, '2 a 4 días'),
  ('Formosa', 3400.00, 640.00, '4 a 6 días'),
  ('Jujuy', 3800.00, 700.00, '5 a 7 días'),
  ('La Pampa', 3000.00, 550.00, '3 a 5 días'),
  ('La Rioja', 3500.00, 650.00, '4 a 6 días'),
  ('Mendoza', 3100.00, 560.00, '3 a 5 días'),
  ('Misiones', 3300.00, 610.00, '4 a 6 días'),
  ('Neuquén', 3800.00, 690.00, '5 a 7 días'),
  ('Río Negro', 3600.00, 660.00, '4 a 6 días'),
  ('Salta', 3500.00, 640.00, '4 a 6 días'),
  ('San Juan', 3200.00, 580.00, '3 a 5 días'),
  ('San Luis', 3000.00, 540.00, '3 a 5 días'),
  ('Santa Cruz', 4800.00, 850.00, '6 a 8 días'),
  ('Santa Fe', 2600.00, 470.00, '2 a 4 días'),
  ('Santiago del Estero', 3300.00, 600.00, '4 a 6 días'),
  ('Tierra del Fuego', 5200.00, 920.00, '7 a 10 días'),
  ('Tucumán', 3000.00, 550.00, '3 a 5 días');
