// Guardado del borrador de la hoja: espera a que se deje de tipear, manda con la versión,
// deja una copia en el celular hasta que el servidor confirma y reintenta sin señal.
// Un solo envío a la vez y un solo guardador por hoja (abrir de nuevo frena al anterior).
// No usa el DOM: `pedir(hoja, version)` hace el PUT y se puede reemplazar en los tests.

export const clavePendiente = (eventoId) => `hoja-pendiente-${eventoId}`;
const almacen = () => (typeof localStorage === 'undefined' ? null : localStorage);

export function leerPendiente(eventoId) {
  try { return JSON.parse(almacen()?.getItem(clavePendiente(eventoId))); } catch { return null; }
}
export function borrarPendiente(eventoId) {
  try { almacen()?.removeItem(clavePendiente(eventoId)); } catch { /* sin almacenamiento */ }
}

const activos = new Map();

// Antes de abrir el editor de nuevo: deja terminar el envío en curso del guardador anterior y lo frena.
export async function frenarGuardador(eventoId) {
  const g = activos.get(eventoId);
  if (g) await g.soltar();
}

// estado: 'guardado' | 'esperando' | 'guardando' | 'sin-senal' | 'error' | 'conflicto'
export function crearGuardador({ eventoId, version, pedir, esperaMs = 800, reintentoMs = 10000, alGuardar = () => {}, alConflicto = () => {}, alEstado = () => {} }) {
  activos.get(eventoId)?.detener();

  let ver = version;
  let ultima = null; // última hoja sin confirmar por el servidor
  let tanda = 0; // sube con cada cambio
  let reloj = null;
  let enVuelo = null; // promesa del envío en curso (uno solo a la vez)
  let detenido = false;

  const recordar = (hoja) => {
    try { almacen()?.setItem(clavePendiente(eventoId), JSON.stringify({ version: ver, hoja })); } catch { /* lleno: queda en memoria */ }
  };

  // Manda hasta que no quede nada nuevo. Lo que se cambia mientras viaja un envío sale en la vuelta siguiente.
  async function vaciar() {
    while (ultima && !detenido) {
      const miTanda = tanda;
      const hoja = ultima;
      clearTimeout(reloj); reloj = null;
      alEstado('guardando');
      try {
        const r = await pedir(hoja, ver);
        if (detenido) return;
        ver = r.version;
        alGuardar(ver);
        if (miTanda === tanda) { ultima = null; borrarPendiente(eventoId); alEstado('guardado'); } else recordar(ultima);
      } catch (e) {
        if (detenido) return;
        if (e?.status === 409) {
          detenido = true;
          alEstado('conflicto');
          alConflicto({ mia: ultima, suya: e.datos?.contenido, version: e.datos?.version });
        } else if (e?.status) {
          alEstado('error', e.message);
        } else {
          alEstado('sin-senal');
          reloj = setTimeout(enviar, reintentoMs);
        }
        return;
      }
    }
  }

  function enviar() {
    clearTimeout(reloj); reloj = null;
    if (enVuelo) return enVuelo;
    if (detenido || !ultima) return Promise.resolve();
    enVuelo = vaciar().finally(() => { enVuelo = null; });
    return enVuelo;
  }

  const g = {
    cambio(hoja) {
      ultima = structuredClone(hoja);
      tanda += 1;
      recordar(ultima);
      if (detenido) return;
      if (enVuelo) return; // sale cuando termine el envío en curso
      alEstado('esperando');
      clearTimeout(reloj);
      reloj = setTimeout(enviar, esperaMs);
    },
    // Manda ya lo que falte y espera. Sin señal lo intenta una vez y queda el reintento.
    async ahora() {
      if (enVuelo) await enVuelo;
      if (ultima && !detenido) await enviar();
    },
    pendiente: () => !!ultima || !!enVuelo,
    version: () => ver,
    // Después de un conflicto: sigue desde la versión del servidor (y, si se eligió lo propio, lo manda).
    retomar(nuevaVersion, hojaAMandar = null) {
      ver = nuevaVersion;
      detenido = false;
      activos.set(eventoId, g);
      if (hojaAMandar) { ultima = structuredClone(hojaAMandar); tanda += 1; recordar(ultima); return enviar(); }
      ultima = null; borrarPendiente(eventoId); alEstado('guardado');
      return Promise.resolve();
    },
    async soltar() {
      clearTimeout(reloj); reloj = null;
      if (enVuelo) await enVuelo.catch(() => {});
      g.detener();
    },
    detener() {
      detenido = true; clearTimeout(reloj); reloj = null;
      if (activos.get(eventoId) === g) activos.delete(eventoId);
    },
  };
  activos.set(eventoId, g);
  return g;
}
