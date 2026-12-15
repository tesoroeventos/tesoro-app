import { domingoDeSemana, etiquetaDia } from './fechas.js';

const LINEA = '━━━━━━━━━━━━━━';

function armarMensaje(eventos) {
  let msg = `*🎵 TESORO EVENTOS*\n_Tus eventos de esta semana:_\n${LINEA}\n`;
  eventos.forEach((ev, i) => {
    msg += `\n📅 *${etiquetaDia(ev.fecha)}*\n🎤 ${ev.tipo}\n`;
    if (ev.lugar) msg += `📍 ${ev.lugar}\n`;
    if (ev.servicio) msg += `🔧 ${ev.servicio}\n`;
    if (ev.vehiculo) msg += `🚐 ${ev.vehiculo}\n`;
    if (ev.conHoja) msg += '🗺️ Tiene hoja de ruta: mirala en la app\n';
    if (i < eventos.length - 1) msg += '─────────\n';
  });
  msg += `\n${LINEA}\n📦 No te olvides de reservar tu equipamiento`;
  return msg;
}

export function construirResumenes(db, hoy) {
  const filas = db.prepare(`SELECT p.id AS personaId, p.nombre, p.telefono, e.fecha, e.tipo, e.lugar, e.servicio, e.vehiculo,
      EXISTS(SELECT 1 FROM hojas_ruta h WHERE h.evento_id = e.id AND h.publicada IS NOT NULL) AS conHoja
    FROM asignaciones a
    JOIN eventos e ON e.id = a.evento_id
    JOIN personas p ON p.id = a.persona_id
    WHERE e.fecha >= ? AND e.fecha <= ? AND e.estado != 'Cancelado' AND (e.origen IS NULL OR e.origen != 'finanzas-2026')
      AND p.activo = 1 AND p.telefono IS NOT NULL AND p.telefono != ''
    ORDER BY p.nombre COLLATE NOCASE, e.fecha, e.id`).all(hoy, domingoDeSemana(hoy));
  const porPersona = new Map();
  for (const f of filas) {
    if (!porPersona.has(f.personaId)) porPersona.set(f.personaId, { personaId: f.personaId, nombre: f.nombre, telefono: f.telefono, eventos: [] });
    porPersona.get(f.personaId).eventos.push(f);
  }
  return [...porPersona.values()].map((p) => ({ personaId: p.personaId, nombre: p.nombre, telefono: p.telefono, mensaje: armarMensaje(p.eventos) }));
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// El resumen se puede apagar desde Ajustes (por ejemplo, mientras la planilla vieja sigue mandando el suyo).
export const resumenEncendido = (db) => db.prepare("SELECT valor FROM ajustes WHERE clave = 'resumen_whatsapp'").get()?.valor !== 'no';

export async function enviarResumenes(db, whatsapp, hoy, { pausaMs = 1000, log = console } = {}) {
  if (!resumenEncendido(db)) {
    log.info('Resumen de WhatsApp apagado desde Ajustes: no se mandó nada');
    return { enviados: 0, fallidos: 0, apagado: true };
  }
  let enviados = 0;
  let fallidos = 0;
  for (const r of construirResumenes(db, hoy)) {
    try {
      await whatsapp.enviar(r.telefono, r.mensaje);
      enviados += 1;
    } catch (err) {
      fallidos += 1;
      log.error(`No se pudo mandar el resumen a ${r.nombre}: ${err.message}`);
    }
    if (pausaMs) await esperar(pausaMs);
  }
  log.info(`Resumen de WhatsApp ${hoy}: ${enviados} enviados, ${fallidos} con error`);
  return { enviados, fallidos };
}
