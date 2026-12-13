// Uso: CLAVE=... node scripts/crear-admin.js <usuario> "<Nombre>"
import { abrirDb } from '../src/db.js';
import { crearAdmin } from '../src/auth.js';

const [usuario, nombre] = process.argv.slice(2);
const clave = process.env.CLAVE;
if (!usuario || !nombre || !clave || clave.length < 8) {
  console.error('Uso: CLAVE=<al menos 8 caracteres> node scripts/crear-admin.js <usuario> "<Nombre>"');
  process.exit(1);
}
const db = abrirDb(process.env.DB_PATH || './data/tesoro.db');
await crearAdmin(db, usuario, nombre, clave);
console.log(`Listo: ${usuario} puede entrar con su clave.`);
