// Notificaciones push a los celulares de los socios (web-push con claves VAPID).
import { setVapidDetails, sendNotification } from 'web-push';

// Arma el cliente de push desde las variables de entorno. Sin claves no hay push: devuelve null.
export function crearPush({ publica, privada, asunto }) {
  if (!publica || !privada) return null;
  setVapidDetails(asunto, publica, privada);
  return {
    clavePublica: publica,
    enviar: (suscripcion, datos) => sendNotification(suscripcion, JSON.stringify(datos), { TTL: 60 * 60 * 24, urgency: 'high' }),
  };
}

// Manda el aviso a todas las suscripciones. Las vencidas (404/410) se borran; los demás errores solo se anotan.
export async function avisarSocios(db, push, datos) {
  if (!push) return;
  const subs = db.prepare('SELECT id, endpoint, p256dh, auth FROM suscripciones_push').all();
  await Promise.all(subs.map(async (s) => {
    try {
      await push.enviar({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, datos);
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) db.prepare('DELETE FROM suscripciones_push WHERE id = ?').run(s.id);
      else console.warn(`No se pudo mandar un aviso push (${e.statusCode ?? e.message})`);
    }
  }));
}
