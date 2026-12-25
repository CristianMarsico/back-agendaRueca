const express = require('express');
const { query, transaction } = require('../../config/db');
const { getAllClientes, clientKey, numericId } = require('../services/consultasService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    res.json(await getAllClientes());
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const nombre = String(req.body.nombre ?? '').trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
    const contacto = String(req.body.contacto ?? '').trim() || null;
    const clave = clientKey(nombre, contacto);
    const id = numericId(req.body.id);
    await query(
      'INSERT INTO `cliente` (`PK_CLIENTE`, `clave_cliente`, `nombre`, `contacto`) VALUES (?, ?, ?, ?) ON DUPLICATE KEY UPDATE `nombre` = VALUES(`nombre`), `contacto` = VALUES(`contacto`)',
      [id, clave, nombre, contacto]
    );
    const rows = await query('SELECT * FROM `cliente` WHERE `clave_cliente` = ? LIMIT 1', [clave]);
    res.status(201).json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const id = numericId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Cliente no encontrado' });
    const nombre = String(req.body.nombre ?? '').trim();
    if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });
    const contacto = String(req.body.contacto ?? '').trim() || null;
    const clave = clientKey(nombre, contacto);
    const result = await query(
      'UPDATE `cliente` SET `clave_cliente` = ?, `nombre` = ?, `contacto` = ? WHERE `PK_CLIENTE` = ?',
      [clave, nombre, contacto, id]
    );
    if (!result.affectedRows) return res.status(404).json({ error: 'Cliente no encontrado' });
    const rows = await query('SELECT * FROM `cliente` WHERE `PK_CLIENTE` = ?', [id]);
    res.json(rows[0]);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = numericId(req.params.id);
    if (!id) return res.status(404).json({ error: 'Cliente no encontrado' });
    const eliminado = await transaction(async (conn) => {
      const consultas = await conn.query('SELECT `PK_CONSULTA` FROM `consulta` WHERE `FK_CLIENTE` = ?', [id]);
      const ids = consultas[0].map((c) => c.PK_CONSULTA);
      if (ids.length) {
        const placeholders = ids.map(() => '?').join(', ');
        await conn.query(`DELETE FROM \`hilado_compra\` WHERE \`FK_CONSULTA\` IN (${placeholders})`, ids);
        await conn.query(`DELETE FROM \`consulta\` WHERE \`PK_CONSULTA\` IN (${placeholders})`, ids);
      }
      const result = await conn.query('DELETE FROM `cliente` WHERE `PK_CLIENTE` = ?', [id]);
      return { id, consultas_eliminadas: ids.length, cliente_eliminado: result.affectedRows > 0 };
    });
    if (!eliminado.cliente_eliminado) return res.status(404).json({ error: 'Cliente no encontrado' });
    res.json(eliminado);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
