// Metas del año de los socios: lo que hay que reforzar en la empresa y en el personal. El equipo no las ve.
import { Router } from 'express';
import { requiereAdmin } from '../auth.js';
import { hoyAR, esFechaValida } from '../fechas.js';

const CATEGORIAS = ['Empresa', 'Personal'];
const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const anioActual = () => Number(hoyAR().slice(0, 4));
const vacio = (v) => v == null || v === '';
const leerId = (v) => (Number.isInteger(v) && v > 0 ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN);

class Mal extends Error {}

function leerDatos(db, b = {}) {
  const titulo = texto(b.titulo, 200);
  if (!titulo) throw new Mal('Falta el título de la meta');
  if (!CATEGORIAS.includes(b.categoria)) throw new Mal('La meta tiene que ser de Empresa o de Personal');
  const fechaLimite = vacio(b.fechaLimite) ? null : String(b.fechaLimite);
  if (fechaLimite && !esFechaValida(fechaLimite)) throw new Mal('La fecha límite no es válida');
  const responsableId = vacio(b.responsableId) ? null : leerId(b.responsableId);
  if (Number.isNaN(responsableId)) throw new Mal('Ese socio no existe');
  if (responsableId != null && !db.prepare('SELECT 1 FROM admins WHERE id = ?').get(responsableId)) throw new Mal('Ese socio no existe');
  const personaId = vacio(b.personaId) ? null : leerId(b.personaId);
  if (Number.isNaN(personaId)) throw new Mal('Esa persona no existe');
  if (personaId != null && !db.prepare('SELECT 1 FROM personas WHERE id = ?').get(personaId)) throw new Mal('Esa persona no existe');
  return { titulo, categoria: b.categoria, fechaLimite, responsableId, personaId };
}

const CONSULTA = `SELECT m.*, a.nombre AS responsable_nombre, p.nombre AS persona_nombre,
    (SELECT count(*) FROM meta_pasos WHERE meta_id = m.id) AS pasos_total,
    (SELECT count(*) FROM meta_pasos WHERE meta_id = m.id AND hecho = 1) AS pasos_hechos
  FROM metas m LEFT JOIN admins a ON a.id = m.responsable_id LEFT JOIN personas p ON p.id = m.persona_id`;

function armar(m, hoy) {
  const porPasos = m.pasos_total > 0;
  return {
    id: m.id, anio: m.anio, titulo: m.titulo, categoria: m.categoria,
    responsable: m.responsable_id != null ? { id: m.responsable_id, nombre: m.responsable_nombre } : null,
    persona: m.persona_id != null ? { id: m.persona_id, nombre: m.persona_nombre } : null,
    fechaLimite: m.fecha_limite,
    vencida: !!m.fecha_limite && m.fecha_limite < hoy && !m.concluida_en,
    porPasos,
    avance: porPasos ? Math.round((m.pasos_hechos / m.pasos_total) * 100) : m.avance_manual,
    pasosResumen: { hechos: m.pasos_hechos, total: m.pasos_total },
    concluida: !!m.concluida_en, concluidaEn: m.concluida_en,
  };
}

