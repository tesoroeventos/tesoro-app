// Piezas compartidas por las pantallas de la app.
const dialogo = document.getElementById('dialogo');

/* ---------- guardado local (puede fallar en modo privado) ---------- */
export const guardado = {
  leer(clave) { try { return localStorage.getItem(`tesoro.${clave}`); } catch { return null; } },
  escribir(clave, valor) { try { valor == null ? localStorage.removeItem(`tesoro.${clave}`) : localStorage.setItem(`tesoro.${clave}`, valor); } catch { /* sin guardado */ } },
};
export const sesion = {
  get token() { return guardado.leer('token'); },
  get rol() { return guardado.leer('rol'); },
  get personaId() { const v = guardado.leer('personaId'); return v ? Number(v) : null; },
  get nombre() { return guardado.leer('nombre'); },
  abrir(token, rol, nombre = null) { guardado.escribir('token', token); guardado.escribir('rol', rol); guardado.escribir('nombre', nombre); },
  cerrar() { ['token', 'rol', 'nombre', 'agenda'].forEach((c) => guardado.escribir(c, null)); },
  elegir(personaId, nombre) { guardado.escribir('personaId', personaId == null ? null : String(personaId)); guardado.escribir('nombre', nombre); },
};
export const esSocio = () => sesion.rol === 'admin';

/* ---------- utilidades ---------- */
export function el(tag, attrs = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v; // solo para íconos propios
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const h of hijos.flat(Infinity)) if (h != null && h !== false) n.append(h instanceof Node ? h : String(h));
  return n;
}

const ICONOS = {
  atras: '<path d="M15 6l-6 6 6 6"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bajar: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  subir: '<path d="M12 16V5M7 10l5-5 5 5M5 20h14"/>',
  candado: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  mas: '<path d="M12 5v14M5 12h14"/>',
  cruz: '<path d="M6 6l12 12M18 6L6 18"/>',
  ok: '<path d="M5 12l5 5 9-10"/>',
  calendario: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  lista: '<path d="M9 7h11M9 12h11M9 17h11"/><path d="M4 7l1 1 2-2M4 12l1 1 2-2M4 17l1 1 2-2"/>',
  hoja: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  plata: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M7 9.5v.01M17 14.5v.01"/>',
  compartir: '<path d="M12 15V4M8 8l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-1"/>',
  engranaje: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
};
export const icono = (nombre) => el('span', { 'aria-hidden': 'true', class: 'icono', html: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONOS[nombre]}</svg>` });


let avisoTimer;
export function aviso(texto, ms = 3200) {
  const a = document.getElementById('aviso');
  a.textContent = texto; a.hidden = false;
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => { a.hidden = true; }, ms);
}

export class ErrorApi extends Error { constructor(msg, status, datos = null) { super(msg); this.status = status; this.datos = datos; } }

export async function api(ruta, { metodo = 'GET', cuerpo, archivo } = {}) {
  const headers = {};
  if (sesion.token) headers.Authorization = `Bearer ${sesion.token}`;
  let body;
  if (archivo) { body = new FormData(); body.append('archivo', archivo); }
  else if (cuerpo !== undefined) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(cuerpo); }
  const res = await fetch(`/api${ruta}`, { method: metodo, headers, body });
  if (res.status === 401 && !ruta.startsWith('/ingreso')) {
    sesion.cerrar();
    ir('#/');
    throw new ErrorApi('Tenés que volver a entrar', 401);
  }
  if (!res.ok) {
    const datos = await res.json().catch(() => ({}));
    throw new ErrorApi(datos.error || 'Algo falló, probá de nuevo', res.status, datos);
  }
  if (res.status === 204) return null;
  const tipo = res.headers.get('content-type') || '';
  return tipo.includes('application/json') ? res.json() : res;
}

export function ir(hash) {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
}

/* ---------- diálogo ---------- */
export function abrirDialogo(...contenido) {
  dialogo.replaceChildren(...contenido);
  if (!dialogo.open) dialogo.showModal();
}
export const cerrarDialogo = () => dialogo.close();
export function confirmar(titulo, texto, etiqueta, peligro = false) {
  return new Promise((resolver) => {
    const fin = (v) => { cerrarDialogo(); resolver(v); };
    abrirDialogo(
      el('h2', {}, titulo), el('p', {}, texto),
      el('div', { class: 'botones' },
        el('button', { class: 'boton suave chico', onclick: () => fin(false) }, 'Cancelar'),
        el('button', { class: `boton chico ${peligro ? 'peligro' : 'primario'}`, onclick: () => fin(true) }, etiqueta)),
    );
  });
}
