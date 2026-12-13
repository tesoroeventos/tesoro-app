import { Router } from 'express';
import { requiereAdmin, definirPinEquipo } from '../auth.js';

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
  return r;
}
