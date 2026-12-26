const express = require('express');
const { getAllConsultas, getConsultaById, saveConsulta, deleteConsulta, normalizarEstado } = require('../services/consultasService');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    res.json(await getAllConsultas(req.query));
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const consulta = await getConsultaById(req.params.id);
    if (!consulta) return res.status(404).json({ error: 'Consulta no encontrada' });
    res.json(consulta);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const id = await saveConsulta(req.body);
    res.status(201).json(await getConsultaById(id));
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const existing = await getConsultaById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Consulta no encontrada' });
    const id = await saveConsulta({ ...existing, ...req.body, id: req.params.id });
    res.json(await getConsultaById(id));
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/estado', async (req, res, next) => {
  try {
    const existing = await getConsultaById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Consulta no encontrada' });
    const id = await saveConsulta({ ...existing, estado: normalizarEstado(req.body.estado ?? req.body.status) });
    res.json(await getConsultaById(id));
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    res.json(await deleteConsulta(req.params.id));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
