import { Router } from 'express';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import multer from 'multer';
import { requiereEquipo, requiereAdmin } from '../auth.js';
import { esFechaValida } from '../fechas.js';

export const TIPOS = ['Armar', 'Reparar', 'Retirar', 'Otro'];
const SIN_AVISOS = () => ({ enviados: [], sinAviso: [] });
const VENTANA_CERRADAS_MS = 60 * 24 * 60 * 60 * 1000;

export function armarNovedad(db, f) {
  const ev = f.evento_id ? db.prepare('SELECT id, tipo, fecha FROM eventos WHERE id = ?').get(f.evento_id) : null;
  const hecha = f.hecha_por ? db.prepare('SELECT id, nombre FROM personas WHERE id = ?').get(f.hecha_por) : null;
  return {
    id: f.id, que: f.que, tipo: f.tipo, para: f.para, donde: f.donde, urgente: !!f.urgente, estado: f.estado,
    evento: ev ? { id: ev.id, tipo: ev.tipo, fecha: ev.fecha } : null,
    tieneFoto: !!f.foto_archivo,
    asignados: db.prepare(`SELECT p.id, p.nombre FROM novedad_asignados a JOIN personas p ON p.id = a.persona_id
      WHERE a.novedad_id = ? ORDER BY p.nombre COLLATE NOCASE`).all(f.id),
    hechaPor: hecha || null,
  };
}

export function asignadosDe(db, novedadId) {
  return db.prepare('SELECT persona_id FROM novedad_asignados WHERE novedad_id = ?').all(novedadId).map((r) => r.persona_id);
}

function validar(db, body, idNovedad) {
  const que = String(body.que ?? '').trim();
  if (!que) return { error: 'Falta qué hay que hacer' };
  if (!TIPOS.includes(body.tipo)) return { error: 'El tipo no es válido' };
  let para = null;
  if (body.para != null && body.para !== '') {
    if (!esFechaValida(body.para)) return { error: 'La fecha no es válida' };
    para = body.para;
  }
  let eventoId = null;
  if (body.evento_id != null && body.evento_id !== '') {
    eventoId = Number(body.evento_id);
    if (!db.prepare('SELECT 1 FROM eventos WHERE id = ?').get(eventoId)) return { error: 'Ese evento no existe' };
  }
  const yaEstaban = new Set(idNovedad ? asignadosDe(db, idNovedad) : []);
  const asignados = [];
  for (const valor of Array.isArray(body.asignados) ? body.asignados : []) {
    const pid = Number(valor);
    if (asignados.includes(pid)) continue;
    const p = db.prepare('SELECT id, nombre, activo FROM personas WHERE id = ?').get(pid);
    if (!p) return { error: 'Una de las personas no existe' };
    if (!p.activo && !yaEstaban.has(p.id)) return { error: `${p.nombre} está dada de baja` };
    asignados.push(p.id);
  }
  const donde = body.donde == null ? null : String(body.donde).trim() || null;
  return { datos: { que, tipo: body.tipo, para, donde, evento_id: eventoId, urgente: body.urgente ? 1 : 0 }, asignados, nuevos: asignados.filter((id) => !yaEstaban.has(id)) };
}

function guardarAsignados(db, id, asignados) {
  db.prepare('DELETE FROM novedad_asignados WHERE novedad_id = ?').run(id);
  const ins = db.prepare('INSERT INTO novedad_asignados (novedad_id, persona_id) VALUES (?, ?)');
  for (const pid of asignados) ins.run(id, pid);
}

const TIPOS_FOTO = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_FOTO = 10 * 1024 * 1024;

function subidaFoto(archivosDir) {
  const dir = join(archivosDir, 'novedades');
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => { mkdirSync(dir, { recursive: true }); cb(null, dir); },
      filename: (req, file, cb) => cb(null, `${Number(req.params.id)}-${Date.now()}.${TIPOS_FOTO[file.mimetype]}`),
    }),
    defParamCharset: 'utf8',
    limits: { fileSize: MAX_FOTO, files: 1 },
    fileFilter: (req, file, cb) => {
      if (TIPOS_FOTO[file.mimetype]) return cb(null, true);
      req.fotoRechazada = true;
      cb(null, false);
    },
  }).single('archivo');
}

const borrarFoto = (archivosDir, archivo) => { if (archivo) rmSync(join(archivosDir, archivo), { force: true }); };

