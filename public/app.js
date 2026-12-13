// App Tesoro Eventos: PWA sin framework. Rutas por hash.
import { leerMonto, pesos } from './montos.js';

const raiz = document.getElementById('app');
const dialogo = document.getElementById('dialogo');

/* ---------- guardado local (puede fallar en modo privado) ---------- */
const guardado = {
  leer(clave) { try { return localStorage.getItem(`tesoro.${clave}`); } catch { return null; } },
  escribir(clave, valor) { try { valor == null ? localStorage.removeItem(`tesoro.${clave}`) : localStorage.setItem(`tesoro.${clave}`, valor); } catch { /* sin guardado */ } },
};
const sesion = {
  get token() { return guardado.leer('token'); },
  get rol() { return guardado.leer('rol'); },
  get personaId() { const v = guardado.leer('personaId'); return v ? Number(v) : null; },
  get nombre() { return guardado.leer('nombre'); },
  abrir(token, rol, nombre = null) { guardado.escribir('token', token); guardado.escribir('rol', rol); guardado.escribir('nombre', nombre); },
  cerrar() { ['token', 'rol', 'nombre', 'agenda'].forEach((c) => guardado.escribir(c, null)); },
  elegir(personaId, nombre) { guardado.escribir('personaId', personaId == null ? null : String(personaId)); guardado.escribir('nombre', nombre); },
};
const esSocio = () => sesion.rol === 'admin';

/* ---------- utilidades ---------- */
function el(tag, attrs = {}, ...hijos) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'html') n.innerHTML = v; // solo para íconos propios
    else n.setAttribute(k, v === true ? '' : v);
  }
  for (const h of hijos.flat()) if (h != null && h !== false) n.append(h instanceof Node ? h : String(h));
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
};
const icono = (nombre) => el('span', { 'aria-hidden': 'true', class: 'icono', html: `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONOS[nombre]}</svg>` });

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
function fechaLocal(texto) { const [a, m, d] = texto.split('-').map(Number); return new Date(a, m - 1, d); }
function etiquetaDia(texto) { const f = fechaLocal(texto); return `${DIAS[f.getDay()]} ${String(f.getDate()).padStart(2, '0')}/${String(f.getMonth() + 1).padStart(2, '0')}`; }
function hoyTexto() { const f = new Date(); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; }

let avisoTimer;
function aviso(texto) {
  const a = document.getElementById('aviso');
  a.textContent = texto; a.hidden = false;
  clearTimeout(avisoTimer); avisoTimer = setTimeout(() => { a.hidden = true; }, 3200);
}

class ErrorApi extends Error { constructor(msg, status) { super(msg); this.status = status; } }

async function api(ruta, { metodo = 'GET', cuerpo, archivo } = {}) {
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
    throw new ErrorApi(datos.error || 'Algo falló, probá de nuevo', res.status);
  }
  if (res.status === 204) return null;
  const tipo = res.headers.get('content-type') || '';
  return tipo.includes('application/json') ? res.json() : res;
}

function ir(hash) { if (location.hash === hash) mostrar(); else location.hash = hash; }

