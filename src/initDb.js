const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const { config, pool } = require('../config/db');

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
