const ESTADOS = ['interesado', 'aprobado', 'finalizado'];

const ESTADOS_LEGACY = {
  interested: 'interesado',
  pending: 'interesado',
  bought: 'aprobado',
  compro: 'aprobado',
  finished: 'finalizado',
  done: 'finalizado',
  archived: 'finalizado',
  archivado: 'finalizado'
};

const CLAVES_LEGACY = {
  clientId: 'clienteId',
  name: 'nombre',
  date: 'fecha',
  contact: 'contacto',
  text: 'nota',
  status: 'estado',
  interestYarn: 'hiladoInteres',
  purchaseItems: 'filasCompra',
  closingNote: 'observacionCierre',
  contactDate: 'fechaContacto',
  autoScheduled: 'agendadoAutomatico',
  followUpOf: 'seguimientoDe',
  remitoNumber: 'numeroPresupuesto',
  numeroRemito: 'numeroPresupuesto',
  presupuestoNumber: 'numeroPresupuesto',
  numero_presupuesto: 'numeroPresupuesto',
  codigoPostal: 'codigoPostal',
  provincia: 'provincia',
  costoEnvio: 'costoEnvio',
  createdAt: 'fechaCreacion',
  pesoTotalKg: 'pesoTotalKg',
  consulta_id: 'consultaId',
  cliente_nombre: 'clienteNombre',
  cliente_contacto: 'clienteContacto',
  numero_remito: 'numeroPresupuesto',
  codigo_postal: 'codigoPostal',
  costo_envio: 'costoEnvio',
  peso_total_kg: 'pesoTotalKg',
  requestedWeight: 'pesoSolicitado',
  actualWeight: 'pesoReal',
  pricePerKg: 'precioPorKg',
  productId: 'productoId',
  product_id: 'productoId',
  pesoDescontadoKg: 'pesoDescontadoKg',
  description: 'descripcion',
  phone: 'contacto'
};

function normalizarClaves(objeto) {
  if (!objeto || typeof objeto !== 'object') return {};
  const resultado = { ...objeto };
  for (const [vieja, nueva] of Object.entries(CLAVES_LEGACY)) {
    if (resultado[vieja] !== undefined && resultado[nueva] === undefined) {
      resultado[nueva] = resultado[vieja];
    }
  }
  return resultado;
}

function normalizarEstado(valor) {
  const directo = String(valor ?? '').trim().toLowerCase();
  return ESTADOS_LEGACY[directo] || (ESTADOS.includes(directo) ? directo : 'interesado');
}

function numericId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function cleanDecimal(value) {
  const raw = String(value ?? '').trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(raw) ? raw : null;
}

function cleanDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? '')) ? String(value) : null;
}

function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function clientKey(nombre, contacto) {
  const name = normalizeText(nombre).trim();
  const contact = normalizeText(contacto).trim();
  return contact ? `${name}|${contact}` : name;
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

module.exports = {
  ESTADOS,
  ESTADOS_LEGACY,
  normalizarClaves,
  normalizarEstado,
  numericId,
  cleanDecimal,
  cleanDate,
  normalizeText,
  validarCodigoPostal,
  clientKey
};
