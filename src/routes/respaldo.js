const express = require('express');
const { query } = require('../../config/db');
const { getAllClientes, getAllConsultas, saveConsulta, clientKey, numericId } = require('../services/consultasService');
const { getAllProductos } = require('../services/productosService');
const { normalizarClaves, normalizarEstado } = require('../services/normalizacion');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const [clientes, consultas, productos] = await Promise.all([
      getAllClientes(), getAllConsultas(), getAllProductos()
    ]);
    res.json({ version: 4, clientes, consultas, productos });
  } catch (error) {
    next(error);
  }
});

router.post('/importar', async (req, res, next) => {
  try {
    const consultas = Array.isArray(req.body.consultas ?? req.body.notes) ? req.body.consultas ?? req.body.notes : [];
    const clientes = Array.isArray(req.body.clientes ?? req.body.clients) ? req.body.clientes ?? req.body.clients : [];
    const productos = Array.isArray(req.body.productos) ? req.body.productos : [];
    const mapaClientes = new Map();
    const mapaProductos = new Map();
    const mapaConsultas = new Map();
    const idsGuardados = [];

    for (const producto of productos) {
      const p = normalizarClaves(producto);
      if (!p.tipo || !p.descripcion) continue;
      await query(
        `INSERT INTO \`producto\` (\`tipo\`, \`descripcion\`, \`color\`, \`peso_disponible_kg\`, \`precio_por_kg\`, \`observaciones\`)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [String(p.tipo), String(p.descripcion), String(p.color ?? '') || null,
          Number(p.pesoDisponibleKg) || 0, Number(p.precioPorKg) || 0, String(p.observaciones ?? '') || null]
      );
    }

    const productosCreados = await query('SELECT `PK_PRODUCTO`, `tipo`, `descripcion`, `color` FROM `producto` ORDER BY `PK_PRODUCTO`');
    for (const producto of productos) {
      const p = normalizarClaves(producto);
      const viejo = numericId(p.id);
      if (!viejo) continue;
      const coincidencia = productosCreados.find((fila) =>
        fila.tipo === String(p.tipo) && fila.descripcion === String(p.descripcion) && (fila.color || '') === String(p.color ?? '')
      );
      if (coincidencia) mapaProductos.set(viejo, Number(coincidencia.PK_PRODUCTO));
    }

    for (const cliente of clientes) {
      const c = normalizarClaves(cliente);
      const nombre = String(c.nombre ?? '').trim();
      if (!nombre) continue;
      const contacto = String(c.contacto ?? '').trim() || null;
      const clave = clientKey(nombre, contacto);
      await query(
        'INSERT INTO `cliente` (`clave_cliente`, `nombre`, `contacto`) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE `nombre` = VALUES(`nombre`), `contacto` = VALUES(`contacto`)',
        [clave, nombre, contacto]
      );
      const filas = await query('SELECT `PK_CLIENTE` FROM `cliente` WHERE `clave_cliente` = ? LIMIT 1', [clave]);
      if (numericId(c.id) && filas.length) mapaClientes.set(Number(c.id), Number(filas[0].PK_CLIENTE));
    }

    const pendientesPadre = [];
    for (const nota of consultas) {
      const n = normalizarClaves(nota);
      if (!n.nombre || !n.fecha) continue;
      const clienteOriginal = numericId(n.clienteId);
      const productoOriginal = numericId(n.productoId);
      const resultado = await saveConsulta({
        ...n,
        id: undefined,
        estado: normalizarEstado(n.estado),
        clienteId: clienteOriginal ? mapaClientes.get(clienteOriginal) ?? null : null,
        productoId: productoOriginal ? mapaProductos.get(productoOriginal) ?? null : null,
        seguimientoDe: null,
        fechaCreacion: n.fechaCreacion
      });
      if (numericId(n.id)) mapaConsultas.set(Number(n.id), resultado);
      idsGuardados.push(resultado);
      if (numericId(n.seguimientoDe)) pendientesPadre.push([resultado, Number(n.seguimientoDe)]);
    }

    for (const [nuevo, padreOriginal] of pendientesPadre) {
      const padre = mapaConsultas.get(padreOriginal);
      if (padre) await query('UPDATE `consulta` SET `FK_CONSULTA_PADRE` = ? WHERE `PK_CONSULTA` = ?', [padre, nuevo]);
    }

    res.json({ importadas: idsGuardados.length, ids: idsGuardados });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
