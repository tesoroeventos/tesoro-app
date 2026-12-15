import { Router } from 'express';
import { requiereAdmin, definirPinEquipo } from '../auth.js';
import { resumenEncendido } from '../avisos.js';

export function rutasAjustes() {
  const r = Router();
  r.put('/ajustes/pin', requiereAdmin, async (req, res) => {
    const pin = req.body?.pin;
    if (typeof pin !== 'string' || !/^\d{4,8}$/.test(pin)) {
      return res.status(400).json({ error: 'El PIN tiene que tener entre 4 y 8 números' });
    }
    await definirPinEquipo(req.app.locals.db, pin);
    res.status(204).end();
  });
  r.get('/ajustes/resumen', requiereAdmin, (req, res) => res.json({ encendido: resumenEncendido(req.app.locals.db) }));
  r.put('/ajustes/resumen', requiereAdmin, (req, res) => {
    if (typeof req.body?.encendido !== 'boolean') return res.status(400).json({ error: 'Falta decir si va encendido o apagado' });
    req.app.locals.db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('resumen_whatsapp', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor")
      .run(req.body.encendido ? 'si' : 'no');
    res.status(204).end();
  });
  return r;
}
