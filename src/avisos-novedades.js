import { etiquetaDia } from './fechas.js';

export function mensajeNovedad({ tipo, que, para, urgente }, appUrl) {
  const lineas = ['Tesoro Eventos: tenés una novedad nueva.', `${tipo}: ${String(que).replace(/\.+$/, '')}.`];
  if (para) lineas.push(`Para el ${etiquetaDia(para)}.`);
  if (urgente) lineas.push('Es urgente.');
  lineas.push(appUrl ? `Entrá a la app para verla: ${appUrl}` : 'Entrá a la app para verla.');
  return lineas.join('\n');
}

export async function avisarAsignados(db, whatsapp, novedadId, personaIds, { appUrl, log = console } = {}) {
  const resultado = { enviados: [], sinAviso: [] };
  if (!personaIds.length) return resultado;
  const nov = db.prepare('SELECT tipo, que, para, urgente FROM novedades WHERE id = ?').get(novedadId);
  const texto = mensajeNovedad(nov, appUrl);
  for (const pid of personaIds) {
    const p = db.prepare('SELECT nombre, telefono, activo FROM personas WHERE id = ?').get(pid);
    if (!p) continue;
    if (!p.activo) { resultado.sinAviso.push({ nombre: p.nombre, motivo: 'dada de baja' }); continue; }
    if (!p.telefono) { resultado.sinAviso.push({ nombre: p.nombre, motivo: 'sin WhatsApp' }); continue; }
    if (!whatsapp) { resultado.sinAviso.push({ nombre: p.nombre, motivo: 'WhatsApp no configurado' }); continue; }
    try {
      await whatsapp.enviar(p.telefono, texto);
      resultado.enviados.push(p.nombre);
    } catch (err) {
      log.error(`No se pudo avisar la novedad ${novedadId} a ${p.nombre}: ${err.message}`);
      resultado.sinAviso.push({ nombre: p.nombre, motivo: err.message });
    }
  }
  return resultado;
}
