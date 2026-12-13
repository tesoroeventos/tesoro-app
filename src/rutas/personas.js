import { Router } from 'express';
import { requiereEquipo, requiereAdmin } from '../auth.js';

const DUPLICADO = 'Ya existe una persona con ese nombre';

function normalizar(body, parcial) {
  const out = {};
  if (!parcial || body.nombre !== undefined) {
    const nombre = String(body.nombre ?? '').trim();
    if (!nombre) return { error: 'Falta el nombre' };
    out.nombre = nombre;
  }
  if (body.telefono !== undefined) out.telefono = String(body.telefono ?? '').replace(/\D/g, '') || null;
  if (body.tarifa !== undefined) {
    const t = Number(body.tarifa);
    if (!Number.isInteger(t) || t < 0) return { error: 'La tarifa tiene que ser un número entero, sin centavos' };
    out.tarifa = t;
  }
  if (body.activo !== undefined) out.activo = body.activo ? 1 : 0;
  if (body.es_socio !== undefined) out.es_socio = body.es_socio ? 1 : 0;
  return { datos: out };
}

function nombreTomado(db, nombre, exceptoId = 0) {
  return !!db.prepare('SELECT 1 FROM personas WHERE lower(nombre) = lower(?) AND id != ?').get(nombre, exceptoId);
}

export function rutasPersonas() {
  const r = Router();

  r.get('/personas', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    if (req.sesion.rol === 'admin') {
      return res.json(db.prepare('SELECT id, nombre, telefono, tarifa, activo, es_socio FROM personas ORDER BY nombre COLLATE NOCASE').all());
    }
    res.json(db.prepare('SELECT id, nombre, es_socio FROM personas WHERE activo = 1 ORDER BY nombre COLLATE NOCASE').all());
  });

  r.post('/personas', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const { error, datos } = normalizar(req.body ?? {}, false);
    if (error) return res.status(400).json({ error });
    if (nombreTomado(db, datos.nombre)) return res.status(409).json({ error: DUPLICADO });
    const info = db.prepare(`INSERT INTO personas (nombre, telefono, tarifa, activo, es_socio)
      VALUES (@nombre, @telefono, @tarifa, @activo, @es_socio)`).run({
      telefono: null, tarifa: 0, activo: 1, es_socio: 0, ...datos,
    });
    res.status(201).json({ id: Number(info.lastInsertRowid) });
  });

  r.put('/personas/:id', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!db.prepare('SELECT 1 FROM personas WHERE id = ?').get(id)) return res.status(404).json({ error: 'No existe esa persona' });
    const { error, datos } = normalizar(req.body ?? {}, true);
    if (error) return res.status(400).json({ error });
    if (datos.nombre && nombreTomado(db, datos.nombre, id)) return res.status(409).json({ error: DUPLICADO });
    const campos = Object.keys(datos);
    if (campos.length) {
      db.prepare(`UPDATE personas SET ${campos.map((c) => `${c} = @${c}`).join(', ')} WHERE id = @id`).run({ ...datos, id });
    }
    res.status(204).end();
  });

  return r;
}
