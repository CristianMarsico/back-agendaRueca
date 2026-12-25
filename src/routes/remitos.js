const express = require('express');
const { getConsultaById, saveConsulta, numericId } = require('../services/consultasService');
const { calcularEnvio } = require('../services/envioService');

const router = express.Router();

function totalFila(fila) {
  const peso = Number(String(fila.actualWeight ?? '').replace(',', '.'));
  const precio = Number(String(fila.pricePerKg ?? '').replace(',', '.'));
  if (!Number.isFinite(peso) || !Number.isFinite(precio)) return 0;
  return Math.round(peso * precio * 100) / 100;
}

function pesoTotal(filas) {
  return filas.reduce((sum, fila) => {
    const peso = Number(String(fila.actualWeight ?? fila.requestedWeight ?? '').replace(',', '.'));
    return sum + (Number.isFinite(peso) ? peso : 0);
  }, 0);
}

router.post('/', async (req, res, next) => {
  try {
    const body = req.body;
    const filas = Array.isArray(body.filas) ? body.filas : [];
    const id = numericId(body.consulta_id);
    const base = id ? (await getConsultaById(id)) || {} : {};
    const consulta = await saveConsulta({
      ...base,
      ...(id ? { id } : {}),
      name: body.cliente_nombre ?? base.name,
      contact: body.cliente_contacto ?? base.contact,
      date: body.fecha ?? base.date,
      status: body.estado ?? base.status ?? 'bought',
      remitoNumber: body.numero_remito ?? base.remitoNumber,
      codigoPostal: body.codigo_postal ?? base.codigoPostal,
      provincia: body.provincia ?? base.provincia,
      costoEnvio: body.costo_envio ?? base.costoEnvio,
      purchaseItems: filas
    });
    res.status(201).json({
      consulta,
      total_hilados: Math.round(filas.reduce((sum, fila) => sum + totalFila(fila), 0) * 100) / 100,
      costo_envio: consulta.costoEnvio,
      total_general: Math.round((filas.reduce((sum, fila) => sum + totalFila(fila), 0) + consulta.costoEnvio) * 100) / 100
    });
  } catch (error) {
    next(error);
  }
});

router.post('/calcular-envio', async (req, res, next) => {
  try {
    const filas = Array.isArray(req.body.filas) ? req.body.filas : [];
    const resultado = await calcularEnvio({
      codigoPostal: req.body.codigo_postal ?? req.body.codigoPostal,
      provincia: req.body.provincia,
      pesoTotalKg: req.body.peso_total_kg ?? pesoTotal(filas)
    });
    res.json(resultado);
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const consulta = await getConsultaById(req.params.id);
    if (!consulta) return res.status(404).json({ error: 'Remito no encontrado' });
    const filas = consulta.purchaseItems.map((fila) => ({ ...fila, total: totalFila(fila) }));
    const totalHilados = Math.round(filas.reduce((sum, fila) => sum + fila.total, 0) * 100) / 100;
    res.json({
      numero_remito: consulta.remitoNumber,
      consulta,
      filas,
      codigo_postal: consulta.codigoPostal,
      provincia: consulta.provincia,
      costo_envio: consulta.costoEnvio,
      total_hilados: totalHilados,
      total_general: Math.round((totalHilados + consulta.costoEnvio) * 100) / 100
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