/* ---------- diálogo ---------- */
function abrirDialogo(...contenido) {
  dialogo.replaceChildren(...contenido);
  if (!dialogo.open) dialogo.showModal();
}
const cerrarDialogo = () => dialogo.close();
function confirmar(titulo, texto, etiqueta, peligro = false) {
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

/* ---------- ingreso con PIN ---------- */
function pantallaPin() {
  let pin = '';
  const puntos = el('div', { class: 'puntos', 'aria-live': 'polite' });
  const error = el('p', { class: 'error', role: 'alert' });
  const pintar = () => {
    const n = Math.max(4, pin.length);
    puntos.replaceChildren(...Array.from({ length: n }, (_, i) => el('span', { class: i < pin.length ? 'lleno' : '' })));
    puntos.setAttribute('aria-label', `${pin.length} números cargados`);
  };
  const entrar = async () => {
    if (pin.length < 4) { error.textContent = 'El PIN tiene al menos 4 números.'; return; }
    try {
      const r = await api('/ingreso/equipo', { metodo: 'POST', cuerpo: { pin } });
      sesion.abrir(r.token, 'equipo', sesion.nombre);
      ir(sesion.personaId ? '#/' : '#/nombre');
    } catch (e) { error.textContent = e.status === 401 ? 'Ese PIN no es. Pedíselo a Matias o a Lucas.' : e.message; pin = ''; pintar(); }
  };
  const tecla = (t) => {
    error.textContent = '';
    if (t === 'Borrar') pin = pin.slice(0, -1);
    else if (t === 'Entrar') return entrar();
    else if (pin.length < 8) pin += t;
    pintar();
  };
  const teclas = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Borrar', '0', 'Entrar'];
  pintar();
  return el('section', { class: 'ingreso' },
    el('img', { class: 'logo', src: 'iconos/logo.png', alt: 'Tesoro, sonido, iluminación y DJs' }),
    el('h1', { style: 'margin-top: 36px' }, 'Agenda del equipo'),
    el('p', { class: 'subtitulo' }, 'Poné el PIN que te pasaron Matias o Lucas.'),
    puntos,
    el('div', { class: 'teclado' }, teclas.map((t) => el('button', {
      class: t === 'Entrar' ? 'accion entrar' : t === 'Borrar' ? 'accion' : '',
      onclick: () => tecla(t),
    }, t))),
    error,
    el('div', { style: 'flex-grow: 1' }),
    el('a', { class: 'enlace', href: '#/socio', style: 'align-self: center' }, 'Soy socio, entrar con clave'),
  );
}

function pantallaSocio() {
  const error = el('p', { class: 'error', role: 'alert' });
  const usuario = el('input', { name: 'usuario', autocomplete: 'username', autocapitalize: 'none', required: true });
  const clave = el('input', { name: 'clave', type: 'password', autocomplete: 'current-password', required: true });
  const enviar = async (ev) => {
    ev.preventDefault();
    try {
      const r = await api('/ingreso/admin', { metodo: 'POST', cuerpo: { usuario: usuario.value.trim().toLowerCase(), clave: clave.value } });
      sesion.abrir(r.token, 'admin', r.nombre);
      const personas = await api('/personas').catch(() => []);
      const yo = personas.find((p) => p.nombre.toLowerCase() === r.nombre.toLowerCase());
      sesion.elegir(yo ? yo.id : null, r.nombre);
      ir('#/');
    } catch (e) { error.textContent = e.status === 401 ? 'Usuario o clave incorrectos.' : e.message; }
  };
  return el('section', { class: 'ingreso' },
    el('a', { class: 'volver', href: '#/' }, icono('atras'), 'Volver al PIN'),
    el('h1', { style: 'margin-top: 20px' }, 'Entrada de socios'),
    el('p', { class: 'subtitulo' }, 'Para Matias y Lucas.'),
    el('form', { class: 'formulario', style: 'margin-top: 24px', onsubmit: enviar },
      el('label', { class: 'campo' }, 'Usuario', usuario),
      el('label', { class: 'campo' }, 'Clave', clave),
      el('button', { class: 'boton primario ancho', type: 'submit' }, 'Entrar')),
    error,
  );
}

/* ---------- elegir nombre ---------- */
async function pantallaNombre() {
  const personas = await api('/personas');
  let elegido = sesion.personaId;
  const lista = el('div', { class: 'nombres' });
  const boton = el('button', { class: 'boton primario ancho', disabled: !elegido, onclick: () => {
    const p = personas.find((x) => x.id === elegido);
    sesion.elegir(p.id, p.nombre);
    ir('#/');
  } }, 'Ver la agenda');
  const pintar = () => lista.replaceChildren(...personas.map((p) => el('button', {
    class: 'nombre', 'aria-pressed': String(p.id === elegido),
    onclick: () => { elegido = p.id; boton.disabled = false; pintar(); },
  }, el('span', { class: 'inicial', 'aria-hidden': 'true' }, p.nombre[0]), el('span', { style: 'flex-grow: 1' }, p.nombre),
  p.id === elegido ? icono('ok') : null)));
  pintar();
  return el('section', {},
    el('h1', {}, '¿Quién sos?'),
    el('p', { class: 'subtitulo' }, 'Lo elegís una vez y queda guardado en este celular. Así ves tus eventos primero.'),
    personas.length ? lista : el('p', { class: 'vacio' }, 'Todavía no hay personas cargadas. Avisale a Matias o a Lucas.'),
    el('div', { style: 'height: 20px' }),
    boton,
  );
}

/* ---------- agenda ---------- */
let verPasados = false;

async function traerAgenda() {
  const ruta = verPasados && esSocio() ? '/eventos?desde=2000-01-01' : '/eventos';
  try {
    const eventos = await api(ruta);
    if (!verPasados) guardado.escribir('agenda', JSON.stringify({ cuando: new Date().toISOString(), eventos }));
    return { eventos, sinConexion: false };
  } catch (e) {
    if (e instanceof ErrorApi) throw e;
    const viejo = JSON.parse(guardado.leer('agenda') || 'null');
    if (!viejo) throw new Error('No hay conexión y todavía no se guardó ninguna agenda en este celular.');
    return { eventos: viejo.eventos.filter((ev) => ev.fecha >= hoyTexto()), sinConexion: true };
  }
}

const esMio = (ev) => sesion.personaId != null && ev.personal.some((p) => p.id === sesion.personaId);

function filaEvento(ev, mio, actual) {
  return el('a', { class: `evento${ev.estado === 'Cancelado' ? ' cancelado' : ''}`, href: `#/evento/${ev.id}`, 'aria-current': actual ? 'page' : null },
    el('div', { class: 'cuerpo' },
      el('div', { class: 'arriba' }, el('span', { class: 'tipo' }, ev.tipo), el('span', { class: `estado ${ev.estado}` }, ev.estado)),
      ev.lugar ? el('span', { class: 'lugar' }, ev.lugar) : null,
      ev.servicio ? el('span', { class: 'servicio' }, ev.servicio) : null,
      esSocio() ? el('span', { class: 'monto' }, ev.monto == null ? 'Falta monto' : pesos(ev.monto)) : null,
      ev.personal.length ? el('div', { class: 'chips' }, ev.personal.map((p) => el('span', { class: `chip${p.id === sesion.personaId ? ' yo' : ''}` }, p.nombre))) : null),
  );
}

function bloquePorDia(eventos, mio, actualId) {
  const salida = [];
  let dia = null;
  for (const ev of eventos) {
    if (ev.fecha !== dia) { dia = ev.fecha; salida.push(el('div', {}, el('span', { class: `cinta${mio(ev) ? ' mia' : ''}` }, etiquetaDia(ev.fecha)))); }
    salida.push(filaEvento(ev, mio(ev), ev.id === actualId));
  }
  return salida;
}

function menuPrincipal() {
  const lista = el('div', { class: 'menu-lista', hidden: true });
  const opciones = esSocio()
    ? [el('a', { href: '#/ajustes' }, 'Ajustes')]
    : [el('a', { href: '#/nombre' }, 'Cambiar mi nombre')];
  opciones.push(el('button', { onclick: async () => { await api('/salir', { metodo: 'POST' }).catch(() => {}); sesion.cerrar(); ir('#/'); } }, 'Salir'));
  lista.append(...opciones);
  const boton = el('button', { class: 'icono-boton', 'aria-label': 'Menú', 'aria-expanded': 'false', onclick: () => {
    lista.hidden = !lista.hidden; boton.setAttribute('aria-expanded', String(!lista.hidden));
  } }, icono('menu'));
  return el('div', { class: 'menu' }, boton, lista);
}

async function vistaAgenda(actualId = null) {
  const { eventos, sinConexion } = await traerAgenda();
  const saludo = sesion.nombre ? `Hola, ${sesion.nombre}` : 'Agenda';
  const partes = [el('div', { class: 'barra' }, el('h1', { style: 'font-size: 32px' }, saludo), menuPrincipal())];
  if (sinConexion) partes.push(el('p', { class: 'offline' }, 'Sin conexión, mostrando lo último guardado.'));

  const mios = eventos.filter(esMio);
  const resto = eventos.filter((ev) => !esMio(ev));
  if (!eventos.length) {
    partes.push(el('p', { class: 'vacio' }, esSocio() ? 'No hay eventos cargados. Cargá el primero con el botón de abajo.' : 'No hay eventos cargados por ahora.'));
  } else {
    if (mios.length) partes.push(el('h2', { class: 'seccion' }, 'Mis eventos'), ...bloquePorDia(mios, () => true, actualId));
    if (resto.length) partes.push(el('h2', { class: 'seccion' }, mios.length ? 'Resto de la agenda' : 'Agenda'), ...bloquePorDia(resto, () => false, actualId));
  }
  if (esSocio()) {
    partes.push(el('button', { class: 'enlace', onclick: () => { verPasados = !verPasados; mostrar(); } }, verPasados ? 'Ocultar los eventos pasados' : 'Ver también los eventos pasados'));
    partes.push(el('a', { class: 'boton primario flotante', href: '#/evento/nuevo' }, icono('mas'), 'Cargar evento'));
  }
  return el('section', { class: 'agenda', style: esSocio() ? 'padding-bottom: 88px' : null }, partes);
}

/* ---------- detalle ---------- */
function nombreDeArchivo(res, porDefecto) {
  const cd = res.headers.get('content-disposition') || '';
  const utf = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf) return decodeURIComponent(utf[1]);
  const simple = cd.match(/filename="?([^";]+)"?/i);
  return simple ? simple[1] : porDefecto;
}

