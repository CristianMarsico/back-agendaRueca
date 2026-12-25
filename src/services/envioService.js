const { query } = require('../../config/db');

const RANGOS_CP = [
  { provincia: 'Ciudad Autónoma de Buenos Aires', desde: 1000, hasta: 1499 },
  { provincia: 'Buenos Aires', desde: 1600, hasta: 1999 },
  { provincia: 'Santa Fe', desde: 3000, hasta: 3099 },
  { provincia: 'Entre Ríos', desde: 3100, hasta: 3199 },
  { provincia: 'Misiones', desde: 3300, hasta: 3399 },
  { provincia: 'Corrientes', desde: 3400, hasta: 3499 },
  { provincia: 'Chaco', desde: 3500, hasta: 3599 },
  { provincia: 'Formosa', desde: 3600, hasta: 3699 },
  { provincia: 'Tucumán', desde: 4000, hasta: 4199 },
  { provincia: 'Santiago del Estero', desde: 4200, hasta: 4299 },
  { provincia: 'Salta', desde: 4400, hasta: 4499 },
  { provincia: 'Jujuy', desde: 4600, hasta: 4699 },
  { provincia: 'Catamarca', desde: 4700, hasta: 4799 },
  { provincia: 'Córdoba', desde: 5000, hasta: 5299 },
  { provincia: 'La Rioja', desde: 5300, hasta: 5399 },
  { provincia: 'San Juan', desde: 5400, hasta: 5499 },
  { provincia: 'Mendoza', desde: 5500, hasta: 5699 },
  { provincia: 'San Luis', desde: 5700, hasta: 5799 },
  { provincia: 'La Pampa', desde: 6300, hasta: 6399 },
  { provincia: 'Neuquén', desde: 8300, hasta: 8399 },
  { provincia: 'Río Negro', desde: 8500, hasta: 8599 },
  { provincia: 'Chubut', desde: 9000, hasta: 9399 },
  { provincia: 'Santa Cruz', desde: 9400, hasta: 9409 },
  { provincia: 'Tierra del Fuego', desde: 9410, hasta: 9499 }
];

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function validarCodigoPostal(codigoPostal) {
  const cp = String(codigoPostal ?? '').trim();
  if (!/^\d{4}$/.test(cp)) {
    const error = new Error('El código postal debe tener 4 dígitos (ej: 5000)');
    error.status = 400;
    throw error;
  }
  return cp;
}

async function getTarifas() {
  return query('SELECT `PK_TARIFA_ENVIO`, `provincia`, `costo_base`, `costo_por_kg`, `demora_estimada` FROM `tarifa_envio` ORDER BY `provincia`');
}

function inferirProvinciaPorCp(codigoPostal) {
  const cp = validarCodigoPostal(codigoPostal);
  const numero = Number(cp);
  const coincidencia = RANGOS_CP.find((rango) => numero >= rango.desde && numero <= rango.hasta);
  return coincidencia ? coincidencia.provincia : null;
}

async function calcularEnvio({ codigoPostal, provincia, pesoTotalKg }) {
  const cp = validarCodigoPostal(codigoPostal);
  const peso = Number(pesoTotalKg);
  if (!Number.isFinite(peso) || peso < 0) {
    const error = new Error('El peso total para calcular el envío no es válido');
    error.status = 400;
    throw error;
  }

  const tarifas = await getTarifas();
  const buscada = normalizeText(provincia);
  const tarifa = tarifas.find((t) => normalizeText(t.provincia) === buscada);
  if (!tarifa) {
    const error = new Error('No existe tarifa de envío para la provincia indicada');
    error.status = 400;
    throw error;
  }

  const costo = Math.round((Number(tarifa.costo_base) + Number(tarifa.costo_por_kg) * peso) * 100) / 100;
  return {
    codigo_postal: cp,
    provincia: tarifa.provincia,
    peso_total_kg: Math.round(peso * 1000) / 1000,
    costo_base: Number(tarifa.costo_base),
    costo_por_kg: Number(tarifa.costo_por_kg),
    demora_estimada: tarifa.demora_estimada,
    costo_envio: costo
  };
}

module.exports = { normalizeText, validarCodigoPostal, getTarifas, inferirProvinciaPorCp, calcularEnvio };
