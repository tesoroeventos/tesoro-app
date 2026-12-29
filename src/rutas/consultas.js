// Consultas que manda el bot de WhatsApp (con su clave) y suscripciones push de los socios.
import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { requiereAdmin } from '../auth.js';
import { esFechaValida, etiquetaDia } from '../fechas.js';
import { avisarSocios } from '../push.js';

const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function claveCorrecta(recibida, esperada) {
  const a = Buffer.from(String(recibida ?? ''));
  const b = Buffer.from(esperada);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Acepta yyyy-mm-dd o dd/mm/yyyy. Devuelve null si no es una fecha.
function leerFecha(v) {
  const s = texto(v, 40);
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : s;
  return esFechaValida(iso) ? iso : null;
}

const armar = (c, conversacion) => ({ id: c.id, fecha: c.fecha, fechaTexto: c.fecha_texto, numero: c.numero, mensaje: c.mensaje, disponibilidad: c.disponibilidad,
  recibida: c.recibida, atendida: c.atendida_en != null, atendidaEn: c.atendida_en, conversacion });

const ROLES = ['cliente', 'bot'];
const VENTANA_MS = 48 * 3600e3; // la charla se sigue sumando hasta 48 h después de la consulta
const digitos = (v) => String(v ?? '').replace(/\D/g, '');
const horaValida = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : new Date().toISOString());
const leerMensaje = (m) => {
  if (!m || typeof m !== 'object' || !ROLES.includes(m.rol)) return null;
  const t = texto(m.texto, 2000);
  return t ? { rol: m.rol, texto: t, hora: horaValida(m.hora) } : null;
};