async function bajarRider(id, boton) {
  boton.disabled = true;
  try {
    const res = await api(`/eventos/${id}/rider`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = el('a', { href: url, download: nombreDeArchivo(res, 'rider') });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) { aviso(e instanceof ErrorApi ? e.message : 'Sin conexión: el rider se baja cuando vuelva la señal.'); }
  boton.disabled = false;
}

async function vistaDetalle(id) {
  const ev = await api(`/eventos/${id}`);
  const mio = esMio(ev);
  const datos = [['Cliente', ev.cliente], ['Lugar', ev.lugar], ['Servicio', ev.servicio], ['Vehículo', ev.vehiculo], ['Notas', ev.observaciones]];
  if (esSocio()) datos.push(['Monto', ev.monto == null ? 'Falta cargar' : pesos(ev.monto)]);
  const botonRider = ev.tieneRider ? el('button', { class: 'boton primario ancho', onclick: (e) => bajarRider(ev.id, e.currentTarget) }, icono('bajar'), 'Bajar rider') : null;
  return el('section', { class: 'detalle' },
    el('a', { class: 'volver', href: '#/' }, icono('atras'), 'Agenda'),
    el('div', {}, el('span', { class: `cinta${mio ? ' mia' : ''}` }, etiquetaDia(ev.fecha))),
    el('h1', {}, ev.tipo),
    el('span', { class: `estado ${ev.estado}`, style: 'font-size: 15px' }, ev.estado),
    el('dl', { class: 'datos' }, datos.filter(([, v]) => v).flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
    el('h2', { class: 'seccion', style: 'font-size: 20px' }, 'Van'),
    ev.personal.length
      ? el('div', { class: 'chips' }, ev.personal.map((p) => el('span', { class: `chip${p.id === sesion.personaId ? ' yo' : ''}`, style: 'font-size: 15px; padding: 6px 12px' },
        esSocio() && p.monto ? `${p.nombre}, ${pesos(p.monto)}` : p.nombre)))
      : el('p', { class: 'vacio' }, 'Todavía no hay nadie asignado.'),
    el('div', { class: 'acciones' },
      ev.tieneRider && esSocio() && ev.riderNombre ? el('p', { class: 'archivo' }, ev.riderNombre) : null,
      botonRider,
      !ev.tieneRider ? el('p', { class: 'archivo' }, 'Este evento todavía no tiene rider.') : null,
      esSocio() ? el('a', { class: 'boton borde ancho', href: `#/evento/${ev.id}/editar` }, 'Editar evento') : null),
  );
}

/* ---------- formulario de evento (socios) ---------- */
async function vistaFormulario(id) {
  const [personas, ev] = await Promise.all([api('/personas'), id ? api(`/eventos/${id}`) : null]);
  const activas = personas.filter((p) => p.activo);
  const porId = new Map(personas.map((p) => [p.id, p]));
  let personal = ev ? ev.personal.map((p) => ({ id: p.id, monto: p.monto })) : [];
  let archivoNuevo = null;
  let quitarRider = false;
  const error = el('p', { class: 'error', role: 'alert' });

  const campo = (etiqueta, nombre, valor, extra = {}) => el('label', { class: 'campo' }, etiqueta,
    el('input', { name: nombre, value: valor ?? '', ...extra }));
  const estado = el('select', { name: 'estado' }, ['Confirmado', 'Pendiente', 'Tentativo', 'Cancelado'].map((e) => el('option', { value: e, selected: (ev?.estado ?? 'Confirmado') === e }, e)));
  const observaciones = el('textarea', { name: 'observaciones' }, ev?.observaciones ?? '');

  const listaPersonal = el('div');
  const selector = el('select', { 'aria-label': 'Agregar persona', onchange: () => {
    const pid = Number(selector.value);
    if (pid) { personal.push({ id: pid, monto: porId.get(pid).tarifa }); pintarPersonal(); }
  } });
  function pintarPersonal() {
    listaPersonal.replaceChildren(...personal.map((item) => {
      const p = porId.get(item.id);
      const quitar = el('button', { type: 'button', class: 'quitar', 'aria-label': `Quitar a ${p.nombre}`, onclick: () => { personal = personal.filter((x) => x !== item); pintarPersonal(); } }, icono('cruz'));
      if (p.es_socio) return el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre), el('span', { class: 'socio' }, 'Socio, va por el 50/50'), quitar);
      const input = el('input', { inputmode: 'numeric', 'aria-label': `Monto de ${p.nombre}`, value: item.monto == null ? '' : pesos(item.monto),
        onfocus: (e) => { e.target.value = item.monto ?? ''; },
        onblur: (e) => { item.monto = leerMonto(e.target.value); if (!Number.isNaN(item.monto)) e.target.value = item.monto == null ? '' : pesos(item.monto); } });
      return el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre, p.activo ? '' : ' (de baja)'), input, quitar);
    }));
    const usados = new Set(personal.map((x) => x.id));
    selector.replaceChildren(el('option', { value: '' }, 'Agregar persona…'), ...activas.filter((p) => !usados.has(p.id)).map((p) => el('option', { value: p.id }, p.nombre)));
  }
  pintarPersonal();

  const entradaArchivo = el('input', { type: 'file', accept: 'application/pdf,image/jpeg,image/png,image/webp', hidden: true, onchange: () => {
    archivoNuevo = entradaArchivo.files[0] || null; pintarRider();
  } });
  const zonaRider = el('div', { style: 'display: flex; flex-direction: column; gap: 8px' });
  function pintarRider() {
    const actual = archivoNuevo ? archivoNuevo.name : (!quitarRider && ev?.tieneRider ? ev.riderNombre || 'Rider cargado' : null);
    zonaRider.replaceChildren(
      actual ? el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p', style: 'font-size: 15px' }, actual),
        el('button', { type: 'button', class: 'quitar', 'aria-label': 'Quitar el rider', onclick: () => { if (archivoNuevo) { archivoNuevo = null; entradaArchivo.value = ''; } else quitarRider = true; pintarRider(); } }, icono('cruz'))) : null,
      el('button', { type: 'button', class: 'subir', onclick: () => entradaArchivo.click() }, icono('subir'), actual ? 'Cambiar el rider' : 'Subir rider (PDF o imagen)'),
    );
  }
  pintarRider();

  const form = el('form', { class: 'formulario' });
  const guardar = async (e) => {
    e.preventDefault();
    error.textContent = '';
    const f = new FormData(form);
    const cuerpo = {
      fecha: f.get('fecha'), estado: f.get('estado'), tipo: f.get('tipo'), cliente: f.get('cliente'), lugar: f.get('lugar'),
      servicio: f.get('servicio'), vehiculo: f.get('vehiculo'), observaciones: f.get('observaciones'),
      monto: leerMonto(f.get('monto')),
      personal: personal.map((x) => ({ persona_id: x.id, monto: x.monto })),
    };
    if (Number.isNaN(cuerpo.monto)) { error.textContent = 'El monto del evento va sin centavos, por ejemplo 900.000.'; return; }
    const malo = personal.find((x) => Number.isNaN(x.monto));
    if (malo) { error.textContent = `El monto de ${porId.get(malo.id).nombre} va sin centavos, por ejemplo 30.000.`; return; }
    if (archivoNuevo && archivoNuevo.size > 15 * 1024 * 1024) { error.textContent = 'El rider pesa más de 15 MB. Probá con uno más liviano.'; return; }
    const boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    let eventoId = id;
    try {
      if (id) await api(`/eventos/${id}`, { metodo: 'PUT', cuerpo });
      else eventoId = (await api('/eventos', { metodo: 'POST', cuerpo })).id;
    } catch (err) {
      error.textContent = err instanceof ErrorApi ? err.message : 'No hay conexión. El evento no se guardó, probá de nuevo.';
      boton.disabled = false;
      return;
    }
    // El evento ya quedó guardado: si falla el rider se avisa, pero nunca se vuelve a crear el evento.
    try {
      if (archivoNuevo) await api(`/eventos/${eventoId}/rider`, { metodo: 'PUT', archivo: archivoNuevo });
      else if (quitarRider) await api(`/eventos/${eventoId}/rider`, { metodo: 'DELETE' });
      aviso(id ? 'Evento guardado' : 'Evento cargado');
    } catch (err) {
      aviso(`El evento se guardó, pero el rider no: ${err instanceof ErrorApi ? err.message : 'no hay conexión'}. Subilo desde Editar.`);
    }
    ir(`#/evento/${eventoId}`);
  };
  form.addEventListener('submit', guardar);

  const borrar = async () => {
    if (!(await confirmar('Borrar evento', 'Se borra el evento con su personal y su rider. No se puede deshacer.', 'Borrar evento', true))) return;
    try { await api(`/eventos/${id}`, { metodo: 'DELETE' }); aviso('Evento borrado'); ir('#/'); } catch (err) { error.textContent = err.message; }
  };

  form.append(...[
    el('div', { class: 'barra' },
      el('a', { class: 'volver', href: id ? `#/evento/${id}` : '#/', style: 'color: var(--niebla)' }, 'Cancelar'),
      el('h1', { style: 'font-size: 26px' }, id ? 'Editar evento' : 'Nuevo evento'),
      el('button', { class: 'boton primario chico', type: 'submit' }, 'Guardar')),
    el('div', { class: 'fila-campos' }, campo('Fecha', 'fecha', ev?.fecha ?? '', { type: 'date', required: true }), el('label', { class: 'campo' }, 'Estado', estado)),
    campo('Tipo de evento', 'tipo', ev?.tipo, { required: true, placeholder: 'Casamiento, cumpleaños de 15, empresa…' }),
    el('div', { class: 'fila-campos' }, campo('Cliente', 'cliente', ev?.cliente), campo('Lugar', 'lugar', ev?.lugar)),
    el('div', { class: 'fila-campos' }, campo('Servicio', 'servicio', ev?.servicio), campo('Vehículo', 'vehiculo', ev?.vehiculo)),
    el('label', { class: 'campo' }, 'Notas para el equipo', observaciones),
    campo('Monto del evento', 'monto', ev?.monto == null ? '' : pesos(ev.monto), { inputmode: 'numeric', placeholder: 'Si no tiene presupuesto, cargalo a mano',
      onblur: (e) => { const m = leerMonto(e.target.value); if (!Number.isNaN(m)) e.target.value = m == null ? '' : pesos(m); } }),
    el('p', { class: 'nota' }, icono('candado'), 'El monto solo lo ven ustedes dos.'),
    el('h2', { class: 'seccion', style: 'font-size: 20px; margin: 8px 0 0' }, 'Personal'),
    listaPersonal,
    el('label', { class: 'campo' }, selector),
    el('h2', { class: 'seccion', style: 'font-size: 20px; margin: 8px 0 0' }, 'Rider'),
    zonaRider, entradaArchivo,
    error,
    id ? el('button', { type: 'button', class: 'boton peligro ancho', onclick: borrar, style: 'margin-top: 12px' }, 'Borrar evento') : null,
  ].filter(Boolean));
  return el('section', {}, form);
}

