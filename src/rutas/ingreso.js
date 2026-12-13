import { Router } from 'express';
import { verificarPinEquipo, verificarSecreto, crearSesion, requiereEquipo } from '../auth.js';

export function rutasIngreso() {
  const r = Router();

  r.post('/ingreso/equipo', async (req, res) => {
    const db = req.app.locals.db;
    if (!(await verificarPinEquipo(db, String(req.body?.pin ?? '')))) {
      return res.status(401).json({ error: 'PIN incorrecto' });
    }
    res.json({ token: crearSesion(db, 'equipo'), rol: 'equipo' });
  });

  r.post('/ingreso/admin', async (req, res) => {
    const db = req.app.locals.db;
    const admin = db.prepare('SELECT id, nombre, clave_hash FROM admins WHERE usuario = ?').get(String(req.body?.usuario ?? ''));
    if (!admin || !(await verificarSecreto(String(req.body?.clave ?? ''), admin.clave_hash))) {
      return res.status(401).json({ error: 'Usuario o clave incorrectos' });
    }
    res.json({ token: crearSesion(db, 'admin', admin.id), rol: 'admin', nombre: admin.nombre });
  });

  r.post('/salir', requiereEquipo, (req, res) => {
    req.app.locals.db.prepare('DELETE FROM sesiones WHERE token = ?').run(req.token);
    res.status(204).end();
  });

  return r;
}
