import { Router } from 'express';
import { crearLimitador } from '../limites.js';
import { verificarPinEquipo, verificarSecreto, crearSesion, requiereEquipo } from '../auth.js';

const DEMASIADOS = 'Demasiados intentos. Esperá 15 minutos y probá de nuevo.';

export function rutasIngreso() {
  const r = Router();
  const limiteEquipo = crearLimitador();
  const limiteAdmin = crearLimitador();

  r.post('/ingreso/equipo', async (req, res) => {
    const db = req.app.locals.db;
    if (limiteEquipo.bloqueado(req.ip)) return res.status(429).json({ error: DEMASIADOS });
    if (!(await verificarPinEquipo(db, String(req.body?.pin ?? '')))) {
      limiteEquipo.fallo(req.ip);
      return res.status(401).json({ error: 'PIN incorrecto' });
    }
    limiteEquipo.exito(req.ip);
    res.json({ token: crearSesion(db, 'equipo'), rol: 'equipo' });
  });

  r.post('/ingreso/admin', async (req, res) => {
    const db = req.app.locals.db;
    if (limiteAdmin.bloqueado(req.ip)) return res.status(429).json({ error: DEMASIADOS });
    const admin = db.prepare('SELECT id, nombre, clave_hash FROM admins WHERE usuario = ?').get(String(req.body?.usuario ?? ''));
    if (!admin || !(await verificarSecreto(String(req.body?.clave ?? ''), admin.clave_hash))) {
      limiteAdmin.fallo(req.ip);
      return res.status(401).json({ error: 'Usuario o clave incorrectos' });
    }
    limiteAdmin.exito(req.ip);
    res.json({ token: crearSesion(db, 'admin', admin.id), rol: 'admin', nombre: admin.nombre });
  });

  r.post('/salir', requiereEquipo, (req, res) => {
    req.app.locals.db.prepare('DELETE FROM sesiones WHERE token = ?').run(req.token);
    // El celular que sale deja de recibir avisos push.
    if (typeof req.body?.endpointPush === 'string') req.app.locals.db.prepare('DELETE FROM suscripciones_push WHERE endpoint = ?').run(req.body.endpointPush);
    res.status(204).end();
  });

  return r;
}
