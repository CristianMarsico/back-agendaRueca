const { query, transaction } = require('../../config/db');
const {
  ESTADOS, normalizarClaves, normalizarEstado, clientKey, numericId, cleanDecimal, cleanDate
} = require('./normalizacion');

function mapFilaCompraRow(row) {
  return {
    productoId: row.FK_PRODUCTO ? Number(row.FK_PRODUCTO) : '',
    descripcion: row.descripcion ?? '',
    color: row.color ?? '',
    pesoSolicitado: row.peso_solicitado === null ? '' : String(row.peso_solicitado),
    pesoReal: row.peso_real === null ? '' : String(row.peso_real),
    precioPorKg: row.precio_por_kg === null ? '' : String(row.precio_por_kg),
    pesoDescontadoKg: row.peso_descontado_kg === null ? '' : String(row.peso_descontado_kg)
  };
}

function mapConsultaRow(row, filasCompra = []) {
  return {
    id: Number(row.PK_CONSULTA),
    clienteId: row.FK_CLIENTE ? Number(row.FK_CLIENTE) : '',
    nombre: row.nombre,
    contacto: row.contacto || '',
    nota: row.nota || '',
    fecha: row.fecha,
    estado: normalizarEstado(row.estado),
    hiladoInteres: row.hilado_interes || '',
    productoId: row.FK_PRODUCTO ? Number(row.FK_PRODUCTO) : '',
    filasCompra,
    observacionCierre: row.observacion_cierre || '',
    agendadoAutomatico: Boolean(row.automatico),
    seguimientoDe: row.FK_CONSULTA_PADRE ? Number(row.FK_CONSULTA_PADRE) : null,
    numeroPresupuesto: row.numero_presupuesto || row.numero_remito || '',
    codigoPostal: row.codigo_postal || '',
    provincia: row.provincia || '',
    costoEnvio: Number(row.costo_envio || 0),
    pesoTotalKg: row.peso_total_kg === null ? null : Number(row.peso_total_kg),
    fechaCreacion: row.fecha_creacion ? new Date(String(row.fecha_creacion).replace(' ', 'T')).toISOString() : new Date().toISOString()
  };
}

async function getFilasCompraByConsulta(ids = []) {
  if (!ids.length) return new Map();
  const placeholders = ids.map(() => '?').join(', ');
  const rows = await query(
    `SELECT \`PK_HILADO_COMPRA\`, \`FK_CONSULTA\`, \`FK_PRODUCTO\`, \`descripcion\`, \`color\`,
            \`peso_solicitado\`, \`peso_real\`, \`precio_por_kg\`, \`peso_descontado_kg\`, \`orden\`
     FROM \`hilado_compra\`
     WHERE \`FK_CONSULTA\` IN (${placeholders})
     ORDER BY \`orden\`, \`PK_HILADO_COMPRA\``,
    ids
  );
  const grouped = new Map();
  for (const row of rows) {
    if (!grouped.has(row.FK_CONSULTA)) grouped.set(row.FK_CONSULTA, []);
    grouped.get(row.FK_CONSULTA).push(mapFilaCompraRow(row));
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
    params.push(normalizarEstado(filtros.estado));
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
  const items = await getFilasCompraByConsulta(rows.map((r) => r.PK_CONSULTA));
  return rows.map((row) => mapConsultaRow(row, items.get(row.PK_CONSULTA) || []));
}

async function getConsultaById(id) {
  const pk = numericId(id);
  if (!pk) return null;
  const rows = await query('SELECT * FROM `consulta` WHERE `PK_CONSULTA` = ? LIMIT 1', [pk]);
  if (!rows.length) return null;
  const items = await getFilasCompraByConsulta([pk]);
  return mapConsultaRow(rows[0], items.get(pk) || []);
}

async function getAllClientes() {
  const rows = await query('SELECT * FROM `cliente` ORDER BY `nombre`');
  return rows.map((row) => ({
    id: Number(row.PK_CLIENTE),
    claveCliente: row.clave_cliente,
    nombre: row.nombre,
    contacto: row.contacto || '',
    fechaCreacion: row.fecha_creacion ? new Date(String(row.fecha_creacion).replace(' ', 'T')).toISOString() : new Date().toISOString()
  }));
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
  }
  const [result] = await conn.query(
    'INSERT INTO `cliente` (`clave_cliente`, `nombre`, `contacto`) VALUES (?, ?, ?)',
    [clave, nombre, contacto || null]
  );
  return Number(result.insertId);
}

