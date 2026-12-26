const express = require('express');
const { getConsultaById, saveConsulta, numericId } = require('../services/consultasService');
const { normalizarClaves, normalizarEstado, cleanDecimal } = require('../services/normalizacion');

const router = express.Router();

function totalFila(fila) {
  const peso = cleanDecimal(fila.pesoReal) || cleanDecimal(fila.pesoSolicitado);
  const precio = cleanDecimal(fila.precioPorKg);
  if (peso === null || precio === null) return 0;
  return Math.round(Number(peso) * Number(precio) * 100) / 100;
}

function pesoTotal(filas) {
  return filas.reduce((sum, fila) => {
    const peso = cleanDecimal(fila.pesoReal ?? fila.pesoSolicitado);
    return sum + (peso === null ? 0 : Number(peso));
  }, 0);
}

router.post('/', async (req, res, next) => {
  try {
    const body = normalizarClaves(req.body);
    const filas = Array.isArray(body.filasCompra) ? body.filasCompra.map(normalizarClaves) : [];
    const id = numericId(body.consultaId);
    const base = id ? (await getConsultaById(id)) || {} : {};
    const consultaId = await saveConsulta({
      ...base,
      ...(id ? { id } : {}),
      nombre: body.clienteNombre ?? base.nombre,
      contacto: body.clienteContacto ?? base.contacto,
      fecha: body.fecha ?? base.fecha,
      estado: body.estado ? normalizarEstado(body.estado) : (base.estado || 'aprobado'),
      numeroPresupuesto: body.numeroPresupuesto ?? base.numeroPresupuesto,
      codigoPostal: body.codigoPostal ?? base.codigoPostal,
      provincia: body.provincia ?? base.provincia,
      costoEnvio: body.costoEnvio ?? base.costoEnvio,
      pesoTotalKg: body.pesoTotalKg ?? base.pesoTotalKg,
      filasCompra: filas
    });
    const consulta = await getConsultaById(consultaId);
    const totalHilados = Math.round(filas.reduce((sum, fila) => sum + totalFila(fila), 0) * 100) / 100;
    res.status(201).json({
      consulta,
      filasCompra: filas.map((fila) => ({ ...fila, total: totalFila(fila) })),
      totalHilados,
      costoEnvio: consulta.costoEnvio,
      totalGeneral: Math.round((totalHilados + consulta.costoEnvio) * 100) / 100
    });
  } catch (error) {
    next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const consulta = await getConsultaById(req.params.id);
    if (!consulta) return res.status(404).json({ error: 'Presupuesto no encontrado' });
    const filas = consulta.filasCompra.map((fila) => ({ ...fila, total: totalFila(fila) }));
    const totalHilados = Math.round(filas.reduce((sum, fila) => sum + fila.total, 0) * 100) / 100;
    res.json({
      numeroPresupuesto: consulta.numeroPresupuesto,
      consulta,
      filasCompra: filas,
      codigoPostal: consulta.codigoPostal,
      provincia: consulta.provincia,
      costoEnvio: consulta.costoEnvio,
      pesoTotalKg: consulta.pesoTotalKg,
      totalHilados,
      totalGeneral: Math.round((totalHilados + consulta.costoEnvio) * 100) / 100
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
