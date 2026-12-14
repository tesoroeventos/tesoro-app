// Copias de la hoja de ruta guardadas en el celular para verla sin señal.
// Se guardan pocas (las últimas que se abrieron) para no llenar el lugar que usa la agenda.

export const MAX_COPIAS = 5;
const PREFIJO = 'hoja-lectura-';
const clave = (id) => `${PREFIJO}${id}`;

function copiasGuardadas(almacen) {
  const out = [];
  for (let i = 0; i < almacen.length; i++) {
    const k = almacen.key(i);
    if (!k?.startsWith(PREFIJO)) continue;
    let guardada = 0;
    try { guardada = JSON.parse(almacen.getItem(k))?.guardada ?? 0; } catch { /* copia rota: se va primero */ }
    out.push({ k, guardada });
  }
  return out.sort((a, b) => b.guardada - a.guardada);
}

export function guardarCopia(almacen, id, datos) {
  if (!almacen) return;
  const escribir = (d) => almacen.setItem(clave(id), JSON.stringify({ guardada: Date.now(), datos: d }));
  try { escribir(datos); } catch {
    // Sin lugar: se guarda sin la foto de fondo, que es lo más pesado.
    try { escribir({ ...datos, hoja: { ...datos.hoja, plano: { ...datos.hoja.plano, fondo: null } } }); } catch { almacen.removeItem(clave(id)); }
  }
  copiasGuardadas(almacen).slice(MAX_COPIAS).forEach(({ k }) => almacen.removeItem(k));
}

export function leerCopia(almacen, id) {
  try { return JSON.parse(almacen?.getItem(clave(id)))?.datos ?? null; } catch { return null; }
}

export function borrarCopia(almacen, id) {
  try { almacen?.removeItem(clave(id)); } catch { /* nada */ }
}
