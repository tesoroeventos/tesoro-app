import { Router } from 'express';
import { rmSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import multer from 'multer';
import { requiereEquipo, requiereAdmin } from '../auth.js';
import { hoyAR, esFechaValida } from '../fechas.js';
import { presupuestoDeEvento } from './presupuestos.js';

export const ESTADOS = ['Confirmado', 'Pendiente', 'Tentativo', 'Cancelado'];
const TEXTOS = ['cliente', 'lugar', 'servicio', 'vehiculo', 'observaciones'];

function personalDe(db, eventoId, admin) {
  const filas = db.prepare(`SELECT p.id, p.nombre, a.monto FROM asignaciones a JOIN personas p ON p.id = a.persona_id
    WHERE a.evento_id = ? ORDER BY p.nombre COLLATE NOCASE`).all(eventoId);
  return filas.map((f) => (admin ? f : { id: f.id, nombre: f.nombre }));
}

// null sin hoja de ruta, 'borrador' o 'publicada'.
function estadoHoja(db, eventoId) {
  const f = db.prepare('SELECT publicada IS NOT NULL AS pub FROM hojas_ruta WHERE evento_id = ?').get(eventoId);
  return f ? (f.pub ? 'publicada' : 'borrador') : null;
}

// Por qué un evento de Tesoro no puede pasar a Edelweiss (null si puede): no tiene que quedar plata de Tesoro colgada.
function motivoNoEdelweiss(db, id) {
  const e = db.prepare('SELECT parte_de FROM eventos WHERE id = ?').get(id);
  if (e.parte_de != null || db.prepare('SELECT 1 FROM eventos WHERE parte_de = ?').get(id)) {
    return 'Este evento es parte de un evento de Tesoro de varios días: no puede ser de Edelweiss';
  }
  const hay = (sql) => !!db.prepare(sql).get(id);
  if (hay('SELECT 1 FROM cobros WHERE evento_id = ?') || hay('SELECT 1 FROM gastos WHERE evento_id = ?')
    || hay('SELECT 1 FROM asignaciones WHERE evento_id = ? AND pagado_en IS NOT NULL')) {
    return 'Este evento ya tiene plata de Tesoro (cobros, gastos o pagos): no puede pasar a Edelweiss';
  }
  return null;
}

// Día N de M para los eventos de varios días (el principal y los que son parte de él).
function diasDe(db, fila) {
  const principalId = fila.parte_de ?? fila.id;
  const grupo = db.prepare('SELECT id FROM eventos WHERE id = ? OR parte_de = ? ORDER BY fecha, id').all(principalId, principalId);
  if (grupo.length < 2) return null;
  return { numero: grupo.findIndex((e) => e.id === fila.id) + 1, total: grupo.length, principalId };
}

export function armarEvento(db, fila, admin) {
  const hoja = estadoHoja(db, fila.id);
  const ev = {
    id: fila.id, fecha: fila.fecha, estado: fila.estado, tipo: fila.tipo,
    cliente: fila.cliente, lugar: fila.lugar, servicio: fila.servicio, vehiculo: fila.vehiculo,
    observaciones: fila.observaciones, tieneRider: !!fila.rider_archivo,
    personal: personalDe(db, fila.id, admin),
    tieneHoja: hoja === 'publicada',
    dias: diasDe(db, fila),
    edelweiss: !!fila.edelweiss,
  };
  if (admin) {
    ev.hoja = hoja;
    ev.monto = fila.monto;
    ev.riderNombre = fila.rider_nombre;
    const pr = presupuestoDeEvento(db, fila.id);
    ev.presupuesto = pr ? { id: pr.id, numero: pr.numero } : null;
  }
  return ev;
}

function validar(db, body, idEvento) {
  const fecha = body.fecha;
  if (!esFechaValida(fecha)) return { error: 'La fecha no es válida' };
  if (!ESTADOS.includes(body.estado)) return { error: 'El estado no es válido' };
  const tipo = String(body.tipo ?? '').trim();
  if (!tipo) return { error: 'Falta el tipo de evento' };
  let monto = null;
  if (body.monto !== undefined && body.monto !== null && body.monto !== '') {
    monto = Number(body.monto);
    if (!Number.isInteger(monto) || monto < 0) return { error: 'El monto tiene que ser un número entero, sin centavos' };
  }
  const datos = { fecha, estado: body.estado, tipo, monto };
  for (const c of TEXTOS) datos[c] = body[c] == null ? null : String(body[c]).trim() || null;
  // Salón Edelweiss: si no viene la casilla, un evento nuevo lo saca del lugar y uno existente conserva lo guardado.
  // Esos eventos no llevan monto.
  const guardado = idEvento ? db.prepare('SELECT edelweiss FROM eventos WHERE id = ?').get(idEvento)?.edelweiss : null;
  datos.edelweiss = (typeof body.edelweiss === 'boolean' ? body.edelweiss
    : guardado != null ? !!guardado : (datos.lugar ?? '').toLowerCase().includes('edelweiss')) ? 1 : 0;
  if (datos.edelweiss) datos.monto = null;

  const yaAsignados = new Set(idEvento
    ? db.prepare('SELECT persona_id FROM asignaciones WHERE evento_id = ?').all(idEvento).map((r) => r.persona_id)
    : []);
  const personal = [];
  const vistos = new Set();
  for (const item of Array.isArray(body.personal) ? body.personal : []) {
    const pid = Number(item?.persona_id);
    if (vistos.has(pid)) continue;
    vistos.add(pid);
    const p = db.prepare('SELECT id, nombre, activo, es_socio FROM personas WHERE id = ?').get(pid);
    if (!p) return { error: 'Una de las personas no existe' };
    if (!p.activo && !yaAsignados.has(p.id)) return { error: `${p.nombre} está dada de baja` };
    // undefined = no tocar lo que ya tenía; null = sin cargar.
    let m;
    if (item.monto === null || item.monto === '') m = null;
    else if (item.monto !== undefined) {
      m = Number(item.monto);
      if (!Number.isInteger(m) || m < 0) return { error: `El monto de ${p.nombre} no es válido` };
    }
    personal.push({ persona_id: p.id, monto: p.es_socio ? null : m });
  }
  return { datos, personal };
}

// Reemplaza la lista de personas sin perder montos ni pagos de las que siguen.
function guardarPersonal(db, eventoId, personal) {
  const antes = new Map(db.prepare('SELECT persona_id, monto, pagado_en FROM asignaciones WHERE evento_id = ?').all(eventoId).map((a) => [a.persona_id, a]));
  db.prepare('DELETE FROM asignaciones WHERE evento_id = ?').run(eventoId);
  const ins = db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto, pagado_en) VALUES (?, ?, ?, ?)');
  for (const p of personal) {
    const previo = antes.get(p.persona_id);
    const monto = p.monto === undefined ? (previo?.monto ?? null) : p.monto;
    ins.run(eventoId, p.persona_id, monto, previo?.pagado_en ?? null);
  }
}

