// Historia de 2026: eventos cargados de la planilla de finanzas. Solo se cobran y se pagan.
export const NO_SE_CAMBIA = 'Es historia de 2026: no se puede cambiar';
export const SIN_HISTORIA = "(e.origen IS NULL OR e.origen != 'finanzas-2026')";
export const esHistoria = (fila) => fila?.origen === 'finanzas-2026';

const eventoEsHistoria = (db, id) => esHistoria(db.prepare('SELECT origen FROM eventos WHERE id = ?').get(id));

// Middleware para rutas /eventos/:id/... que cambian el evento.
export function frenarHistoria(req, res, next) {
  if (eventoEsHistoria(req.app.locals.db, Number(req.params.id))) return res.status(409).json({ error: NO_SE_CAMBIA });
  next();
}

// Middleware para rutas /gastos/:id/... (el evento sale del gasto).
export function frenarGastoDeHistoria(req, res, next) {
  const g = req.app.locals.db.prepare('SELECT e.origen FROM gastos g JOIN eventos e ON e.id = g.evento_id WHERE g.id = ?').get(Number(req.params.id));
  if (esHistoria(g)) return res.status(409).json({ error: NO_SE_CAMBIA });
  next();
}
