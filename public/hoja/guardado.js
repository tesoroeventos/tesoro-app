// Guardado del borrador de la hoja: espera a que se deje de tipear, manda con la versión,
// deja una copia en el celular hasta que el servidor confirma y reintenta sin señal.
import { api, ErrorApi } from '../base.js';

const ESPERA_MS = 800;
const REINTENTO_MS = 10000;
export const clavePendiente = (eventoId) => `hoja-pendiente-${eventoId}`;

export function leerPendiente(eventoId) {
  try { return JSON.parse(localStorage.getItem(clavePendiente(eventoId))); } catch { return null; }
}
export function borrarPendiente(eventoId) {
  try { localStorage.removeItem(clavePendiente(eventoId)); } catch { /* sin almacenamiento */ }
}

// estado: 'guardado' | 'esperando' | 'guardando' | 'sin-senal' | 'error' | 'conflicto'
export function crearGuardador({ eventoId, version, alGuardar = () => {}, alConflicto, alEstado = () => {} }) {
  let ver = version;
  let ultima = null; // última hoja pedida para guardar
  let tanda = 0; // sube con cada cambio, para saber si lo enviado sigue siendo lo último
  let reloj = null;
  let enviando = null;
  let detenido = false;

  const recordar = (hoja) => {
    try { localStorage.setItem(clavePendiente(eventoId), JSON.stringify({ version: ver, hoja })); } catch { /* lleno: queda en memoria */ }
  };

  async function enviar() {
    clearTimeout(reloj); reloj = null;
    if (detenido || !ultima) return;
    if (enviando) { await enviando; if (reloj || !ultima) return; }
    const miTanda = tanda;
    const hoja = ultima;
    alEstado('guardando');
    enviando = (async () => {
      try {
        const r = await api(`/eventos/${eventoId}/hoja`, { metodo: 'PUT', cuerpo: { contenido: hoja, version: ver } });
        ver = r.version;
        alGuardar(ver);
        if (miTanda === tanda) { ultima = null; borrarPendiente(eventoId); alEstado('guardado'); } else recordar(ultima);
      } catch (e) {
        if (e instanceof ErrorApi && e.status === 409) {
          detenido = true;
          alEstado('conflicto');
          alConflicto({ mia: ultima, suya: e.datos?.contenido, version: e.datos?.version });
        } else if (e instanceof ErrorApi) {
          alEstado('error', e.message);
        } else {
          alEstado('sin-senal');
          reloj = setTimeout(enviar, REINTENTO_MS);
        }
      }
    })();
    await enviando;
    enviando = null;
    if (ultima && !reloj && !detenido && miTanda !== tanda) await enviar();
  }

  return {
    cambio(hoja) {
      ultima = structuredClone(hoja);
      tanda += 1;
      recordar(ultima);
      if (detenido) return;
      alEstado('esperando');
      clearTimeout(reloj);
      reloj = setTimeout(enviar, ESPERA_MS);
    },
    ahora: () => enviar(),
    pendiente: () => !!ultima || !!enviando,
    version: () => ver,
    // Después de un conflicto: sigue desde la versión del servidor (y, si se eligió lo propio, lo manda).
    retomar(nuevaVersion, hojaAMandar = null) {
      ver = nuevaVersion;
      detenido = false;
      if (hojaAMandar) { ultima = structuredClone(hojaAMandar); tanda += 1; recordar(ultima); return enviar(); }
      ultima = null; borrarPendiente(eventoId); alEstado('guardado');
      return Promise.resolve();
    },
    detener() { detenido = true; clearTimeout(reloj); },
  };
}