/* ---------- ajustes (socios) ---------- */
function dialogoPin() {
  const entrada = el('input', { inputmode: 'numeric', autocomplete: 'off', maxlength: '8', 'aria-label': 'PIN nuevo' });
  const error = el('p', { class: 'error', role: 'alert' });
  abrirDialogo(
    el('h2', {}, 'Cambiar PIN del equipo'),
    el('p', {}, 'Todo el equipo va a tener que poner el PIN nuevo. Tiene que tener entre 4 y 8 números.'),
    el('label', { class: 'campo' }, 'PIN nuevo', entrada), error,
    el('div', { class: 'botones' },
      el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Cancelar'),
      el('button', { class: 'boton primario chico', onclick: async () => {
        try { await api('/ajustes/pin', { metodo: 'PUT', cuerpo: { pin: entrada.value.trim() } }); cerrarDialogo(); aviso('PIN cambiado. Pasáselo al equipo.'); } catch (e) { error.textContent = e.message; }
      } }, 'Cambiar PIN')),
  );
}

function dialogoPersona(p, alGuardar) {
  const nombre = el('input', { value: p?.nombre ?? '', required: true, autocapitalize: 'words' });
  const telefono = el('input', { value: p?.telefono ?? '', inputmode: 'tel', placeholder: '549 3487 …' });
  const tarifa = el('input', { value: p ? String(p.tarifa) : '', inputmode: 'numeric', placeholder: '30000' });
  const socio = el('input', { type: 'checkbox', checked: !!p?.es_socio });
  const activa = el('input', { type: 'checkbox', checked: p ? !!p.activo : true });
  const error = el('p', { class: 'error', role: 'alert' });
  abrirDialogo(
    el('h2', {}, p ? p.nombre : 'Agregar persona'),
    el('div', { class: 'formulario' },
      el('label', { class: 'campo' }, 'Nombre', nombre),
      el('label', { class: 'campo' }, 'WhatsApp (con 549 y la característica)', telefono),
      el('label', { class: 'campo' }, 'Tarifa por evento', tarifa),
      el('label', { class: 'casilla' }, socio, 'Es socio (cobra por el 50/50)'),
      p ? el('label', { class: 'casilla' }, activa, 'Activa (aparece para asignar y recibe avisos)') : null),
    error,
    el('div', { class: 'botones' },
      el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Cancelar'),
      el('button', { class: 'boton primario chico', onclick: async () => {
        const t = leerMonto(tarifa.value);
        if (Number.isNaN(t)) { error.textContent = 'La tarifa va sin centavos, por ejemplo 30.000.'; return; }
        const cuerpo = { nombre: nombre.value, telefono: telefono.value, tarifa: t ?? 0, es_socio: socio.checked ? 1 : 0 };
        if (p) cuerpo.activo = activa.checked ? 1 : 0;
        try {
          if (p) await api(`/personas/${p.id}`, { metodo: 'PUT', cuerpo });
          else await api('/personas', { metodo: 'POST', cuerpo });
          cerrarDialogo(); aviso(p ? 'Persona guardada' : 'Persona agregada'); alGuardar();
        } catch (e) { error.textContent = e.message; }
      } }, p ? 'Guardar' : 'Agregar')),
  );
}