export function borrarArchivoRider(archivosDir, archivo) {
  if (archivo) rmSync(join(archivosDir, archivo), { force: true });
}

const TIPOS_RIDER = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_RIDER = 15 * 1024 * 1024;

function subidaRider(archivosDir) {
  const dir = join(archivosDir, 'riders');
  return multer({
    storage: multer.diskStorage({
      destination: (req, file, cb) => { mkdirSync(dir, { recursive: true }); cb(null, dir); },
      filename: (req, file, cb) => cb(null, `${req.params.id}-${Date.now()}.${TIPOS_RIDER[file.mimetype]}`),
    }),
    defParamCharset: 'utf8',
    limits: { fileSize: MAX_RIDER, files: 1 },
    fileFilter: (req, file, cb) => {
      if (TIPOS_RIDER[file.mimetype]) return cb(null, true);
      req.riderRechazado = true;
      cb(null, false);
    },
  }).single('archivo');
}

import { frenarHistoria, esHistoria, SIN_HISTORIA } from '../historia.js';

export function rutasEventos() {
  const r = Router();

  r.get('/eventos', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    const desde = esFechaValida(req.query.desde) ? req.query.desde : hoyAR();
    const hasta = esFechaValida(req.query.hasta) ? req.query.hasta : '9999-12-31';
    const filas = db.prepare(`SELECT * FROM eventos e WHERE fecha >= ? AND fecha <= ? AND ${SIN_HISTORIA} ORDER BY fecha, id`).all(desde, hasta);
    res.json(filas.map((f) => armarEvento(db, f, req.sesion.rol === 'admin')));
  });

  r.get('/eventos/:id', requiereEquipo, (req, res) => {
    const db = req.app.locals.db;
    const fila = db.prepare('SELECT * FROM eventos WHERE id = ?').get(Number(req.params.id));
    if (!fila || (esHistoria(fila) && req.sesion.rol !== 'admin')) return res.status(404).json({ error: 'No existe ese evento' });
    res.json(armarEvento(db, fila, req.sesion.rol === 'admin'));
  });

  r.post('/eventos', requiereAdmin, (req, res) => {
    const db = req.app.locals.db;
    const { error, datos, personal } = validar(db, req.body ?? {}, null);
    if (error) return res.status(400).json({ error });
    const ahora = new Date().toISOString();
    const id = db.transaction(() => {
      const info = db.prepare(`INSERT INTO eventos (fecha, estado, tipo, cliente, lugar, servicio, vehiculo, observaciones, monto, edelweiss, creado, actualizado)
        VALUES (@fecha, @estado, @tipo, @cliente, @lugar, @servicio, @vehiculo, @observaciones, @monto, @edelweiss, @ahora, @ahora)`).run({ ...datos, ahora });
      const nuevo = Number(info.lastInsertRowid);
      guardarPersonal(db, nuevo, personal);
      return nuevo;
    })();
    res.status(201).json({ id });
  });

  r.put('/eventos/:id', requiereAdmin, frenarHistoria, (req, res) => {
    const db = req.app.locals.db;
    const id = Number(req.params.id);
    if (!db.prepare('SELECT 1 FROM eventos WHERE id = ?').get(id)) return res.status(404).json({ error: 'No existe ese evento' });
    const { error, datos, personal } = validar(db, req.body ?? {}, id);
    if (error) return res.status(400).json({ error });
    const quedan = new Set(personal.map((p) => p.persona_id));
    const pagado = db.prepare(`SELECT p.id, p.nombre FROM asignaciones a JOIN personas p ON p.id = a.persona_id
      WHERE a.evento_id = ? AND a.pagado_en IS NOT NULL`).all(id).find((p) => !quedan.has(p.id));
    if (pagado) return res.status(409).json({ error: `A ${pagado.nombre} ya se le pagó este evento: no se lo puede sacar` });
    const fila = db.prepare('SELECT parte_de FROM eventos WHERE id = ?').get(id);
    if (fila.parte_de != null && datos.monto != null) return res.status(400).json({ error: 'El monto de un evento de varios días va en el día principal' });
    const pr = presupuestoDeEvento(db, id);
    if (pr && datos.edelweiss) return res.status(409).json({ error: 'Este evento tiene un presupuesto de Tesoro: no puede ser de Edelweiss' });
    if (datos.edelweiss && !db.prepare('SELECT edelweiss FROM eventos WHERE id = ?').get(id).edelweiss) {
      const motivo = motivoNoEdelweiss(db, id);
      if (motivo) return res.status(409).json({ error: motivo });
    }
    if (pr) datos.monto = pr.total; // el monto lo pone el presupuesto
    db.transaction(() => {
      // Si se cancela uno se cancela el otro; si el evento vuelve, el presupuesto vuelve a Confirmado.
      if (pr) {
        const estadoPr = datos.estado === 'Cancelado' ? 'Cancelado' : 'Confirmado';
        db.prepare('UPDATE presupuestos SET estado = ?, actualizado = ? WHERE id = ? AND estado != ?').run(estadoPr, new Date().toISOString(), pr.id, estadoPr);
      }
      // Cancelar el día principal cancela los otros días del evento.
      if (datos.estado === 'Cancelado') db.prepare("UPDATE eventos SET estado = 'Cancelado', actualizado = ? WHERE parte_de = ?").run(new Date().toISOString(), id);
      db.prepare(`UPDATE eventos SET fecha = @fecha, estado = @estado, tipo = @tipo, cliente = @cliente, lugar = @lugar,
        servicio = @servicio, vehiculo = @vehiculo, observaciones = @observaciones, monto = @monto, edelweiss = @edelweiss, actualizado = @ahora
        WHERE id = @id`).run({ ...datos, id, ahora: new Date().toISOString() });
      guardarPersonal(db, id, personal);
    })();
    res.status(204).end();
  });

  r.delete('/eventos/:id', requiereAdmin, frenarHistoria, (req, res) => {
    const db = req.app.locals.db;
    const fila = db.prepare('SELECT rider_archivo FROM eventos WHERE id = ?').get(Number(req.params.id));
    if (!fila) return res.status(404).json({ error: 'No existe ese evento' });
    const id = Number(req.params.id);
    const conPlata = db.prepare(`SELECT EXISTS(SELECT 1 FROM presupuestos WHERE evento_id = @id) OR EXISTS(SELECT 1 FROM cobros WHERE evento_id = @id)
      OR EXISTS(SELECT 1 FROM gastos WHERE evento_id = @id) OR EXISTS(SELECT 1 FROM asignaciones WHERE evento_id = @id AND pagado_en IS NOT NULL) x`).get({ id }).x;
    if (conPlata) return res.status(409).json({ error: 'Este evento tiene presupuesto, cobros, gastos o pagos: cancelalo en vez de borrarlo' });
    db.prepare('DELETE FROM eventos WHERE id = ?').run(id);
    borrarArchivoRider(req.app.locals.archivosDir, fila.rider_archivo);
    res.status(204).end();
  });

  r.put('/eventos/:id/rider', requiereAdmin, frenarHistoria, (req, res) => {
    const db = req.app.locals.db;
    const archivosDir = req.app.locals.archivosDir;
    const fila = db.prepare('SELECT rider_archivo FROM eventos WHERE id = ?').get(Number(req.params.id));
    if (!fila) return res.status(404).json({ error: 'No existe ese evento' });
    subidaRider(archivosDir)(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'El archivo pesa más de 15 MB' });
      if (err) return res.status(400).json({ error: 'No se pudo subir el archivo' });
      if (req.riderRechazado) return res.status(400).json({ error: 'El rider tiene que ser PDF o imagen' });
      if (!req.file) return res.status(400).json({ error: 'Falta el archivo' });
      const nuevo = join('riders', req.file.filename);
      db.prepare('UPDATE eventos SET rider_archivo = ?, rider_nombre = ?, actualizado = ? WHERE id = ?')
        .run(nuevo, req.file.originalname, new Date().toISOString(), Number(req.params.id));
      borrarArchivoRider(archivosDir, fila.rider_archivo);
      res.status(204).end();
    });
  });

  r.get('/eventos/:id/rider', requiereEquipo, (req, res) => {
    const fila = req.app.locals.db.prepare('SELECT rider_archivo, rider_nombre FROM eventos WHERE id = ?').get(Number(req.params.id));
    if (!fila?.rider_archivo) return res.status(404).json({ error: 'Este evento no tiene rider' });
    res.download(resolve(req.app.locals.archivosDir, fila.rider_archivo), fila.rider_nombre || 'rider');
  });

  r.delete('/eventos/:id/rider', requiereAdmin, frenarHistoria, (req, res) => {
    const db = req.app.locals.db;
    const fila = db.prepare('SELECT rider_archivo FROM eventos WHERE id = ?').get(Number(req.params.id));
    if (!fila) return res.status(404).json({ error: 'No existe ese evento' });
    db.prepare('UPDATE eventos SET rider_archivo = NULL, rider_nombre = NULL, actualizado = ? WHERE id = ?')
      .run(new Date().toISOString(), Number(req.params.id));
    borrarArchivoRider(req.app.locals.archivosDir, fila.rider_archivo);
    res.status(204).end();
  });

  return r;
}