export function rutasMetas() {
  const r = Router();
  const db = (req) => req.app.locals.db;
  const buscar = (req, res) => {
    const m = db(req).prepare(`${CONSULTA} WHERE m.id = ?`).get(Number(req.params.id));
    if (!m) res.status(404).json({ error: 'No existe esa meta' });
    return m;
  };
  const conErrores = (fn) => (req, res) => {
    try { fn(req, res); } catch (e) { if (e instanceof Mal) return res.status(400).json({ error: e.message }); throw e; }
  };

  r.get('/metas', requiereAdmin, (req, res) => {
    const hoy = hoyAR();
    const anio = Number.isInteger(Number(req.query.anio)) && Number(req.query.anio) > 2000 ? Number(req.query.anio) : anioActual();
    const metas = db(req).prepare(`${CONSULTA} WHERE m.anio = ? ORDER BY m.concluida_en IS NOT NULL, m.fecha_limite IS NULL, m.fecha_limite, m.id`).all(anio).map((m) => armar(m, hoy));
    const anios = [...new Set([anioActual(), anio, ...db(req).prepare('SELECT DISTINCT anio FROM metas').all().map((x) => x.anio)])].sort((a, b) => a - b);
    const total = metas.length;
    const avance = total ? Math.round(metas.reduce((s, m) => s + (m.concluida ? 100 : m.avance), 0) / total) : 0;
    const socios = db(req).prepare('SELECT id, nombre FROM admins ORDER BY id').all();
    res.json({ anio, anioActual: anioActual(), anios, socios, resumen: { avance, concluidas: metas.filter((m) => m.concluida).length, total }, metas });
  });

  r.get('/metas/:id', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    const pasos = db(req).prepare('SELECT id, texto, hecho FROM meta_pasos WHERE meta_id = ? ORDER BY orden, id').all(m.id).map((p) => ({ ...p, hecho: !!p.hecho }));
    const notas = db(req).prepare(`SELECT n.id, n.texto, n.fecha, a.nombre AS autor FROM meta_notas n LEFT JOIN admins a ON a.id = n.admin_id
      WHERE n.meta_id = ? ORDER BY n.fecha DESC, n.id DESC`).all(m.id);
    const socios = db(req).prepare('SELECT id, nombre FROM admins ORDER BY id').all();
    res.json({ ...armar(m, hoyAR()), avanceManual: m.avance_manual, pasos, notas, socios });
  });

  r.post('/metas', requiereAdmin, conErrores((req, res) => {
    const d = leerDatos(db(req), req.body);
    const anio = vacio(req.body?.anio) ? anioActual() : Number(req.body.anio);
    if (!Number.isInteger(anio) || anio < anioActual() || anio > anioActual() + 5) throw new Mal('La meta tiene que ser de este año o de uno que viene');
    const id = Number(db(req).prepare('INSERT INTO metas (anio, titulo, categoria, responsable_id, persona_id, fecha_limite, creada) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(anio, d.titulo, d.categoria, d.responsableId, d.personaId, d.fechaLimite, new Date().toISOString()).lastInsertRowid);
    res.status(201).json({ id });
  }));

  r.put('/metas/:id', requiereAdmin, conErrores((req, res) => {
    const m = buscar(req, res); if (!m) return;
    const d = leerDatos(db(req), req.body);
    db(req).prepare('UPDATE metas SET titulo = ?, categoria = ?, responsable_id = ?, persona_id = ?, fecha_limite = ? WHERE id = ?')
      .run(d.titulo, d.categoria, d.responsableId, d.personaId, d.fechaLimite, m.id);
    res.status(204).end();
  }));

  r.delete('/metas/:id', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    db(req).prepare('DELETE FROM metas WHERE id = ?').run(m.id);
    res.status(204).end();
  });

  r.put('/metas/:id/avance', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    const avance = req.body?.avance;
    if (!Number.isInteger(avance) || avance < 0 || avance > 100) return res.status(400).json({ error: 'El avance va de 0 a 100' });
    if (m.pasos_total > 0) return res.status(409).json({ error: 'Esta meta tiene pasos: el avance sale de los pasos hechos' });
    db(req).prepare('UPDATE metas SET avance_manual = ? WHERE id = ?').run(avance, m.id);
    res.status(204).end();
  });

  r.post('/metas/:id/pasos', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    const t = texto(req.body?.texto, 300);
    if (!t) return res.status(400).json({ error: 'Falta el texto del paso' });
    const orden = db(req).prepare('SELECT coalesce(max(orden), 0) + 1 o FROM meta_pasos WHERE meta_id = ?').get(m.id).o;
    const id = Number(db(req).prepare('INSERT INTO meta_pasos (meta_id, texto, orden) VALUES (?, ?, ?)').run(m.id, t, orden).lastInsertRowid);
    res.status(201).json({ id });
  });

  const buscarPaso = (req, res) => {
    const p = db(req).prepare('SELECT * FROM meta_pasos WHERE id = ? AND meta_id = ?').get(Number(req.params.paso), Number(req.params.id));
    if (!p) res.status(404).json({ error: 'No existe ese paso' });
    return p;
  };

  r.patch('/metas/:id/pasos/:paso', requiereAdmin, (req, res) => {
    const p = buscarPaso(req, res); if (!p) return;
    const b = req.body ?? {};
    const t = 'texto' in b ? texto(b.texto, 300) : p.texto;
    if (!t) return res.status(400).json({ error: 'Falta el texto del paso' });
    if ('hecho' in b && typeof b.hecho !== 'boolean') return res.status(400).json({ error: 'Hecho tiene que ser sí o no' });
    const hecho = 'hecho' in b ? (b.hecho ? 1 : 0) : p.hecho;
    db(req).prepare('UPDATE meta_pasos SET texto = ?, hecho = ? WHERE id = ?').run(t, hecho, p.id);
    res.status(204).end();
  });

  r.delete('/metas/:id/pasos/:paso', requiereAdmin, (req, res) => {
    const p = buscarPaso(req, res); if (!p) return;
    db(req).prepare('DELETE FROM meta_pasos WHERE id = ?').run(p.id);
    res.status(204).end();
  });

  r.post('/metas/:id/notas', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    const t = texto(req.body?.texto, 1000);
    if (!t) return res.status(400).json({ error: 'Falta el texto de la nota' });
    const fecha = vacio(req.body?.fecha) ? hoyAR() : String(req.body.fecha);
    if (!esFechaValida(fecha)) return res.status(400).json({ error: 'La fecha no es válida' });
    const id = Number(db(req).prepare('INSERT INTO meta_notas (meta_id, texto, fecha, admin_id, creada) VALUES (?, ?, ?, ?, ?)')
      .run(m.id, t, fecha, req.sesion.adminId, new Date().toISOString()).lastInsertRowid);
    res.status(201).json({ id });
  });

  r.delete('/metas/:id/notas/:nota', requiereAdmin, (req, res) => {
    const n = db(req).prepare('DELETE FROM meta_notas WHERE id = ? AND meta_id = ?').run(Number(req.params.nota), Number(req.params.id));
    if (!n.changes) return res.status(404).json({ error: 'No existe esa nota' });
    res.status(204).end();
  });

  r.post('/metas/:id/concluir', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    db(req).prepare('UPDATE metas SET concluida_en = coalesce(concluida_en, ?) WHERE id = ?').run(hoyAR(), m.id);
    res.status(204).end();
  });

  r.post('/metas/:id/reabrir', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    db(req).prepare('UPDATE metas SET concluida_en = NULL WHERE id = ?').run(m.id);
    res.status(204).end();
  });

  r.post('/metas/:id/pasar', requiereAdmin, (req, res) => {
    const m = buscar(req, res); if (!m) return;
    if (m.concluida_en) return res.status(409).json({ error: 'La meta ya está concluida' });
    // Una meta de un año viejo viene al actual; si no, al siguiente.
    db(req).prepare('UPDATE metas SET anio = max(anio + 1, ?) WHERE id = ?').run(anioActual(), m.id);
    res.status(204).end();
  });

  return r;
}