async function saveConsulta(raw) {
  const data = normalizarClaves(raw);
  const nombre = String(data.nombre ?? '').trim();
  const fecha = cleanDate(data.fecha);
  const estado = normalizarEstado(data.estado);

  if (!nombre || !fecha) {
    const error = new Error('El nombre del cliente y la fecha son obligatorios');
    error.status = 400;
    throw error;
  }

  const requestedId = numericId(data.id);
  const contacto = String(data.contacto ?? '').trim() || null;
  const clienteId = numericId(data.clienteId);
  const padreId = numericId(data.seguimientoDe);
  const productoId = numericId(data.productoId);
  const costoEnvio = Number(data.costoEnvio);
  if (data.costoEnvio !== '' && data.costoEnvio !== null && data.costoEnvio !== undefined && (!Number.isFinite(costoEnvio) || costoEnvio < 0)) {
    const error = new Error('El costo de envío no es válido');
    error.status = 400;
    throw error;
  }
  const costo = Number.isFinite(costoEnvio) && costoEnvio >= 0 ? Math.round(costoEnvio * 100) / 100 : 0;
  const filasCompra = Array.isArray(data.filasCompra) ? data.filasCompra.map((fila) => {
    const item = normalizarClaves(fila || {});
    const valores = {
      productoId: numericId(item.productoId),
      descripcion: String(item.descripcion ?? '').trim(),
      color: String(item.color ?? '').trim(),
      pesoSolicitado: cleanDecimal(item.pesoSolicitado),
      pesoReal: cleanDecimal(item.pesoReal),
      precioPorKg: cleanDecimal(item.precioPorKg)
    };
    for (const [campo, original] of [['peso solicitado', item.pesoSolicitado], ['peso real', item.pesoReal], ['precio por kg', item.precioPorKg]]) {
      if (String(original ?? '').trim() && valores[campo === 'peso solicitado' ? 'pesoSolicitado' : campo === 'peso real' ? 'pesoReal' : 'precioPorKg'] === null) {
        const error = new Error(`El ${campo} del hilado no es válido`);
        error.status = 400;
        throw error;
      }
    }
    return valores;
  }) : [];
  const pesoTotal = data.pesoTotalKg === '' || data.pesoTotalKg === null || data.pesoTotalKg === undefined
    ? null
    : cleanDecimal(data.pesoTotalKg);
  if (data.pesoTotalKg !== '' && data.pesoTotalKg !== null && data.pesoTotalKg !== undefined && pesoTotal === null) {
    const error = new Error('El peso total del envío no es válido');
    error.status = 400;
    throw error;
  }

  return transaction(async (conn) => {
    const exists = requestedId
      ? await conn.query('SELECT `PK_CONSULTA`, `estado`, `FK_CLIENTE` FROM `consulta` WHERE `PK_CONSULTA` = ? LIMIT 1', [requestedId])
      : [[]];
    const id = exists[0].length ? requestedId : null;

    const previousState = id ? String(exists[0][0].estado) : null;
    const previousRows = id
      ? (await conn.query('SELECT `FK_PRODUCTO`, `peso_descontado_kg` FROM `hilado_compra` WHERE `FK_CONSULTA` = ?', [id]))[0]
      : [];

    const productoIdsCompra = [...new Set(filasCompra.map((fila) => fila.productoId).filter(Boolean))];
    if (productoIdsCompra.length) {
      const placeholders = productoIdsCompra.map(() => '?').join(', ');
      const productosExistentes = await conn.query(
        `SELECT \`PK_PRODUCTO\` FROM \`producto\` WHERE \`PK_PRODUCTO\` IN (${placeholders})`,
        productoIdsCompra
      );
      const existentes = new Set(productosExistentes[0].map((producto) => Number(producto.PK_PRODUCTO)));
      const faltante = productoIdsCompra.find((productoId) => !existentes.has(Number(productoId)));
      if (faltante) {
        const error = new Error('El hilado seleccionado ya no existe en el stock. Actualizá la lista de hilados y volvé a guardarlo.');
        error.status = 400;
        throw error;
      }
    }

    // A finalized order owns the stock deduction recorded on its purchase rows.
    // Restore it before applying the edited final order so changes use a delta.
    if (previousState === 'finalizado') {
      for (const row of previousRows) {
        const productoIdAnterior = numericId(row.FK_PRODUCTO);
        const descontado = Number(row.peso_descontado_kg);
        if (productoIdAnterior && Number.isFinite(descontado) && descontado > 0) {
          await conn.query(
            'UPDATE `producto` SET `peso_disponible_kg` = `peso_disponible_kg` + ? WHERE `PK_PRODUCTO` = ?',
            [descontado, productoIdAnterior]
          );
        }
      }
    }

    if (estado === 'finalizado') {
      for (const fila of filasCompra) {
        if (!fila.productoId) continue;
        const pesoReal = fila.pesoReal === null ? null : Number(fila.pesoReal);
        if (!Number.isFinite(pesoReal) || pesoReal <= 0) {
          const error = new Error(`El hilado "${fila.descripcion || 'seleccionado'}" necesita un peso real mayor a cero para finalizar el pedido`);
          error.status = 400;
          throw error;
        }
        const productos = await conn.query(
          'SELECT `tipo`, `descripcion`, `peso_disponible_kg` FROM `producto` WHERE `PK_PRODUCTO` = ? FOR UPDATE',
          [fila.productoId]
        );
        if (!productos[0].length) {
          const error = new Error('Uno de los hilados seleccionados ya no existe en el stock');
          error.status = 400;
          throw error;
        }
        const producto = productos[0][0];
        const disponible = Number(producto.peso_disponible_kg || 0);
        if (disponible < pesoReal) {
          const error = new Error(`Stock insuficiente para ${producto.tipo} · ${producto.descripcion}: disponible ${disponible.toFixed(3)} kg, solicitado ${pesoReal.toFixed(3)} kg`);
          error.status = 400;
          throw error;
        }
        await conn.query(
          'UPDATE `producto` SET `peso_disponible_kg` = `peso_disponible_kg` - ? WHERE `PK_PRODUCTO` = ?',
          [pesoReal, fila.productoId]
        );
        fila.pesoDescontadoKg = pesoReal;
      }
    } else {
      for (const fila of filasCompra) fila.pesoDescontadoKg = null;
    }

    const clienteAnterior = id ? numericId(exists[0][0].FK_CLIENTE) : null;
    const clienteSolicitado = clienteId
      ? (await conn.query('SELECT `PK_CLIENTE` FROM `cliente` WHERE `PK_CLIENTE` = ? LIMIT 1', [clienteId]))[0].length
        ? clienteId
        : null
      : null;
    const resolvedClienteId = estado === 'finalizado'
      ? await upsertCliente(conn, { id: clienteSolicitado || clienteAnterior, nombre, contacto })
      : (clienteSolicitado || clienteAnterior);

    let resolvedParent = null;
    if (padreId) {
      const parent = await conn.query('SELECT `PK_CONSULTA` FROM `consulta` WHERE `PK_CONSULTA` = ? LIMIT 1', [padreId]);
      if (parent[0].length) resolvedParent = padreId;
    }

    let resolvedProducto = null;
    if (productoId) {
      const producto = await conn.query('SELECT `PK_PRODUCTO` FROM `producto` WHERE `PK_PRODUCTO` = ? LIMIT 1', [productoId]);
      if (producto[0].length) resolvedProducto = productoId;
    }

    const values = [
      nombre, contacto, String(data.nota ?? ''), fecha, estado,
      String(data.hiladoInteres ?? ''), resolvedProducto, String(data.observacionCierre ?? ''),
      data.agendadoAutomatico ? 1 : 0,
      resolvedParent, String(data.numeroPresupuesto ?? '') || null,
      String(data.codigoPostal ?? '').trim() || null,
      String(data.provincia ?? '').trim() || null,
      costo, pesoTotal, resolvedClienteId
    ];

    let consultaId;
    if (id) {
      await conn.query(
        `UPDATE \`consulta\` SET
          \`nombre\` = ?, \`contacto\` = ?, \`nota\` = ?, \`fecha\` = ?, \`estado\` = ?,
          \`hilado_interes\` = ?, \`FK_PRODUCTO\` = ?, \`observacion_cierre\` = ?,
          \`automatico\` = ?, \`FK_CONSULTA_PADRE\` = ?, \`numero_presupuesto\` = ?,
          \`codigo_postal\` = ?, \`provincia\` = ?, \`costo_envio\` = ?, \`peso_total_kg\` = ?, \`FK_CLIENTE\` = ?
         WHERE \`PK_CONSULTA\` = ?`,
        [...values, id]
      );
      consultaId = id;
    } else {
      const creadoEn = /^\d{4}-\d{2}-\d{2}T/.test(String(data.fechaCreacion || ''))
        ? String(data.fechaCreacion).slice(0, 19).replace('T', ' ')
        : undefined;
      const [result] = await conn.query(
        `INSERT INTO \`consulta\` (
          \`nombre\`, \`contacto\`, \`nota\`, \`fecha\`, \`estado\`,
          \`hilado_interes\`, \`FK_PRODUCTO\`, \`observacion_cierre\`, \`automatico\`,
           \`FK_CONSULTA_PADRE\`, \`numero_presupuesto\`, \`codigo_postal\`, \`provincia\`,
          \`costo_envio\`, \`peso_total_kg\`, \`FK_CLIENTE\`, \`fecha_creacion\`
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, COALESCE(?, CURRENT_TIMESTAMP))`,
        [...values, creadoEn || null]
      );
      consultaId = Number(result.insertId);
    }

    await conn.query('DELETE FROM `hilado_compra` WHERE `FK_CONSULTA` = ?', [consultaId]);
    for (let index = 0; index < filasCompra.length; index++) {
      const fila = normalizarClaves(filasCompra[index] || {});
      await conn.query(
        `INSERT INTO \`hilado_compra\` (
          \`FK_CONSULTA\`, \`FK_PRODUCTO\`, \`descripcion\`, \`color\`,
          \`peso_solicitado\`, \`peso_real\`, \`precio_por_kg\`, \`peso_descontado_kg\`, \`orden\`
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          consultaId,
          fila.productoId, String(fila.descripcion ?? ''), String(fila.color ?? ''),
          cleanDecimal(fila.pesoSolicitado), cleanDecimal(fila.pesoReal),
          cleanDecimal(fila.precioPorKg), fila.pesoDescontadoKg, index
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
  normalizarEstado,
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
