import { crearAdmin, verificarSecreto } from './auth.js';

const SOCIOS = [
  { usuario: 'matias', nombre: 'Matias', variable: 'CLAVE_MATIAS' },
  { usuario: 'lucas', nombre: 'Lucas', variable: 'CLAVE_LUCAS' },
];

// Crea o actualiza las cuentas de los socios con las claves cargadas en las variables de Railway.
export async function cargarSociosDesdeEntorno(db, env = process.env, log = console) {
  for (const s of SOCIOS) {
    const clave = env[s.variable];
    if (!clave) continue;
    if (clave.length < 8) { log.warn(`${s.variable} tiene menos de 8 caracteres: no se usó.`); continue; }
    const actual = db.prepare('SELECT clave_hash FROM admins WHERE usuario = ?').get(s.usuario);
    if (actual && await verificarSecreto(clave, actual.clave_hash)) continue;
    await crearAdmin(db, s.usuario, s.nombre, clave);
    log.info(`Clave de ${s.nombre} ${actual ? 'actualizada' : 'creada'} desde ${s.variable}.`);
  }
}
