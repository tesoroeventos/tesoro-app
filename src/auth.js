import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);

export async function hashSecreto(secreto) {
  const salt = randomBytes(16);
  const hash = await scrypt(String(secreto), salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verificarSecreto(secreto, guardado) {
  if (!guardado || typeof secreto !== 'string') return false;
  const [saltHex, hashHex] = guardado.split(':');
  const esperado = Buffer.from(hashHex, 'hex');
  const hash = await scrypt(secreto, Buffer.from(saltHex, 'hex'), esperado.length);
  return timingSafeEqual(hash, esperado);
}

function leerAjuste(db, clave) {
  return db.prepare('SELECT valor FROM ajustes WHERE clave = ?').get(clave)?.valor;
}

function guardarAjuste(db, clave, valor) {
  db.prepare('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor')
    .run(clave, String(valor));
}

export function versionPin(db) {
  return Number(leerAjuste(db, 'pin_version') ?? 0);
}

export async function definirPinEquipo(db, pin) {
  const hash = await hashSecreto(pin);
  db.transaction(() => {
    guardarAjuste(db, 'pin_equipo_hash', hash);
    guardarAjuste(db, 'pin_version', versionPin(db) + 1);
    db.prepare("DELETE FROM sesiones WHERE rol = 'equipo'").run();
  })();
}

export async function verificarPinEquipo(db, pin) {
  return verificarSecreto(pin, leerAjuste(db, 'pin_equipo_hash'));
}

export async function crearAdmin(db, usuario, nombre, clave) {
  const hash = await hashSecreto(clave);
  db.transaction(() => {
    db.prepare(`INSERT INTO admins (usuario, nombre, clave_hash) VALUES (?, ?, ?)
      ON CONFLICT(usuario) DO UPDATE SET nombre = excluded.nombre, clave_hash = excluded.clave_hash`)
      .run(usuario, nombre, hash);
    // Cambiar la clave cierra las sesiones abiertas de ese socio (celular perdido, etc.).
    db.prepare('DELETE FROM sesiones WHERE admin_id = (SELECT id FROM admins WHERE usuario = ?)').run(usuario);
    // Y deja de mandarle avisos push a sus celulares.
    db.prepare('DELETE FROM suscripciones_push WHERE admin_id = (SELECT id FROM admins WHERE usuario = ?)').run(usuario);
  })();
}

const VIDA_SESION_ADMIN_MS = 90 * 24 * 60 * 60 * 1000;

export function crearSesion(db, rol, adminId = null) {
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sesiones (token, rol, admin_id, pin_version, creada) VALUES (?, ?, ?, ?, ?)')
    .run(token, rol, adminId, rol === 'equipo' ? versionPin(db) : null, new Date().toISOString());
  return token;
}

export function leerSesion(db, token) {
  if (!token) return null;
  const s = db.prepare('SELECT rol, admin_id, pin_version, creada FROM sesiones WHERE token = ?').get(token);
  if (!s) return null;
  if (s.rol === 'admin' && Date.now() - Date.parse(s.creada) > VIDA_SESION_ADMIN_MS) return null;
  if (s.rol === 'equipo' && s.pin_version !== versionPin(db)) return null;
  return { rol: s.rol, adminId: s.admin_id };
}

function tokenDe(req) {
  const h = req.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

export function requiereEquipo(req, res, next) {
  const sesion = leerSesion(req.app.locals.db, tokenDe(req));
  if (!sesion) return res.status(401).json({ error: 'Tenés que volver a entrar' });
  req.sesion = sesion;
  req.token = tokenDe(req);
  next();
}

export function requiereAdmin(req, res, next) {
  requiereEquipo(req, res, () => {
    if (req.sesion.rol !== 'admin') return res.status(403).json({ error: 'Solo para Matias y Lucas' });
    next();
  });
}
