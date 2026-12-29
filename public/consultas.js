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

export async function tarjetaAvisos() {
  const estado = el('p', { style: 'margin: 0; font-size: 14px; line-height: 1.4; color: var(--niebla)' });
  const boton = el('button', { class: 'boton borde chico' });
  const tarjeta = el('div', { class: 'tarjeta', style: 'margin-top: 12px' },
    el('div', { class: 'fila' }, el('span', { style: 'font-size: 17px; font-weight: 600' }, 'Avisos en este celular'), boton), estado);
  const soporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let clave = null;
  try { clave = (await api('/push/clave')).publica; } catch { /* sin conexión: se muestra como no disponible */ }
  const pintar = async () => {
    boton.hidden = false;
    if (!clave) { boton.hidden = true; estado.textContent = 'Falta configurar los avisos en el servidor.'; return; }
    if (!soporta) {
      boton.hidden = true;
      estado.textContent = esIphone() && !instalada() ? 'En iPhone, agregá la app a la pantalla de inicio (Compartir, Agregar a inicio) y abrila desde ahí.' : 'Este navegador no permite avisos.';
      return;
    }
    if (Notification.permission === 'denied') { boton.hidden = true; estado.textContent = 'Los avisos están bloqueados para esta página. Se habilitan desde los ajustes del navegador.'; return; }
    const sus = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    boton.textContent = sus ? 'Dejar de recibir' : 'Recibir avisos';
    estado.textContent = sus ? 'Activados: te avisa cuando un cliente pregunta por una fecha en WhatsApp.' : 'Te avisa cuando un cliente pregunta por una fecha en el WhatsApp del bot.';
  };
  boton.onclick = async () => {
    boton.disabled = true;
    try {
      const reg = await navigator.serviceWorker.ready;
      const actual = await reg.pushManager.getSubscription();
      if (actual) {
        await api('/push/suscripciones', { metodo: 'DELETE', cuerpo: { endpoint: actual.endpoint } });
        await actual.unsubscribe();
        aviso('Ya no vas a recibir avisos en este celular');
      } else {
        if ((await Notification.requestPermission()) !== 'granted') { await pintar(); return; }
        const sus = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: deBase64(clave) });
        await api('/push/suscripciones', { metodo: 'POST', cuerpo: sus.toJSON() });
        aviso('Listo: vas a recibir avisos en este celular');
      }
    } catch (e) { fallo(e); } finally { boton.disabled = false; await pintar(); }
  };
  await pintar();
  return tarjeta;
}
