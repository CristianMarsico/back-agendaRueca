const { query, transaction } = require('../../config/db');
const { normalizeText } = require('./envioService');

const ESTADOS = ['interested', 'bought', 'finished', 'archived'];

function clientKey(nombre, contacto) {
  const name = normalizeText(nombre).trim();
  const contact = normalizeText(contacto).trim();
  return contact ? `${name}|${contact}` : name;
}

function numericId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function cleanDecimal(value) {
  const raw = String(value ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(raw) ? raw : null;
}

function cleanDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) ? String(value) : null;
}

function mapPurchaseRow(row) {
  return {
    description: row.descripcion ?? '',
    color: row.color ?? '',
    requestedWeight: row.peso_solicitado === null ? '' : String(row.peso_solicitado),
    actualWeight: row.peso_real === null ? '' : String(row.peso_real),
    pricePerKg: row.precio_por_kg === null ? '' : String(row.precio_por_kg)
  };
}

function mapConsultaRow(row, purchaseItems = []) {
  return {
    id: Number(row.PK_CONSULTA),
    clientId: row.FK_CLIENTE ? Number(row.FK_CLIENTE) : '',
    name: row.nombre,
    contact: row.contacto || '',
    text: row.nota || '',
    date: row.fecha,
    status: row.estado,
    interestYarn: row.hilado_interes || '',
    purchaseItems,
    closingNote: row.observacion_cierre || '',
    contactDate: row.fecha_contacto || null,
    autoScheduled: Boolean(row.automatico),
    followUpOf: row.FK_CONSULTA_PADRE ? Number(row.FK_CONSULTA_PADRE) : null,
    remitoNumber: row.numero_remito || '',
    codigoPostal: row.codigo_postal || '',
    provincia: row.provincia || '',
    costoEnvio: Number(row.costo_envio || 0),
    createdAt: row.fecha_creacion ? new Date(String(row.fecha_creacion).replace(' ', 'T')).toISOString() : new Date().toISOString()
  };
}

async function getPurchaseItemsByConsulta(ids = []) {
  if (!ids.length) return new Map();
  const placeholders = ids.map(() => '?').join(', ');
  const rows = await query(
    `SELECT \`PK_HILADO_COMPRA\`, \`FK_CONSULTA\`, \`descripcion\`, \`color\`,
            \`peso_solicitado\`, \`peso_real\`, \`precio_por_kg\`, \`orden\`
     FROM \`hilado_compra\`
     WHERE \`FK_CONSULTA\` IN (${placeholders})
     ORDER BY \`orden\`, \`PK_HILADO_COMPRA\``,
    ids
  );
  const grouped = new Map();
  for (const row of rows) {
    if (!grouped.has(row.FK_CONSULTA)) grouped.set(row.FK_CONSULTA, []);
    grouped.get(row.FK_CONSULTA).push(mapPurchaseRow(row));
  }
  return grouped;
}

