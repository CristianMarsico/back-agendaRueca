const { query } = require('../../config/db');
const { cleanDecimal, numericId } = require('./normalizacion');

function mapProductoRow(row) {
  return {
    id: Number(row.PK_PRODUCTO),
    tipo: row.tipo,
    descripcion: row.descripcion,
    color: row.color || '',
    pesoDisponibleKg: Number(row.peso_disponible_kg || 0),
    precioPorKg: Number(row.precio_por_kg || 0),
    observaciones: row.observaciones || '',
    fechaCreacion: row.fecha_creacion ? new Date(String(row.fecha_creacion).replace(' ', 'T')).toISOString() : new Date().toISOString()
  };
}

function validarProducto(body) {
  const tipo = String(body.tipo ?? '').trim();
  const descripcion = String(body.descripcion ?? '').trim();
  if (!tipo || !descripcion) {
    const error = new Error('El tipo y la descripción del hilado son obligatorios');
    error.status = 400;
    throw error;
  }
  const color = String(body.color ?? '').trim() || null;
  const peso = cleanDecimal(body.pesoDisponibleKg ?? '0');
  const precio = cleanDecimal(body.precioPorKg ?? '0');
  if (peso === null || precio === null) {
    const error = new Error('El peso disponible y el precio por kg deben ser números válidos');
    error.status = 400;
    throw error;
  }
  return { tipo, descripcion, color, peso, precio, observaciones: String(body.observaciones ?? '').trim() || null };
}

async function getAllProductos() {
  const rows = await query('SELECT * FROM `producto` ORDER BY `tipo`, `descripcion`');
  return rows.map(mapProductoRow);
}

async function getProductoById(id) {
  const pk = numericId(id);
  if (!pk) return null;
  const rows = await query('SELECT * FROM `producto` WHERE `PK_PRODUCTO` = ? LIMIT 1', [pk]);
  return rows.length ? mapProductoRow(rows[0]) : null;
}

async function crearProducto(body) {
  const datos = validarProducto(body);
  const result = await query(
    `INSERT INTO \`producto\` (\`tipo\`, \`descripcion\`, \`color\`, \`peso_disponible_kg\`, \`precio_por_kg\`, \`observaciones\`)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [datos.tipo, datos.descripcion, datos.color, datos.peso, datos.precio, datos.observaciones]
  );
  return getProductoById(result.insertId);
}

async function actualizarProducto(id, body) {
  const pk = numericId(id);
  if (!pk) return null;
  const existing = await getProductoById(pk);
  if (!existing) return null;
  const datos = validarProducto({ ...existing, ...body });
  await query(
    `UPDATE \`producto\` SET \`tipo\` = ?, \`descripcion\` = ?, \`color\` = ?,
            \`peso_disponible_kg\` = ?, \`precio_por_kg\` = ?, \`observaciones\` = ?
     WHERE \`PK_PRODUCTO\` = ?`,
    [datos.tipo, datos.descripcion, datos.color, datos.peso, datos.precio, datos.observaciones, pk]
  );
  return getProductoById(pk);
}

async function eliminarProducto(id) {
  const pk = numericId(id);
  if (!pk) return null;
  const result = await query('DELETE FROM `producto` WHERE `PK_PRODUCTO` = ?', [pk]);
  return result.affectedRows > 0 ? { id: pk } : null;
}

module.exports = { getAllProductos, getProductoById, crearProducto, actualizarProducto, eliminarProducto };
