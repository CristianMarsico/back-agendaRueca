const express = require('express');
const { query } = require('../../config/db');
const { getAllClientes, getAllConsultas, saveConsulta, clientKey, numericId } = require('../services/consultasService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const [clientes, consultas] = await Promise.all([getAllClientes(), getAllConsultas()]);
    res.json({
      version: 2,
      clients: clientes.map((c) => ({ id: c.PK_CLIENTE, name: c.nombre, phone: c.contacto || '', createdAt: c.fecha_creacion })),
      notes: consultas
    });
  } catch (error) {
    next(error);
  }
});

router.post('/importar', async (req, res, next) => {
  try {
    const notes = Array.isArray(req.body.notes) ? req.body.notes : [];
    const clients = Array.isArray(req.body.clients) ? req.body.clients : [];
    const savedIds = [];
    for (const client of clients) {
      const id = client && numericId(client.id);
      if (!id) continue;
      await query(
        'INSERT IGNORE INTO `cliente` (`PK_CLIENTE`, `clave_cliente`, `nombre`, `contacto`) VALUES (?, ?, ?, ?)',
        [id, clientKey(client.name, client.phone), client.name || '', client.phone || null]
      );
    }
    for (const note of notes) {
      if (!note || !numericId(note.id)) continue;
      const id = await saveConsulta(note);
      savedIds.push(id);
    }
    for (const note of notes) {
      const id = note && numericId(note.id);
      const padre = note && numericId(note.followUpOf);
      if (id && padre) {
        await query('UPDATE `consulta` SET `FK_CONSULTA_PADRE` = ? WHERE `PK_CONSULTA` = ?', [padre, id]);
      }
    }
    res.json({ importadas: savedIds.length, ids: savedIds });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
