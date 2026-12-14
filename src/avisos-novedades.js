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
  const envios = [];
  for (const pid of personaIds) {
    const p = db.prepare('SELECT nombre, telefono, activo FROM personas WHERE id = ?').get(pid);
    if (!p) continue;
    if (!p.activo) { resultado.sinAviso.push({ nombre: p.nombre, motivo: 'dada de baja' }); continue; }
    if (!p.telefono) { resultado.sinAviso.push({ nombre: p.nombre, motivo: 'sin WhatsApp' }); continue; }
    if (!whatsapp) { resultado.sinAviso.push({ nombre: p.nombre, motivo: 'WhatsApp no configurado' }); continue; }
    envios.push({ nombre: p.nombre, promesa: whatsapp.enviar(p.telefono, texto) });
  }
  // En paralelo: con UltraMsg lento la espera total es la del más lento, no la suma.
  const resultados = await Promise.allSettled(envios.map((e) => e.promesa));
  resultados.forEach((r, i) => {
    const { nombre } = envios[i];
    if (r.status === 'fulfilled') resultado.enviados.push(nombre);
    else {
      log.error(`No se pudo avisar la novedad ${novedadId} a ${nombre}: ${r.reason?.message}`);
      resultado.sinAviso.push({ nombre, motivo: r.reason?.message || 'error' });
    }
  });
  return resultado;
}