async function vistaAjustes() {
  const personas = await api('/personas');
  const recargar = () => mostrar();
  return el('section', {},
    el('a', { class: 'volver', href: '#/' }, icono('atras'), 'Agenda'),
    el('h1', { style: 'margin: 6px 0 18px; font-size: 38px' }, 'Ajustes'),
    el('div', { class: 'tarjeta' },
      el('div', { class: 'fila' }, el('span', { style: 'font-size: 17px; font-weight: 600' }, 'PIN del equipo'),
        el('button', { class: 'boton borde chico', onclick: dialogoPin }, 'Cambiar PIN')),
      el('p', { style: 'margin: 0; font-size: 14px; line-height: 1.4; color: var(--niebla)' }, 'Cuando lo cambian, todo el equipo tiene que poner el PIN nuevo.')),
    el('div', { class: 'barra', style: 'margin: 26px 0 6px' }, el('h2', { style: 'font-size: 24px' }, 'Personas'),
      el('button', { class: 'boton primario chico', onclick: () => dialogoPersona(null, recargar) }, 'Agregar persona')),
    personas.length ? personas.map((p) => el('button', { class: `persona${p.activo ? '' : ' baja'}`, onclick: () => dialogoPersona(p, recargar) },
      el('span', {}, el('span', { class: 'nom' }, p.nombre),
        el('span', { class: 'sub' }, !p.activo ? 'No aparece para asignar' : p.es_socio ? 'Cobra por el 50/50' : `Tarifa ${pesos(p.tarifa)}${p.telefono ? '' : ', sin WhatsApp'}`)),
      !p.activo ? el('span', { class: 'etiqueta baja' }, 'De baja') : p.es_socio ? el('span', { class: 'etiqueta socio' }, 'Socio') : null))
      : el('p', { class: 'vacio' }, 'Todavía no hay nadie. Agregá a las personas del equipo para poder asignarlas.'),
  );
}

