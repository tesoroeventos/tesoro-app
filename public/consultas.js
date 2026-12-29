// Consultas del bot de WhatsApp y avisos push en este celular (solo socios).
import { el, icono, aviso, ErrorApi, api, ir } from './base.js';
import { etiquetaDia } from './fechas-app.js';

const fallo = (e) => aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.');
const linkWhatsApp = (numero) => `https://wa.me/${String(numero).replace(/\D/g, '')}`;
const hora = (iso) => new Date(iso).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export async function vistaConsultas() {
  const lista = await api('/consultas');
  const pendientes = lista.filter((c) => !c.atendida);
  const atendidas = lista.filter((c) => c.atendida);
  const tarjeta = (c) => el('div', { class: `tarjeta consulta${c.atendida ? ' atendida' : ''}` },
    el('div', { class: 'fila' },
      el('strong', { style: 'font-size: 18px' }, c.fecha ? etiquetaDia(c.fecha) : (c.fechaTexto ?? 'Sin fecha')),
      c.disponibilidad ? el('span', { class: 'marca-disp' }, c.disponibilidad) : null),
    c.mensaje ? el('p', { class: 'consulta-mensaje' }, c.mensaje) : null,
    c.conversacion?.length ? el('details', { class: 'conversacion' },
      el('summary', {}, `Ver conversación (${c.conversacion.length === 1 ? '1 mensaje' : `${c.conversacion.length} mensajes`})`),
      c.conversacion.map((m) => el('div', { class: `charla charla-${m.rol}` },
        el('span', { class: 'charla-quien' }, m.rol === 'bot' ? 'Bot' : 'Cliente', el('span', { class: 'charla-hora' }, hora(m.hora))),
        el('p', {}, m.texto)))) : null,
    el('div', { class: 'fila consulta-pie' },
      el('a', { class: 'boton borde chico', href: linkWhatsApp(c.numero), target: '_blank', rel: 'noopener' }, `Escribir a ${c.numero}`),
      c.atendida
        ? el('span', { class: 'sub' }, `Atendida ${hora(c.atendidaEn)}`)
        : el('button', { class: 'boton primario chico', onclick: async (e) => {
          e.target.disabled = true;
          try { await api(`/consultas/${c.id}/atendida`, { metodo: 'POST' }); aviso('Consulta atendida'); ir('#/consultas'); } catch (er) { fallo(er); e.target.disabled = false; }
        } }, 'Atendida')),
    el('span', { class: 'sub' }, `Llegó ${hora(c.recibida)}`));
  return el('section', {},
    el('a', { class: 'volver', href: '#/' }, icono('atras'), 'Agenda'),
    el('h1', { style: 'margin: 6px 0 12px; font-size: 34px' }, 'Consultas de WhatsApp'),
    pendientes.length ? pendientes.map(tarjeta) : el('p', { class: 'vacio' }, 'No hay consultas sin atender.'),
    atendidas.length ? [el('h2', { class: 'seccion' }, 'Ya atendidas'), atendidas.map(tarjeta)] : null);
}

// Acceso en la agenda cuando hay consultas sin atender.
export async function accesoConsultas() {
  try {
    const n = (await api('/consultas')).filter((c) => !c.atendida).length;
    if (!n) return null;
    return el('a', { class: 'acceso aviso-consultas', href: '#/consultas' },
      el('span', {}, el('span', { class: 'acceso-titulo' }, n === 1 ? '1 consulta de WhatsApp sin atender' : `${n} consultas de WhatsApp sin atender`),
        el('span', { class: 'acceso-detalle' }, 'Clientes que preguntaron por una fecha')),
      el('span', { class: 'acceso-numero' }, String(n)));
  } catch { return null; }
}

/* ---------- avisos push en este celular ---------- */
const deBase64 = (b64) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};
const esIphone = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
const instalada = () => window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true;

