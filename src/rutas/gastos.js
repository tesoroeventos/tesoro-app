import { Router } from 'express';
import { resolve } from 'node:path';
import { requiereEquipo, requiereAdmin } from '../auth.js';
import { recibirImagen, borrarArchivo } from '../subidas.js';
import { frenarHistoria, frenarGastoDeHistoria } from '../historia.js';

const forma = (g) => ({ id: g.id, personaId: g.persona_id, nombre: g.nombre ?? null, concepto: g.concepto, monto: g.monto, estado: g.estado, tieneFoto: !!g.foto_archivo });
const leerGasto = (db, id) => db.prepare('SELECT g.*, p.nombre FROM gastos g LEFT JOIN personas p ON p.id = g.persona_id WHERE g.id = ?').get(id);
const esSocio = (req) => req.sesion.rol === 'admin';

// El equipo dice quién es con ?persona_id= (PIN único: no se puede comprobar; los socios aprueban cada gasto).
// Un teléfono del equipo nunca actúa a nombre de un socio: la plata de los socios no la ve el equipo.
const personaEsSocio = (db, id) => !!db.prepare('SELECT es_socio FROM personas WHERE id = ?').get(id)?.es_socio;
function duenioDelEquipo(req, g) {
  return !esSocio(req) && g.persona_id != null && Number(req.query.persona_id) === g.persona_id && !personaEsSocio(req.app.locals.db, g.persona_id);
}