async function getAllConsultas(filtros = {}) {
  const conditions = [];
  const params = [];
  if (filtros.fecha) {
    conditions.push('`fecha` = ?');
    params.push(filtros.fecha);
  }
  if (filtros.estado) {
    conditions.push('`estado` = ?');
    params.push(filtros.estado);
  }
  if (filtros.desde) {
    conditions.push('`fecha` >= ?');
    params.push(filtros.desde);
  }
  if (filtros.hasta) {
    conditions.push('`fecha` <= ?');
    params.push(filtros.hasta);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await query(
    `SELECT * FROM \`consulta\` ${where} ORDER BY \`fecha_creacion\`, \`PK_CONSULTA\``,
    params
  );
  const items = await getPurchaseItemsByConsulta(rows.map((r) => r.PK_CONSULTA));
  return rows.map((row) => mapConsultaRow(row, items.get(row.PK_CONSULTA) || []));
}

async function getConsultaById(id) {
  const pk = numericId(id);
  if (!pk) return null;
  const rows = await query('SELECT * FROM `consulta` WHERE `PK_CONSULTA` = ? LIMIT 1', [pk]);
  if (!rows.length) return null;
  const items = await getPurchaseItemsByConsulta([pk]);
  return mapConsultaRow(rows[0], items.get(pk) || []);
}

async function getAllClientes() {
  return query('SELECT `PK_CLIENTE`, `clave_cliente`, `nombre`, `contacto`, `fecha_creacion` FROM `cliente` ORDER BY `nombre`');
}

async function upsertCliente(conn, { id, nombre, contacto }) {
  const clave = clientKey(nombre, contacto);
  const pk = numericId(id);
  const byKey = await conn.query('SELECT `PK_CLIENTE` FROM `cliente` WHERE `clave_cliente` = ? LIMIT 1', [clave]);
  if (byKey[0].length) {
    const clienteId = Number(byKey[0][0].PK_CLIENTE);
    await conn.query('UPDATE `cliente` SET `nombre` = ?, `contacto` = ? WHERE `PK_CLIENTE` = ?', [nombre, contacto || null, clienteId]);
    return clienteId;
  }
  if (pk) {
    const exists = await conn.query('SELECT `PK_CLIENTE` FROM `cliente` WHERE `PK_CLIENTE` = ? LIMIT 1', [pk]);
    if (exists[0].length) {
      await conn.query('UPDATE `cliente` SET `clave_cliente` = ?, `nombre` = ?, `contacto` = ? WHERE `PK_CLIENTE` = ?', [clave, nombre, contacto || null, pk]);
      return pk;
    }
    const [result] = await conn.query(
      'INSERT INTO `cliente` (`PK_CLIENTE`, `clave_cliente`, `nombre`, `contacto`) VALUES (?, ?, ?, ?)',
      [pk, clave, nombre, contacto || null]
    );
    return Number(result.insertId);
  }
  const [result] = await conn.query(
    'INSERT INTO `cliente` (`clave_cliente`, `nombre`, `contacto`) VALUES (?, ?, ?)',
    [clave, nombre, contacto || null]
  );
  return Number(result.insertId);
}

async function saveConsulta(data) {
  const nombre = String(data.name ?? '').trim();
  const fecha = cleanDate(data.date);
  const estado = ESTADOS.includes(data.status) ? data.status : 'interested';

  if (!nombre || !fecha) {
    const error = new Error('El nombre del cliente y la fecha son obligatorios');
    error.status = 400;
    throw error;
  }

  const requestedId = numericId(data.id);
  const contacto = String(data.contact ?? '').trim() || null;
  const clienteId = numericId(data.clientId);
  const padreId = numericId(data.followUpOf);
  const costoEnvio = Number(data.costoEnvio);
  const costo = Number.isFinite(costoEnvio) && costoEnvio >= 0 ? Math.round(costoEnvio * 100) / 100 : 0;
  const purchaseItems = Array.isArray(data.purchaseItems) ? data.purchaseItems : [];

  return transaction(async (conn) => {
    const exists = requestedId
      ? await conn.query('SELECT `PK_CONSULTA` FROM `consulta` WHERE `PK_CONSULTA` = ? LIMIT 1', [requestedId])
      : [[]];
    const id = exists[0].length ? requestedId : null;

    const resolvedClienteId = await upsertCliente(conn, { id: clienteId, nombre, contacto });

    let resolvedParent = null;
    if (padreId) {
      const parent = await conn.query('SELECT `PK_CONSULTA` FROM `consulta` WHERE `PK_CONSULTA` = ? LIMIT 1', [padreId]);
      if (parent[0].length) resolvedParent = padreId;
    }

    const values = [
      nombre, contacto, String(data.text ?? ''), fecha, estado,
      String(data.interestYarn ?? ''), String(data.closingNote ?? ''),
      cleanDate(data.contactDate), data.autoScheduled ? 1 : 0,
      resolvedParent, String(data.remitoNumber ?? '') || null,
      String(data.codigoPostal ?? '').trim() || null,
      String(data.provincia ?? '').trim() || null,
      costo,
      resolvedClienteId
    ];

    let consultaId;
    if (id) {
      await conn.query(
        `UPDATE \`consulta\` SET
          \`nombre\` = ?, \`contacto\` = ?, \`nota\` = ?, \`fecha\` = ?, \`estado\` = ?,
          \`hilado_interes\` = ?, \`observacion_cierre\` = ?, \`fecha_contacto\` = ?,
          \`automatico\` = ?, \`FK_CONSULTA_PADRE\` = ?, \`numero_remito\` = ?,
          \`codigo_postal\` = ?, \`provincia\` = ?, \`costo_envio\` = ?, \`FK_CLIENTE\` = ?
         WHERE \`PK_CONSULTA\` = ?`,
        [...values, id]
      );
      consultaId = id;
    } else {
      const createdAt = /^\d{4}-\d{2}-\d{2}T/.test(String(data.createdAt || ''))
        ? String(data.createdAt).slice(0, 19).replace('T', ' ')
        : undefined;
      const [result] = await conn.query(
        `INSERT INTO \`consulta\` (
          \`nombre\`, \`contacto\`, \`nota\`, \`fecha\`, \`estado\`,
          \`hilado_interes\`, \`observacion_cierre\`, \`fecha_contacto\`, \`automatico\`,
          \`FK_CONSULTA_PADRE\`, \`numero_remito\`, \`codigo_postal\`, \`provincia\`,
          \`costo_envio\`, \`FK_CLIENTE\`, \`fecha_creacion\`
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
        [...values, createdAt || null]
      );
      consultaId = Number(result.insertId);
    }

    await conn.query('DELETE FROM `hilado_compra` WHERE `FK_CONSULTA` = ?', [consultaId]);
    for (let index = 0; index < purchaseItems.length; index++) {
      const row = purchaseItems[index] || {};
      await conn.query(
        `INSERT INTO \`hilado_compra\` (
          \`FK_CONSULTA\`, \`descripcion\`, \`color\`,
          \`peso_solicitado\`, \`peso_real\`, \`precio_por_kg\`, \`orden\`
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          consultaId,
          String(row.description ?? ''), String(row.color ?? ''),
          cleanDecimal(row.requestedWeight), cleanDecimal(row.actualWeight),
          cleanDecimal(row.pricePerKg), index
        ]
      );
    }

    return consultaId;
  });
}

async function deleteConsulta(id) {
  const pk = numericId(id);
  if (!pk) {
    const error = new Error('Consulta no encontrada');
    error.status = 404;
    throw error;
  }
  const result = await query('DELETE FROM `consulta` WHERE `PK_CONSULTA` = ?', [pk]);
  if (!result.affectedRows) {
    const error = new Error('Consulta no encontrada');
    error.status = 404;
    throw error;
  }
  return { id: pk };
}

module.exports = {
  ESTADOS,
  clientKey,
  numericId,
  cleanDecimal,
  cleanDate,
  getAllConsultas,
  getConsultaById,
  getAllClientes,
  upsertCliente,
  saveConsulta,
  deleteConsulta
};
