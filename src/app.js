const express = require('express');
const cors = require('cors');
const path = require('path');
const { pool } = require('../config/db');

const consultasRoutes = require('./routes/consultas');
const clientesRoutes = require('./routes/clientes');
const presupuestosRoutes = require('./routes/presupuestos');
const respaldoRoutes = require('./routes/respaldo');
const productosRoutes = require('./routes/productos');

const app = express();

const origenes = (process.env.FRONTEND_ORIGINS || '*').split(',').map((s) => s.trim()).filter(Boolean);
const corsOptions = {
  origin(origin, callback) {
    if (!origin || origenes.includes('*') || origenes.includes(origin)) return callback(null, true);
    return callback(new Error('Origen no permitido por CORS'));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: !origenes.includes('*')
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '5mb' }));

app.get('/api/salud', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ estado: 'ok', base_de_datos: 'conectada' });
  } catch (error) {
    next(error);
  }
});

app.use('/api/consultas', consultasRoutes);
app.use('/api/clientes', clientesRoutes);
app.use('/api/presupuestos', presupuestosRoutes);
app.use('/api/respaldo', respaldoRoutes);
app.use('/api/productos', productosRoutes);

app.use('/api', (req, res) => res.status(404).json({ error: 'Endpoint no encontrado' }));

const frontendPath = path.join(__dirname, '..', '..', 'frontend');
app.use(express.static(frontendPath));

app.use((error, req, res, next) => {
  const erroresDatos = {
    ER_NO_REFERENCED_ROW_2: 'La nota contiene un cliente o hilado que ya no existe. Actualizá los datos y volvé a guardar.',
    ER_ROW_IS_REFERENCED_2: 'No se puede eliminar el registro porque todavía está siendo utilizado.',
    ER_BAD_FIELD_ERROR: 'La base de datos no está actualizada. Ejecutá la inicialización de la base de datos.'
  };
  const status = error.status
    || (error.code === 'ER_DUP_ENTRY' ? 409
      : Object.prototype.hasOwnProperty.call(erroresDatos, error.code) ? 400
        : error.code === 'ER_NO_SUCH_TABLE' ? 503 : 500);
  if (status >= 500) console.error('[API]', error.message);
  res.status(status).json({ error: status >= 500 ? 'Error interno del servidor' : (erroresDatos[error.code] || error.message) });
});

module.exports = app;