export function rutasNovedades({ alAsignar = async () => SIN_AVISOS() } = {}) {
  const r = Router();

  r.get('/novedades', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    const cerradas = req.query.cerradas === '1';
    if (cerradas && req.sesion.rol !== 'admin') return res.json([]);
    const filas = cerradas
      ? db.prepare("SELECT * FROM novedades WHERE estado = 'Cerrada' AND actualizada >= ? ORDER BY actualizada DESC").all(new Date(Date.now() - VENTANA_CERRADAS_MS).toISOString())
      : db.prepare(`SELECT * FROM novedades WHERE estado != 'Cerrada'
          ORDER BY urgente DESC, CASE estado WHEN 'Pendiente' THEN 0 ELSE 1 END, para IS NULL, para, id`).all();
    res.json(filas.map((f) => armarNovedad(db, f)));
  });

  r.get('/novedades/:id', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    const f = db.prepare('SELECT * FROM novedades WHERE id = ?').get(Number(req.params.id));
    if (!f) return res.status(404).json({ error: 'No existe esa novedad' });
    res.json(armarNovedad(db, f));
  });

  r.post('/novedades', requiereAdmin, async (req, res) => {
    const db = req.app.locals.db;
    const { error, datos, asignados } = validar(db, req.body ?? {}, null);
    if (error) return res.status(400).json({ error });
    const ahora = new Date().toISOString();
    const id = db.transaction(() => {
      const info = db.prepare(`INSERT INTO novedades (que, tipo, para, donde, evento_id, urgente, creada, actualizada)
        VALUES (@que, @tipo, @para, @donde, @evento_id, @urgente, @ahora, @ahora)`).run({ ...datos, ahora });
      const nuevo = Number(info.lastInsertRowid);
      guardarAsignados(db, nuevo, asignados);
      return nuevo;
    })();
    const avisos = await alAsignar(req.app, id, asignados);
    res.status(201).json({ id, avisos });
  });

  r.put('/novedades/:id', requiereAdmin, async (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!db.prepare('SELECT 1 FROM novedades WHERE id = ?').get(id)) return res.status(404).json({ error: 'No existe esa novedad' });
    const { error, datos, asignados, nuevos } = validar(db, req.body ?? {}, id);
    if (error) return res.status(400).json({ error });
    db.transaction(() => {
      db.prepare(`UPDATE novedades SET que = @que, tipo = @tipo, para = @para, donde = @donde, evento_id = @evento_id,
        urgente = @urgente, actualizada = @ahora WHERE id = @id`).run({ ...datos, id, ahora: new Date().toISOString() });
      guardarAsignados(db, id, asignados);
    })();
    const avisos = await alAsignar(req.app, id, nuevos);
    res.json({ avisos });
  });

  const leer = (req, res) => {
    const f = req.app.locals.db.prepare('SELECT * FROM novedades WHERE id = ?').get(Number(req.params.id));
    if (!f) res.status(404).json({ error: 'No existe esa novedad' });
    return f;
  };
  const cambiar = (db, id, estado, hechaPor, hechaEn) => db.prepare(
    'UPDATE novedades SET estado = ?, hecha_por = ?, hecha_en = ?, actualizada = ? WHERE id = ?',
  ).run(estado, hechaPor, hechaEn, new Date().toISOString(), id);
  const devolver = (req, res, id) => res.json(armarNovedad(req.app.locals.db, req.app.locals.db.prepare('SELECT * FROM novedades WHERE id = ?').get(id)));

  r.post('/novedades/:id/hecha', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    const f = leer(req, res);
    if (!f) return;
    let personaId = req.body?.persona_id == null || req.body.persona_id === '' ? null : Number(req.body.persona_id);
    if (req.sesion.rol !== 'admin' && (personaId == null || !asignadosDe(db, f.id).includes(personaId))) {
      return res.status(403).json({ error: 'Esta novedad no es tuya' });
    }
    if (personaId != null && !db.prepare('SELECT 1 FROM personas WHERE id = ?').get(personaId)) personaId = null;
    if (f.estado === 'Cerrada') return res.status(409).json({ error: 'Ya está cerrada' });
    if (f.estado === 'Pendiente') cambiar(db, f.id, 'Hecha', personaId, new Date().toISOString());
    devolver(req, res, f.id);
  });

  r.post('/novedades/:id/cerrar', requiereAdmin, (req, res) => {
    const f = leer(req, res);
    if (!f) return;
    cambiar(req.app.locals.db, f.id, 'Cerrada', f.hecha_por, f.hecha_en);
    devolver(req, res, f.id);
  });

  r.post('/novedades/:id/reabrir', requiereAdmin, (req, res) => {
    const f = leer(req, res);
    if (!f) return;
    cambiar(req.app.locals.db, f.id, 'Pendiente', null, null);
    devolver(req, res, f.id);
  });

  r.delete('/novedades/:id', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const f = db.prepare('SELECT id, foto_archivo FROM novedades WHERE id = ?').get(Number(req.params.id));
    if (!f) return res.status(404).json({ error: 'No existe esa novedad' });
    db.prepare('DELETE FROM novedades WHERE id = ?').run(f.id);
    borrarFoto(req.app.locals.archivosDir, f.foto_archivo);
    res.status(204).end();
  });

  r.put('/novedades/:id/foto', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const archivosDir = req.app.locals.archivosDir;
    const f = leer(req, res);
    if (!f) return;
    subidaFoto(archivosDir)(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'La foto pesa más de 10 MB' });
      if (err) return res.status(400).json({ error: 'No se pudo subir la foto' });
      if (req.fotoRechazada) return res.status(400).json({ error: 'La foto tiene que ser JPG, PNG o WebP' });
      if (!req.file) return res.status(400).json({ error: 'Falta la foto' });
      db.prepare('UPDATE novedades SET foto_archivo = ?, actualizada = ? WHERE id = ?')
        .run(join('novedades', req.file.filename), new Date().toISOString(), f.id);
      borrarFoto(archivosDir, f.foto_archivo);
      res.status(204).end();
    });
  });

  r.get('/novedades/:id/foto', requiereEquipo, (req, res) => {
    const f = leer(req, res);
    if (!f) return;
    if (!f.foto_archivo) return res.status(404).json({ error: 'Esta novedad no tiene foto' });
    res.sendFile(resolve(req.app.locals.archivosDir, f.foto_archivo));
  });

  r.delete('/novedades/:id/foto', requiereAdmin, (req, res) => {
    const f = leer(req, res);
    if (!f) return;
    req.app.locals.db.prepare('UPDATE novedades SET foto_archivo = NULL, actualizada = ? WHERE id = ?').run(new Date().toISOString(), f.id);
    borrarFoto(req.app.locals.archivosDir, f.foto_archivo);
    res.status(204).end();
  });

  return r;
}
