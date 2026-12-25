const app = require('./app');
const { inicializarBase } = require('./initDb');

const PORT = Number(process.env.PORT) || 3001;

async function main() {
  try {
    await inicializarBase();
  } catch (error) {
    console.warn('No se pudo inicializar la base de datos automáticamente:', error.message);
    console.warn('Verificá que XAMPP/MySQL esté ejecutándose y luego ejecutá: npm run db:init');
  }
  app.listen(PORT, () => {
    console.log(`Backend escuchando en http://localhost:${PORT}`);
    console.log(`Frontend disponible en http://localhost:${PORT} (o abrí frontend/index.html)`);
  });
}

main();
