// Carga de datos preparados desde las planillas (solo socios).
import { Router } from 'express';
import { requiereAdmin } from '../auth.js';
import { validarPaquete, previa, cargar } from '../importar.js';

export function rutasImportar() {
  const r = Router();
  const paquete = (req, res) => {
    const p = req.body?.paquete;
    const v = validarPaquete(p);
    if (v.error) { res.status(400).json({ error: v.error }); return null; }
    return p;
  };
  r.post('/importar/previa', requiereAdmin, (req, res) => {
    const p = paquete(req, res);
    if (p) res.json(previa(req.app.locals.db, p, { borrarSueltos: req.body.borrarSueltos === true }));
  });
  r.post('/importar', requiereAdmin, (req, res) => {
    const p = paquete(req, res);
    if (p) res.json(cargar(req.app.locals.db, p, { borrarSueltos: req.body.borrarSueltos === true, archivosDir: req.app.locals.archivosDir }));
  });
  return r;
}