// La tarjeta se devuelve enseguida y se completa después: Ajustes nunca espera al service worker.
export function tarjetaAvisos() {
  const estado = el('p', { style: 'margin: 0; font-size: 14px; line-height: 1.4; color: var(--niebla)' }, 'Revisando los avisos de este celular…');
  const boton = el('button', { class: 'boton borde chico', hidden: true });
  const tarjeta = el('div', { class: 'tarjeta', style: 'margin-top: 12px' },
    el('div', { class: 'fila' }, el('span', { style: 'font-size: 17px; font-weight: 600' }, 'Avisos en este celular'), boton), estado,
    el('a', { href: '#/consultas', style: 'font-size: 14px' }, 'Ver las consultas de WhatsApp'));
  const soporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let clave;
  const decir = (t) => { estado.textContent = t; };
  // El registro del service worker, sin colgarse si no hay ninguno activo.
  const registro = async () => {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 4000))]);
    return reg ?? (await navigator.serviceWorker.getRegistration()) ?? null;
  };
  const mismaClave = (sus) => {
    const k = sus.options?.applicationServerKey;
    if (!k) return true;
    const a = new Uint8Array(k); const b = deBase64(clave);
    return a.length === b.length && a.every((x, i) => x === b[i]);
  };
  const pintar = async () => {
    boton.hidden = true;
    try {
      if (clave === undefined) clave = (await api('/push/clave')).publica;
    } catch { decir('No se pudo revisar: sin conexión.'); clave = undefined; return; }
    if (!clave) { decir('Falta configurar los avisos en el servidor.'); return; }
    if (!soporta) {
      decir(esIphone() && !instalada() ? 'En iPhone o iPad, agregá la app a la pantalla de inicio (Compartir, Agregar a inicio) y abrila desde ahí.' : 'Este navegador no permite avisos. En iPhone hace falta iOS 16.4 o más nuevo.');
      return;
    }
    if (Notification.permission === 'denied') { decir('Los avisos están bloqueados para esta página. Se habilitan desde los ajustes del navegador.'); return; }
    try {
      const reg = await registro();
      if (!reg) { decir('La app todavía se está instalando en este celular. Volvé a entrar en un rato.'); return; }
      let sus = await reg.pushManager.getSubscription();
      // Si cambiaron las claves del servidor, la suscripción vieja no sirve: se rehace.
      if (sus && !mismaClave(sus)) { await sus.unsubscribe(); sus = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64(clave) }); }
      if (sus) {
        // El servidor es el que manda: se le vuelve a avisar cada vez (no duplica).
        try { await api('/push/suscripciones', { metodo: 'POST', cuerpo: sus.toJSON() }); } catch { decir('No se pudo confirmar con el servidor. Probá de nuevo con conexión.'); boton.textContent = 'Dejar de recibir'; boton.hidden = false; return; }
      }
      boton.textContent = sus ? 'Dejar de recibir' : 'Recibir avisos';
      boton.hidden = false;
      decir(sus ? 'Activados: te avisa cuando un cliente pregunta por una fecha en WhatsApp.' : 'Te avisa cuando un cliente pregunta por una fecha en el WhatsApp del bot.');
    } catch { decir('No se pudieron revisar los avisos en este celular.'); }
  };
  boton.onclick = async () => {
    boton.disabled = true;
    try {
      const reg = await registro();
      if (!reg) return;
      const actual = await reg.pushManager.getSubscription();
      if (actual) {
        await api('/push/suscripciones', { metodo: 'DELETE', cuerpo: { endpoint: actual.endpoint } });
        await actual.unsubscribe();
        aviso('Ya no vas a recibir avisos en este celular');
      } else {
        if ((await Notification.requestPermission()) !== 'granted') return;
        const sus = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64(clave) });
        try { await api('/push/suscripciones', { metodo: 'POST', cuerpo: sus.toJSON() }); } catch (e) { await sus.unsubscribe(); throw e; }
        aviso('Listo: vas a recibir avisos en este celular');
      }
    } catch (e) { fallo(e); } finally { boton.disabled = false; pintar(); }
  };
  pintar();
  return tarjeta;
}

// Al salir, el celular deja de recibir avisos. Devuelve el endpoint para que el servidor lo borre (o null).
export async function soltarAvisos() {
  try {
    if (!('serviceWorker' in navigator)) return null;
    const reg = await navigator.serviceWorker.getRegistration();
    const sus = await reg?.pushManager?.getSubscription();
    if (!sus) return null;
    const endpoint = sus.endpoint;
    await sus.unsubscribe();
    return endpoint;
  } catch { return null; }
}
