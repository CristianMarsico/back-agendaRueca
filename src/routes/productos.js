const express = require('express');
const { getAllProductos, getProductoById, crearProducto, actualizarProducto, eliminarProducto } = require('../services/productosService');
const { normalizarClaves } = require('../services/normalizacion');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    res.json(await getAllProductos());
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const producto = await getProductoById(req.params.id);
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(producto);
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    res.status(201).json(await crearProducto(normalizarClaves(req.body)));
  } catch (error) {
    next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    const producto = await actualizarProducto(req.params.id, normalizarClaves(req.body));
    if (!producto) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(producto);
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const eliminado = await eliminarProducto(req.params.id);
    if (!eliminado) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(eliminado);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
