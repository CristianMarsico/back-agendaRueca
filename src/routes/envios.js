const express = require('express');
const { getTarifas, inferirProvinciaPorCp, calcularEnvio, validarCodigoPostal } = require('../services/envioService');

const router = express.Router();

router.get('/provincias', async (req, res, next) => {
  try {
    res.json(await getTarifas());
  } catch (error) {
    next(error);
  }
});

router.get('/provincia-por-cp/:codigoPostal', (req, res, next) => {
  try {
    const cp = validarCodigoPostal(req.params.codigoPostal);
    res.json({ codigo_postal: cp, provincia: inferirProvinciaPorCp(cp) });
  } catch (error) {
    next(error);
  }
});

router.post('/calcular', async (req, res, next) => {
  try {
    const resultado = await calcularEnvio({
      codigoPostal: req.body.codigo_postal ?? req.body.codigoPostal,
      provincia: req.body.provincia,
      pesoTotalKg: req.body.peso_total_kg ?? req.body.pesoTotalKg
    });
    res.json(resultado);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