/* ---------- ruteo ---------- */
const ancho = () => window.matchMedia('(min-width: 900px)').matches;

async function mostrar() {
  const hash = location.hash || '#/';
  raiz.classList.remove('ancho');
  if (!sesion.token) {
    raiz.replaceChildren(hash === '#/socio' ? pantallaSocio() : pantallaPin());
    return;
  }
  try {
    let vista;
    let m;
    if (hash === '#/socio') { ir('#/'); return; }
    if (hash === '#/nombre') vista = await pantallaNombre();
    else if (!esSocio() && !sesion.personaId) { ir('#/nombre'); return; }
    else if (hash === '#/ajustes' && esSocio()) vista = await vistaAjustes();
    else if (hash === '#/evento/nuevo' && esSocio()) vista = await vistaFormulario(null);
    else if ((m = hash.match(/^#\/evento\/(\d+)\/editar$/)) && esSocio()) vista = await vistaFormulario(Number(m[1]));
    else if ((m = hash.match(/^#\/evento\/(\d+)$/))) {
      const detalle = await vistaDetalle(Number(m[1]));
      if (ancho()) {
        raiz.classList.add('ancho');
        vista = el('div', { class: 'dos-columnas' }, await vistaAgenda(Number(m[1])), detalle);
      } else vista = detalle;
    } else vista = await vistaAgenda();
    raiz.replaceChildren(vista);
    window.scrollTo(0, 0);
  } catch (e) {
    if (e.status === 401) return;
    raiz.replaceChildren(el('section', {},
      el('h1', {}, 'No se pudo cargar'),
      el('p', { class: 'subtitulo' }, e.status === 404 ? 'Ese evento ya no existe.' : !(e instanceof ErrorApi) ? 'No hay conexión. Probá de nuevo cuando vuelva la señal.' : e.message),
      el('div', { style: 'height: 20px' }),
      el('a', { class: 'boton suave', href: '#/' }, 'Volver a la agenda')));
  }
}

window.addEventListener('hashchange', mostrar);
document.addEventListener('click', (e) => {
  if (!e.target.closest('.menu')) document.querySelectorAll('.menu-lista').forEach((m) => { m.hidden = true; });
});
mostrar();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
