const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { config, pool } = require('../config/db');

async function columnaExiste(conn, tabla, columna) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?',
    [tabla, columna]
  );
  return rows.length > 0;
}

async function indiceExiste(conn, tabla, indice) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?',
    [tabla, indice]
  );
  return rows.length > 0;
}

async function restriccionExiste(conn, tabla, nombre) {
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?',
    [tabla, nombre]
  );
  return rows.length > 0;
}

async function migrar(conn) {
  if (await columnaExiste(conn, 'consulta', 'estado')) {
    await conn.query("ALTER TABLE `consulta` MODIFY COLUMN `estado` VARCHAR(40) NOT NULL DEFAULT 'interesado'");
    await conn.query(
      `UPDATE \`consulta\` SET \`estado\` = CASE \`estado\`
        WHEN 'interesado' THEN 'interesado'
        WHEN 'aprobado' THEN 'aprobado'
        WHEN 'finalizado' THEN 'finalizado'
        WHEN 'interested' THEN 'interesado'
        WHEN 'pending' THEN 'interesado'
        WHEN 'bought' THEN 'aprobado'
        WHEN 'compro' THEN 'aprobado'
        WHEN 'finished' THEN 'finalizado'
        WHEN 'done' THEN 'finalizado'
        WHEN 'archived' THEN 'finalizado'
        WHEN 'archivado' THEN 'finalizado'
        WHEN '' THEN 'interesado'
        ELSE 'interesado' END`
    );
    await conn.query(
      "ALTER TABLE `consulta` MODIFY COLUMN `estado` ENUM('interesado', 'aprobado', 'finalizado') NOT NULL DEFAULT 'interesado'"
    );
  }

  if (await columnaExiste(conn, 'consulta', 'fecha_contacto')) {
    await conn.query('ALTER TABLE `consulta` DROP COLUMN `fecha_contacto`');
  }

  if (!(await columnaExiste(conn, 'consulta', 'FK_PRODUCTO'))) {
    await conn.query('ALTER TABLE `consulta` ADD COLUMN `FK_PRODUCTO` INT DEFAULT NULL');
  }
  if (!(await indiceExiste(conn, 'consulta', 'IDX_CONSULTA_PRODUCTO'))) {
    await conn.query('ALTER TABLE `consulta` ADD KEY `IDX_CONSULTA_PRODUCTO` (`FK_PRODUCTO`)');
  }
  if (!(await restriccionExiste(conn, 'consulta', 'FK_CONSULTA_PRODUCTO'))) {
    await conn.query(
      'ALTER TABLE `consulta` ADD CONSTRAINT `FK_CONSULTA_PRODUCTO` FOREIGN KEY (`FK_PRODUCTO`) REFERENCES `producto` (`PK_PRODUCTO`) ON DELETE SET NULL ON UPDATE CASCADE'
    );
  }

  if (!(await columnaExiste(conn, 'consulta', 'peso_total_kg'))) {
    await conn.query('ALTER TABLE `consulta` ADD COLUMN `peso_total_kg` DECIMAL(10, 3) DEFAULT NULL');
  }

  const tieneNumeroRemito = await columnaExiste(conn, 'consulta', 'numero_remito');
  const tieneNumeroPresupuesto = await columnaExiste(conn, 'consulta', 'numero_presupuesto');
  if (tieneNumeroRemito && !tieneNumeroPresupuesto) {
    await conn.query('ALTER TABLE `consulta` CHANGE COLUMN `numero_remito` `numero_presupuesto` VARCHAR(40) DEFAULT NULL');
  } else if (tieneNumeroRemito && tieneNumeroPresupuesto) {
    await conn.query('UPDATE `consulta` SET `numero_presupuesto` = COALESCE(`numero_presupuesto`, `numero_remito`)');
    await conn.query('ALTER TABLE `consulta` DROP COLUMN `numero_remito`');
  } else if (!tieneNumeroPresupuesto) {
    await conn.query('ALTER TABLE `consulta` ADD COLUMN `numero_presupuesto` VARCHAR(40) DEFAULT NULL');
  }

  if (await columnaExiste(conn, 'hilado_compra', 'FK_CONSULTA') && !(await columnaExiste(conn, 'hilado_compra', 'FK_PRODUCTO'))) {
    await conn.query('ALTER TABLE `hilado_compra` ADD COLUMN `FK_PRODUCTO` INT DEFAULT NULL');
    await conn.query('ALTER TABLE `hilado_compra` ADD KEY `IDX_HILADO_PRODUCTO` (`FK_PRODUCTO`)');
  }
  if (!(await columnaExiste(conn, 'hilado_compra', 'peso_descontado_kg'))) {
    await conn.query('ALTER TABLE `hilado_compra` ADD COLUMN `peso_descontado_kg` DECIMAL(10, 3) DEFAULT NULL');
  }
  if (await columnaExiste(conn, 'hilado_compra', 'FK_PRODUCTO') && !(await restriccionExiste(conn, 'hilado_compra', 'FK_HILADO_PRODUCTO'))) {
    await conn.query(
      'ALTER TABLE `hilado_compra` ADD CONSTRAINT `FK_HILADO_PRODUCTO` FOREIGN KEY (`FK_PRODUCTO`) REFERENCES `producto` (`PK_PRODUCTO`) ON DELETE SET NULL ON UPDATE CASCADE'
    );
  }

  await conn.query('DROP TABLE IF EXISTS `tarifa_envio`');
}

async function inicializarBase() {
  const schemaPath = path.join(__dirname, '..', 'database', 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  const statements = sql.split(/;\s*(?:\r?\n|$)/).map((s) => s.trim()).filter(Boolean);

  const bootstrap = await mysql.createConnection({ ...config, database: undefined });
  try {
    const nombre = config.database.replace(/[^a-zA-Z0-9_]/g, '');
    await bootstrap.query(`CREATE DATABASE IF NOT EXISTS \`${nombre}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  } finally {
    await bootstrap.end();
  }

  const connection = await pool.getConnection();
  try {
    for (const statement of statements) {
      await connection.query(statement);
    }
    await migrar(connection);
    console.log('Base de datos inicializada');
  } finally {
    connection.release();
  }
}

if (require.main === module) {
  inicializarBase()
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('Error al inicializar la base de datos:', error.message);
      process.exit(1);
    });
}

module.exports = { inicializarBase };