export function rutasGastos() {
  const r = Router();
  // La historia de 2026 no se toca: ni gastos nuevos ni cambios a los cargados.

  r.post('/eventos/:id/gastos', requiereEquipo, frenarHistoria, (req, res, next) => {
    // Edelweiss es el salón de Matias: sus gastos no van a la caja de Tesoro.
    if (req.app.locals.db.prepare('SELECT edelweiss FROM eventos WHERE id = ?').get(Number(req.params.id))?.edelweiss) {
      return res.status(409).json({ error: 'Edelweiss no es de Tesoro: los gastos de ese salón no van acá' });
    }
    next();
  }, (req, res) => {
    const db = req.app.locals.db;
    const ev = db.prepare('SELECT id, estado FROM eventos WHERE id = ?').get(Number(req.params.id));
    if (!ev) return res.status(404).json({ error: 'No existe ese evento' });
    const b = req.body ?? {};
    const personaId = b.persona_id == null || b.persona_id === '' ? null : Number(b.persona_id);
    if (!esSocio(req)) {
      const asignado = personaId != null && !personaEsSocio(db, personaId) && db.prepare('SELECT 1 FROM asignaciones WHERE evento_id = ? AND persona_id = ?').get(ev.id, personaId);
      if (!asignado) return res.status(403).json({ error: 'Ese evento no es tuyo' });
    } else if (personaId != null && !db.prepare('SELECT 1 FROM personas WHERE id = ?').get(personaId)) {
      return res.status(400).json({ error: 'Esa persona no existe' });
    }
    if (ev.estado === 'Cancelado') return res.status(409).json({ error: 'El evento está cancelado' });
    const concepto = String(b.concepto ?? '').trim();
    const monto = Number(b.monto);
    if (!concepto) return res.status(400).json({ error: 'Falta el concepto del gasto' });
    if (!Number.isInteger(monto) || monto <= 0) return res.status(400).json({ error: 'El monto tiene que ser un número entero mayor que 0' });
    const info = db.prepare('INSERT INTO gastos (evento_id, persona_id, concepto, monto, estado, creado) VALUES (?, ?, ?, ?, ?, ?)')
      .run(ev.id, personaId, concepto, monto, esSocio(req) ? 'Aprobado' : 'Pendiente', new Date().toISOString());
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  r.get('/eventos/:id/gastos', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    const base = 'SELECT g.*, p.nombre FROM gastos g LEFT JOIN personas p ON p.id = g.persona_id WHERE g.evento_id = ?';
    if (esSocio(req)) return res.json(db.prepare(`${base} ORDER BY g.id`).all(Number(req.params.id)).map(forma));
    if (!req.query.persona_id) return res.status(400).json({ error: 'Falta la persona' });
    if (personaEsSocio(db, Number(req.query.persona_id))) return res.status(403).json({ error: 'Esos gastos no son tuyos' });
    res.json(db.prepare(`${base} AND g.persona_id = ? ORDER BY g.id`).all(Number(req.params.id), Number(req.query.persona_id)).map(forma));
  });

  const cambiarEstado = (estado) => (req, res) => {
    const db = req.app.locals.db;
    const g = leerGasto(db, Number(req.params.id));
    if (!g) return res.status(404).json({ error: 'No existe ese gasto' });
    if (g.pagado_en) return res.status(409).json({ error: 'Ese gasto ya se pagó' });
    db.prepare('UPDATE gastos SET estado = ? WHERE id = ?').run(estado, g.id);
    res.json(forma(leerGasto(db, g.id)));
  };
  r.post('/gastos/:id/aprobar', requiereAdmin, frenarGastoDeHistoria, cambiarEstado('Aprobado'));
  r.post('/gastos/:id/rechazar', requiereAdmin, frenarGastoDeHistoria, cambiarEstado('Rechazado'));

  r.delete('/gastos/:id', requiereEquipo, frenarGastoDeHistoria, (req, res) => {
    const db = req.app.locals.db;
    const g = leerGasto(db, Number(req.params.id));
    if (!g) return res.status(404).json({ error: 'No existe ese gasto' });
    if (!esSocio(req) && !duenioDelEquipo(req, g)) return res.status(403).json({ error: 'Ese gasto no es tuyo' });
    if (g.pagado_en || (!esSocio(req) && g.estado !== 'Pendiente')) return res.status(409).json({ error: 'Ese gasto ya fue revisado y no se puede borrar' });
    db.prepare('DELETE FROM gastos WHERE id = ?').run(g.id);
    borrarArchivo(req.app.locals.archivosDir, g.foto_archivo);
    res.status(204).end();
  });

  r.put('/gastos/:id/foto', requiereEquipo, frenarGastoDeHistoria, (req, res) => {
    const db = req.app.locals.db;
    const g = leerGasto(db, Number(req.params.id));
    if (!g) return res.status(404).json({ error: 'No existe ese gasto' });
    if (!esSocio(req) && !duenioDelEquipo(req, g)) return res.status(403).json({ error: 'Ese gasto no es tuyo' });
    recibirImagen(req, res, 'gastos', (err, ruta) => {
      if (err) return res.status(err.status).json({ error: err.error });
      db.prepare('UPDATE gastos SET foto_archivo = ? WHERE id = ?').run(ruta, g.id);
      borrarArchivo(req.app.locals.archivosDir, g.foto_archivo);
      res.status(204).end();
    });
  });

  r.get('/gastos/:id/foto', requiereEquipo, (req, res) => {
    const g = leerGasto(req.app.locals.db, Number(req.params.id));
    if (!g) return res.status(404).json({ error: 'No existe ese gasto' });
    if (!esSocio(req) && !duenioDelEquipo(req, g)) return res.status(403).json({ error: 'Ese gasto no es tuyo' });
    if (!g.foto_archivo) return res.status(404).json({ error: 'Ese gasto no tiene foto' });
    res.sendFile(resolve(req.app.locals.archivosDir, g.foto_archivo));
  });

  r.get('/finanzas/gastos-pendientes', requiereAdmin, (req, res) => {
    res.json(req.app.locals.db.prepare(`SELECT g.id, g.evento_id eventoId, e.tipo evento, e.fecha, g.persona_id personaId, p.nombre, g.concepto, g.monto,
        g.foto_archivo IS NOT NULL tieneFoto
      FROM gastos g JOIN eventos e ON e.id = g.evento_id LEFT JOIN personas p ON p.id = g.persona_id
      WHERE g.estado = 'Pendiente' AND e.estado != 'Cancelado' AND e.edelweiss = 0 ORDER BY e.fecha, g.id`).all().map((g) => ({ ...g, tieneFoto: !!g.tieneFoto })));
  });

  return r;
}
