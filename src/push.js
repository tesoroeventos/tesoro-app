// Notificaciones push a los celulares de los socios (web-push con claves VAPID).
import { setVapidDetails, sendNotification } from 'web-push';

// Arma el cliente de push desde las variables de entorno. Sin claves, o con algo mal cargado, no hay push:
// devuelve null y lo anota, pero el resto de la app arranca igual.
export function crearPush({ publica, privada, asunto }) {
  publica = publica?.trim(); privada = privada?.trim(); asunto = asunto?.trim();
  if (!publica || !privada) return null;
  if (asunto && !/^(https|mailto):/i.test(asunto) && !/^[a-z]+:/i.test(asunto)) asunto = `https://${asunto}`;
  try {
    setVapidDetails(asunto, publica, privada);
  } catch (e) {
    console.warn(`Los avisos push no se activaron: ${e.message}`);
    return null;
  }
  return {
    clavePublica: publica,
    enviar: (suscripcion, datos) => sendNotification(suscripcion, JSON.stringify(datos), { TTL: 60 * 60 * 24, urgency: 'high' }),
  };
}

// Manda el aviso a todas las suscripciones. Las vencidas (404/410) se borran; los demás errores solo se anotan.
export async function avisarSocios(db, push, datos) {
  if (!push) return;
  // Solo celulares de socios que siguen existiendo.
  const subs = db.prepare('SELECT id, endpoint, p256dh, auth FROM suscripciones_push WHERE admin_id IN (SELECT id FROM admins)').all();
  await Promise.all(subs.map(async (s) => {
    try {
      await push.enviar({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, datos);
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) db.prepare('DELETE FROM suscripciones_push WHERE id = ?').run(s.id);
      else console.warn(`No se pudo mandar un aviso push (${e.statusCode ?? e.message})`);
    }
  }));
}