export function rutasConsultas({ push, claveBot }) {
  const r = Router();
  const db = (req) => req.app.locals.db;

  // Solo el bot, con su clave.
  const soloBot = (req, res, next) => {
    if (!claveBot) return res.status(503).json({ error: 'Falta configurar CLAVE_BOT en el servidor' });
    if (!claveCorrecta(req.get('X-Clave-Bot'), claveBot)) return res.status(401).json({ error: 'Falta la clave del bot o no es la correcta' });
    next();
  };

  // Cuántos eventos hay en una fecha (sin los cancelados). El bot no ve nada más que el número.
  r.get('/disponibilidad', soloBot, (req, res) => {
    const fecha = leerFecha(req.query.fecha);
    if (!fecha) return res.status(400).json({ error: 'La fecha no es válida' });
    const { n } = db(req).prepare("SELECT count(*) n FROM eventos WHERE fecha = ? AND estado != 'Cancelado'").get(fecha);
    res.json({ fecha, eventos: n });
  });

  r.post('/consultas', soloBot, (req, res) => {
    const b = req.body ?? {};
    const numero = texto(b.numero, 40);
    if (!numero) return res.status(400).json({ error: 'Falta el número del cliente' });
    const fecha = leerFecha(b.fecha);
    const fechaTexto = fecha ? null : texto(b.fecha, 120) || null;
    const recibida = typeof b.timestamp === 'string' && !Number.isNaN(Date.parse(b.timestamp)) ? new Date(b.timestamp).toISOString() : new Date().toISOString();
    const c = { fecha, fechaTexto, numero, mensaje: texto(b.mensaje, 2000), disponibilidad: texto(b.disponibilidad, 60) };
    const id = Number(db(req).prepare(`INSERT INTO consultas_whatsapp (fecha, fecha_texto, numero, mensaje, disponibilidad, recibida, creado)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(c.fecha, c.fechaTexto, c.numero, c.mensaje, c.disponibilidad, recibida, new Date().toISOString()).lastInsertRowid);
    const previos = (Array.isArray(b.historial) ? b.historial.slice(-20) : []).map(leerMensaje).filter(Boolean);
    const insertar = db(req).prepare('INSERT INTO consultas_mensajes (consulta_id, rol, texto, hora) VALUES (?, ?, ?, ?)');
    for (const m of previos) insertar.run(id, m.rol, m.texto, m.hora);
    res.status(201).json({ id });
    // El aviso sale después de responder: si falla, la consulta ya quedó guardada.
    const titulo = c.fecha ? `Consulta por el ${etiquetaDia(c.fecha).replace(/^./, (l) => l.toLowerCase())}`
      : c.fechaTexto ? `Consulta de WhatsApp: ${c.fechaTexto}` : 'Consulta de WhatsApp';
    const disp = c.disponibilidad ? `${c.disponibilidad[0].toUpperCase()}${c.disponibilidad.slice(1)}. ` : '';
    const recorte = c.mensaje.length > 120 ? `${c.mensaje.slice(0, 117)}…` : c.mensaje;
    avisarSocios(db(req), push, { titulo, cuerpo: `${disp}${recorte}`, url: '/#/consultas', tag: `consulta-${id}` })
      .catch((e) => console.warn('Aviso push de consulta:', e.message));
  });

  // Lo que se sigue hablando con ese número: va a todas sus consultas de las últimas 48 h.
  r.post('/consultas/mensajes', soloBot, (req, res) => {
    const m = leerMensaje(req.body);
    const numero = digitos(req.body?.numero);
    if (!m || !numero) return res.status(400).json({ error: 'El mensaje llegó mal armado' });
    const desde = new Date(Date.now() - VENTANA_MS).toISOString();
    const ids = db(req).prepare('SELECT id, numero FROM consultas_whatsapp WHERE recibida >= ?').all(desde)
      .filter((c) => digitos(c.numero) === numero).map((c) => c.id);
    const insertar = db(req).prepare('INSERT INTO consultas_mensajes (consulta_id, rol, texto, hora) VALUES (?, ?, ?, ?)');
    for (const id of ids) insertar.run(id, m.rol, m.texto, m.hora);
    res.json({ guardado: ids.length > 0 });
  });

  r.get('/consultas', requiereAdmin, (req, res) => {
    const pendientes = db(req).prepare('SELECT * FROM consultas_whatsapp WHERE atendida_en IS NULL ORDER BY recibida DESC, id DESC').all();
    const atendidas = db(req).prepare('SELECT * FROM consultas_whatsapp WHERE atendida_en IS NOT NULL ORDER BY atendida_en DESC, id DESC LIMIT 30').all();
    const mensajes = db(req).prepare('SELECT rol, texto, hora FROM consultas_mensajes WHERE consulta_id = ? ORDER BY hora, id');
    res.json([...pendientes, ...atendidas].map((c) => armar(c, mensajes.all(c.id))));
  });

  r.post('/consultas/:id/atendida', requiereAdmin, (req, res) => {
    const r2 = db(req).prepare('UPDATE consultas_whatsapp SET atendida_en = coalesce(atendida_en, ?) WHERE id = ?').run(new Date().toISOString(), Number(req.params.id));
    if (!r2.changes) return res.status(404).json({ error: 'Esa consulta no existe' });
    res.status(204).end();
  });

  r.get('/push/clave', requiereAdmin, (req, res) => res.json({ publica: push?.clavePublica ?? null }));

  r.post('/push/suscripciones', requiereAdmin, (req, res) => {
    const { endpoint, keys } = req.body ?? {};
    if (typeof endpoint !== 'string' || !endpoint.startsWith('https://') || typeof keys?.p256dh !== 'string' || typeof keys?.auth !== 'string') {
      return res.status(400).json({ error: 'La suscripción llegó mal armada' });
    }
    db(req).prepare(`INSERT INTO suscripciones_push (endpoint, p256dh, auth, admin_id, creado) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(endpoint) DO UPDATE SET p256dh = excluded.p256dh, auth = excluded.auth, admin_id = excluded.admin_id`)
      .run(endpoint, keys.p256dh, keys.auth, req.sesion.adminId, new Date().toISOString());
    res.status(204).end();
  });

  r.delete('/push/suscripciones', requiereAdmin, (req, res) => {
    db(req).prepare('DELETE FROM suscripciones_push WHERE endpoint = ?').run(String(req.body?.endpoint ?? ''));
    res.status(204).end();
  });
  return r;
}
