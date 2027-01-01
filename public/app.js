// App Tesoro Eventos: PWA sin framework. Rutas por hash.
import { leerMonto, pesos } from './montos.js';
import { etiquetaDia, hoyTexto } from './fechas-app.js';
import { guardado, sesion, esSocio, el, icono, aviso, ErrorApi, api, ir, abrirDialogo, cerrarDialogo, confirmar } from './base.js';
import { vistaNovedades, vistaNovedad, vistaFormularioNovedad, barraPestanas } from './novedades.js';
import { vistaFinanzas, vistaEventoFinanzas, vistaParaCargar, vistaGastosPendientes, vistaDeudas, vistaDeuda, vistaFaltaCobrar, vistaDevoluciones, vistaDevolucion } from './finanzas.js';
import { seccionMisGastos } from './gastos.js';
import { vistaCatalogos } from './catalogos.js';
import { vistaCargar } from './importar.js';
import { vistaConsultas, accesoConsultas, tarjetaAvisos, soltarAvisos } from './consultas.js';
import { vistaMetas, vistaMeta } from './metas.js';
import { vistaEditorHoja } from './hoja/editor.js';
import './hoja/pestanas-plano-luces.js';
import './hoja/pestana-lista.js';
import { vistaHoja } from './hoja/lectura.js';
import { vistaPresupuestos, vistaFormularioPresupuesto, vistaDocumentoPresupuesto, vistaAjustesPresupuestos } from './presupuestos.js';

const raiz = document.getElementById('app');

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
    el('h1', { style: 'margin-top: 22px' }, 'Agenda del equipo'),
    el('p', { class: 'subtitulo' }, 'Poné el PIN que te pasaron Matias o Lucas.'),
    puntos,
    el('div', { class: 'teclado' }, teclas.map((t) => el('button', {
      class: t === 'Entrar' ? 'accion entrar' : t === 'Borrar' ? 'accion' : '',
      onclick: () => tecla(t),
    }, t))),
    error,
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
  // Los socios entran con su clave: no aparecen para elegir con el PIN del equipo.
  const personas = (await api('/personas')).filter((p) => !p.es_socio);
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
  // El equipo puede mirar las últimas dos semanas para cargar gastos de un evento que ya pasó.
  const ruta = !verPasados ? '/eventos' : esSocio() ? '/eventos?desde=2000-01-01' : `/eventos?desde=${hoyTexto(new Date(Date.now() - 14 * 864e5))}`;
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

const esOtroDia = (ev) => !!ev.dias && ev.dias.principalId !== ev.id;
const esMio = (ev) => sesion.personaId != null && ev.personal.some((p) => p.id === sesion.personaId);

function filaEvento(ev, mio, actual) {
  return el('a', { class: `evento${ev.estado === 'Cancelado' ? ' cancelado' : ''}${ev.edelweiss ? ' edelweiss' : ''}`, href: `#/evento/${ev.id}`, 'aria-current': actual ? 'page' : null },
    el('div', { class: 'cuerpo' },
      el('div', { class: 'arriba' }, el('span', { class: 'tipo' }, ev.tipo), el('span', { class: `estado ${ev.estado}` }, ev.estado)),
      ev.dias ? el('span', { class: 'marca-dia' }, `Día ${ev.dias.numero} de ${ev.dias.total}`) : null,
      ev.edelweiss ? el('span', { class: 'marca-edel' }, 'Edelweiss') : null,
      ev.lugar ? el('span', { class: 'lugar' }, ev.lugar) : null,
      ev.tieneHoja ? el('span', { class: 'marca-hoja' }, icono('lista'), 'Tiene hoja de ruta') : null,
      ev.servicio ? el('span', { class: 'servicio' }, ev.servicio) : null,
      esSocio() && !ev.edelweiss ? el('span', { class: 'monto' }, ev.monto != null ? pesos(ev.monto) : esOtroDia(ev) ? 'El monto está en el día 1' : 'Falta monto') : null,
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
    ? [el('a', { href: '#/metas' }, 'Metas'), el('a', { href: '#/ajustes' }, 'Ajustes')]
    : [el('a', { href: '#/nombre' }, 'Cambiar mi nombre')];
  opciones.push(el('button', { onclick: async () => {
    const endpointPush = esSocio() ? await soltarAvisos() : null;
    await api('/salir', { metodo: 'POST', cuerpo: { endpointPush } }).catch(() => {});
    sesion.cerrar(); ir('#/');
  } }, 'Salir'));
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
  if (esSocio()) { const acc = await accesoConsultas(); if (acc) partes.push(acc); }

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
  else partes.push(el('button', { class: 'enlace', onclick: () => { verPasados = !verPasados; mostrar(); } }, verPasados ? 'Ocultar los eventos que ya pasaron' : 'Ver los eventos de las últimas dos semanas'));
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
  if (esSocio() && ev.edelweiss) datos.push(['Monto', 'Salón Edelweiss, no es de Tesoro']);
  else if (esSocio()) datos.push(['Monto', ev.monto != null ? pesos(ev.monto) : esOtroDia(ev) ? 'Está en el día 1' : 'Falta cargar']);
  const gastos = mio && !esSocio() && !ev.edelweiss ? await seccionMisGastos(ev, () => ir(location.hash)) : null;
  const botonRider = ev.tieneRider ? el('button', { class: 'boton primario ancho', onclick: (e) => bajarRider(ev.id, e.currentTarget) }, icono('bajar'), 'Bajar rider') : null;
  return el('section', { class: 'detalle' },
    el('a', { class: 'volver', href: '#/' }, icono('atras'), 'Agenda'),
    el('div', {}, el('span', { class: `cinta${mio ? ' mia' : ''}` }, etiquetaDia(ev.fecha))),
    el('h1', {}, ev.tipo),
    ev.dias ? el('p', { class: 'marca-dia', style: 'margin: 0 0 6px' }, `Día ${ev.dias.numero} de ${ev.dias.total}`,
      esOtroDia(ev) ? el('a', { href: `#/evento/${ev.dias.principalId}`, style: 'margin-left: 8px' }, 'Ver el día 1') : null) : null,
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
      !esSocio() && ev.tieneHoja ? el('a', { class: 'boton suave ancho', href: `#/evento/${ev.id}/hoja` }, icono('lista'), 'Hoja de ruta') : null,
      esSocio() ? (ev.hoja
        ? el('a', { class: 'boton suave ancho', href: `#/evento/${ev.id}/hoja/editar` }, icono('lista'), 'Hoja de ruta')
        : el('button', { class: 'boton borde ancho', onclick: async (e) => {
          e.currentTarget.disabled = true;
          try { await api(`/eventos/${ev.id}/hoja`, { metodo: 'POST' }); ir(`#/evento/${ev.id}/hoja/editar`); } catch (err) { aviso(err.message); }
        } }, icono('lista'), 'Armar hoja de ruta')) : null,
      esSocio() && ev.estado !== 'Cancelado' && !ev.edelweiss ? el('a', { class: 'boton suave ancho', href: `#/finanzas/evento/${ev.id}` }, icono('plata'), 'Finanzas del evento') : null,
      esSocio() ? el('a', { class: 'boton borde ancho', href: `#/evento/${ev.id}/editar` }, 'Editar evento') : null),
    gastos,
  );
}

/* ---------- formulario de evento (socios) ---------- */
async function vistaFormulario(id) {
  const [personas, ev] = await Promise.all([api('/personas'), id ? api(`/eventos/${id}`) : null]);
  const activas = personas.filter((p) => p.activo);
  const porId = new Map(personas.map((p) => [p.id, p]));
  let personal = ev ? ev.personal.map((p) => ({ id: p.id })) : [];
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
    if (pid) { personal.push({ id: pid }); pintarPersonal(); }
  } });
  function pintarPersonal() {
    listaPersonal.replaceChildren(...personal.map((item) => {
      const p = porId.get(item.id);
      const quitar = el('button', { type: 'button', class: 'quitar', 'aria-label': `Quitar a ${p.nombre}`, onclick: () => { personal = personal.filter((x) => x !== item); pintarPersonal(); } }, icono('cruz'));
      return el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre, p.activo ? '' : ' (de baja)'),
        p.es_socio ? el('span', { class: 'socio' }, 'Socio, va por el 50/50') : null, quitar);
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
  // Salón Edelweiss (de Matias, no de Tesoro): se tilda solo si el lugar lo dice y nadie tocó la casilla.
  let edelTocada = !!ev;
  const casillaEdel = el('input', { type: 'checkbox', name: 'edelweiss', checked: !!ev?.edelweiss, onchange: () => { edelTocada = true; pintarEdel(); } });
  const zonaMonto = el('div');
  const pintarEdel = () => { zonaMonto.hidden = casillaEdel.checked; };
  form.addEventListener('input', (e) => {
    if (e.target.name === 'lugar' && !edelTocada) { casillaEdel.checked = e.target.value.toLowerCase().includes('edelweiss'); pintarEdel(); }
  });
  const guardar = async (e) => {
    e.preventDefault();
    error.textContent = '';
    const f = new FormData(form);
    const cuerpo = {
      fecha: f.get('fecha'), estado: f.get('estado'), tipo: f.get('tipo'), cliente: f.get('cliente'), lugar: f.get('lugar'),
      servicio: f.get('servicio'), vehiculo: f.get('vehiculo'), observaciones: f.get('observaciones'),
      monto: ev?.presupuesto || casillaEdel.checked ? null : leerMonto(f.get('monto')),
      edelweiss: casillaEdel.checked,
      personal: personal.map((x) => ({ persona_id: x.id })),
    };
    if (Number.isNaN(cuerpo.monto)) { error.textContent = 'El monto del evento va sin centavos, por ejemplo 900.000.'; return; }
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
    if (!(await confirmar('Borrar evento', `Se borra el evento con su personal y su rider.${ev.hoja ? ' También se borra su hoja de ruta.' : ''} No se puede deshacer.`, 'Borrar evento', true))) return;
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
    // Un evento con presupuesto o de varios días es de Tesoro: no se ofrece la casilla.
    ev?.presupuesto || ev?.dias ? null : el('label', { class: 'casilla casilla-edel' }, casillaEdel, 'Salón Edelweiss (no es de Tesoro)'),
    el('label', { class: 'campo' }, 'Notas para el equipo', observaciones),
    zonaMonto,
  ].filter(Boolean));
  zonaMonto.append(...[
    ev && esOtroDia(ev)
      ? el('div', { class: 'linea-plata' }, el('span', {}, 'Monto del evento', el('small', {}, 'Está en el ', el('a', { href: `#/evento/${ev.dias.principalId}` }, 'día principal'))), el('strong', {}, 'Otro día'))
      : ev?.presupuesto
      ? el('div', { class: 'linea-plata' }, el('span', {}, 'Monto del evento', el('small', {}, 'Lo pone el ', el('a', { href: `#/presupuesto/${ev.presupuesto.id}` }, `presupuesto ${String(ev.presupuesto.numero).padStart(5, '0')}`))),
        el('strong', {}, ev.monto == null ? 'Sin monto' : pesos(ev.monto)))
      : campo('Monto del evento', 'monto', ev?.monto == null ? '' : pesos(ev.monto), { inputmode: 'numeric', placeholder: 'Si no tiene presupuesto, cargalo a mano',
        onblur: (e) => { const m = leerMonto(e.target.value); if (!Number.isNaN(m)) e.target.value = m == null ? '' : pesos(m); } }),
    el('p', { class: 'nota' }, icono('candado'), 'El monto solo lo ven ustedes dos. Lo que cobra cada uno se carga en Finanzas después del evento.'),
  ].filter(Boolean));
  pintarEdel();
  form.append(...[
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
  const socio = el('input', { type: 'checkbox', checked: !!p?.es_socio });
  const activa = el('input', { type: 'checkbox', checked: p ? !!p.activo : true });
  const error = el('p', { class: 'error', role: 'alert' });
  abrirDialogo(
    el('h2', {}, p ? p.nombre : 'Agregar persona'),
    el('div', { class: 'formulario' },
      el('label', { class: 'campo' }, 'Nombre', nombre),
      el('label', { class: 'campo' }, 'WhatsApp (con 549 y la característica)', telefono),
      el('label', { class: 'casilla' }, socio, 'Es socio (cobra por el 50/50)'),
      p ? el('label', { class: 'casilla' }, activa, 'Activa (aparece para asignar y recibe avisos)') : null),
    error,
    el('div', { class: 'botones' },
      el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Cancelar'),
      el('button', { class: 'boton primario chico', onclick: async () => {
        const cuerpo = { nombre: nombre.value, telefono: telefono.value, es_socio: socio.checked ? 1 : 0 };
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
  const [personas, fin, resumen] = await Promise.all([api('/personas'), api('/ajustes/finanzas'), api('/ajustes/resumen')]);
  const avisos = tarjetaAvisos();
  const botonResumen = el('button', { class: `boton chico ${resumen.encendido ? 'primario' : 'peligro'}`, 'aria-label': 'Resumen de WhatsApp', onclick: async () => {
    try {
      await api('/ajustes/resumen', { metodo: 'PUT', cuerpo: { encendido: !resumen.encendido } });
      resumen.encendido = !resumen.encendido;
      botonResumen.textContent = resumen.encendido ? 'Encendido' : 'Apagado';
      botonResumen.className = `boton chico ${resumen.encendido ? 'primario' : 'peligro'}`;
      aviso(resumen.encendido ? 'El resumen de lunes y miércoles vuelve a salir' : 'El resumen de lunes y miércoles no sale hasta que lo prendas');
    } catch (e) { aviso(e.message); }
  } }, resumen.encendido ? 'Encendido' : 'Apagado');
  const desde = el('input', { type: 'date', value: fin.desde ?? '', 'aria-label': 'Finanzas desde' });
  const recargar = () => mostrar();
  return el('section', {},
    el('a', { class: 'volver', href: '#/' }, icono('atras'), 'Agenda'),
    el('h1', { style: 'margin: 6px 0 18px; font-size: 38px' }, 'Ajustes'),
    el('div', { class: 'tarjeta' },
      el('div', { class: 'fila' }, el('span', { style: 'font-size: 17px; font-weight: 600' }, 'PIN del equipo'),
        el('button', { class: 'boton borde chico', onclick: dialogoPin }, 'Cambiar PIN')),
      el('p', { style: 'margin: 0; font-size: 14px; line-height: 1.4; color: var(--niebla)' }, 'Cuando lo cambian, todo el equipo tiene que poner el PIN nuevo.')),
    avisos,
    el('div', { class: 'tarjeta', style: 'margin-top: 12px' },
      el('div', { class: 'fila' }, el('span', { style: 'font-size: 17px; font-weight: 600' }, 'Resumen de WhatsApp'), botonResumen),
      el('p', { style: 'margin: 0; font-size: 14px; line-height: 1.4; color: var(--niebla)' }, 'El de los lunes y miércoles a las 8 con los eventos de la semana. Los avisos de novedades salen igual.')),
    el('div', { class: 'tarjeta', style: 'margin-top: 12px' },
      el('div', { class: 'fila' }, el('span', { style: 'font-size: 17px; font-weight: 600' }, 'Finanzas desde'),
        el('span', { class: 'con-boton' }, desde, el('button', { class: 'boton borde chico', onclick: async () => {
          try { await api('/ajustes/finanzas', { metodo: 'PUT', cuerpo: { desde: desde.value || null } }); aviso('Guardado'); } catch (e) { aviso(e.message); }
        } }, 'Guardar'))),
      el('p', { style: 'margin: 0; font-size: 14px; line-height: 1.4; color: var(--niebla)' }, 'Los eventos de antes de esta fecha no entran en Finanzas (se llevaron en las planillas). Vacío: entran todos.')),
    el('a', { class: 'tarjeta', href: '#/ajustes/catalogos', style: 'margin-top: 12px; text-decoration: none; color: var(--tiza)' },
      el('span', { style: 'font-size: 17px; font-weight: 600' }, 'Catálogos de la hoja de ruta'),
      el('span', { style: 'font-size: 14px; color: var(--niebla)' }, 'Tipos de luces, equipos y vehículos.')),
    el('a', { class: 'tarjeta', href: '#/ajustes/cargar', style: 'margin-top: 12px; text-decoration: none; color: var(--tiza)' },
      el('span', { style: 'font-size: 17px; font-weight: 600' }, 'Cargar datos de las planillas'),
      el('span', { style: 'font-size: 14px; color: var(--niebla)' }, 'Agenda y finanzas de 2026 preparadas en un archivo.')),
    el('a', { class: 'tarjeta', href: '#/presupuestos/ajustes', style: 'margin-top: 12px; text-decoration: none; color: var(--tiza)' },
      el('span', { style: 'font-size: 17px; font-weight: 600' }, 'Presupuestos'),
      el('span', { style: 'font-size: 14px; color: var(--niebla)' }, 'Teléfonos, condiciones, lámina de pantalla y próximo número.')),
    el('div', { class: 'barra', style: 'margin: 26px 0 6px' }, el('h2', { style: 'font-size: 24px' }, 'Personas'),
      el('button', { class: 'boton primario chico', onclick: () => dialogoPersona(null, recargar) }, 'Agregar persona')),
    personas.length ? personas.map((p) => el('button', { class: `persona${p.activo ? '' : ' baja'}`, onclick: () => dialogoPersona(p, recargar) },
      el('span', {}, el('span', { class: 'nom' }, p.nombre),
        el('span', { class: 'sub' }, !p.activo ? 'No aparece para asignar' : `${p.es_socio ? 'Cobra por el 50/50' : 'Equipo'}${p.telefono ? '' : ', sin WhatsApp'}`)),
      !p.activo ? el('span', { class: 'etiqueta baja' }, 'De baja') : p.es_socio ? el('span', { class: 'etiqueta socio' }, 'Socio') : null))
      : el('p', { class: 'vacio' }, 'Todavía no hay nadie. Agregá a las personas del equipo para poder asignarlas.'),
  );
}

/* ---------- ruteo ---------- */
const ancho = () => window.matchMedia('(min-width: 900px)').matches;

let turno = 0;

async function mostrar() {
  const miTurno = ++turno;
  const hash = location.hash || '#/';
  raiz.classList.remove('ancho', 'con-pestanas');
  if (!sesion.token) {
    raiz.replaceChildren(hash === '#/socio' ? pantallaSocio() : pantallaPin());
    return;
  }
  try {
    let vista;
    let m;
    let pestana = null;
    if (hash === '#/socio') { ir('#/'); return; }
    if (hash === '#/nombre') vista = await pantallaNombre();
    else if (!esSocio() && !sesion.personaId) { ir('#/nombre'); return; }
    else if (hash === '#/ajustes' && esSocio()) vista = await vistaAjustes();
    else if (hash === '#/ajustes/catalogos' && esSocio()) vista = await vistaCatalogos();
    else if (hash === '#/ajustes/cargar' && esSocio()) vista = await vistaCargar();
    else if (hash === '#/consultas' && esSocio()) vista = await vistaConsultas();
    else if ((m = hash.match(/^#\/metas(?:\/(\d{4}))?$/)) && esSocio()) vista = await vistaMetas(m[1] ? Number(m[1]) : null);
    else if ((m = hash.match(/^#\/meta\/(\d+)$/)) && esSocio()) vista = await vistaMeta(Number(m[1]));
    else if ((m = hash.match(/^#\/evento\/(\d+)\/hoja\/editar$/)) && esSocio()) vista = await vistaEditorHoja(Number(m[1]));
    else if ((m = hash.match(/^#\/evento\/(\d+)\/hoja$/))) vista = await vistaHoja(Number(m[1]));
    else if (hash === '#/evento/nuevo' && esSocio()) vista = await vistaFormulario(null);
    else if (hash === '#/finanzas' && esSocio()) { vista = await vistaFinanzas(); pestana = 'finanzas'; }
    else if (hash === '#/finanzas/pagos' && esSocio()) { vista = await vistaParaCargar(); pestana = 'finanzas'; }
    else if (hash === '#/finanzas/gastos' && esSocio()) { vista = await vistaGastosPendientes(); pestana = 'finanzas'; }
    else if (hash === '#/finanzas/deudas' && esSocio()) { vista = await vistaDeudas(); pestana = 'finanzas'; }
    else if (hash === '#/finanzas/falta-cobrar' && esSocio()) { vista = await vistaFaltaCobrar(); pestana = 'finanzas'; }
    else if (hash === '#/finanzas/devoluciones' && esSocio()) { vista = await vistaDevoluciones(); pestana = 'finanzas'; }
    else if (/^#\/finanzas\/devolucion\/\d+$/.test(hash) && esSocio()) { vista = await vistaDevolucion(Number(hash.split('/').pop())); pestana = 'finanzas'; }
    else if ((m = hash.match(/^#\/finanzas\/deuda\/(\d+)$/)) && esSocio()) { vista = await vistaDeuda(Number(m[1])); pestana = 'finanzas'; }
    else if ((m = hash.match(/^#\/finanzas\/evento\/(\d+)$/)) && esSocio()) { vista = await vistaEventoFinanzas(Number(m[1])); pestana = 'finanzas'; }
    else if (hash === '#/presupuestos' && esSocio()) { vista = await vistaPresupuestos(); pestana = 'presupuestos'; }
    else if (hash === '#/presupuestos/ajustes' && esSocio()) vista = await vistaAjustesPresupuestos();
    else if (hash === '#/presupuesto/nuevo' && esSocio()) vista = await vistaFormularioPresupuesto(null);
    else if ((m = hash.match(/^#\/presupuesto\/(\d+)\/editar$/)) && esSocio()) vista = await vistaFormularioPresupuesto(Number(m[1]));
    else if ((m = hash.match(/^#\/presupuesto\/(\d+)$/)) && esSocio()) { vista = await vistaDocumentoPresupuesto(Number(m[1])); pestana = 'presupuestos'; }
    else if (hash === '#/novedades') { vista = await vistaNovedades(); pestana = 'novedades'; }
    else if (hash === '#/novedad/nueva' && esSocio()) vista = await vistaFormularioNovedad(null);
    else if ((m = hash.match(/^#\/novedad\/(\d+)\/editar$/)) && esSocio()) vista = await vistaFormularioNovedad(Number(m[1]));
    else if ((m = hash.match(/^#\/novedad\/(\d+)$/))) { vista = await vistaNovedad(Number(m[1])); pestana = 'novedades'; }
    else if ((m = hash.match(/^#\/evento\/(\d+)\/editar$/)) && esSocio()) vista = await vistaFormulario(Number(m[1]));
    else if ((m = hash.match(/^#\/evento\/(\d+)$/))) {
      const detalle = await vistaDetalle(Number(m[1]));
      if (ancho()) {
        raiz.classList.add('ancho');
        vista = el('div', { class: 'dos-columnas' }, await vistaAgenda(Number(m[1])), detalle);
      } else vista = detalle;
      pestana = 'agenda';
    } else { vista = await vistaAgenda(); pestana = 'agenda'; }
    if (miTurno !== turno) return; // llegó otra pantalla mientras esta cargaba
    if (pestana) {
      raiz.classList.add('con-pestanas');
      let barra = barraPestanas(pestana, null);
      raiz.replaceChildren(vista, barra);
      // Los números de las pestañas llegan aparte: la pantalla no espera estas consultas.
      Promise.allSettled([api('/novedades'), esSocio() ? api('/finanzas/gastos-pendientes') : null, esSocio() ? api('/finanzas/para-cargar') : null,
        esSocio() ? api('/finanzas/devoluciones') : null]).then(([nov, gas, car, dev]) => {
        if (miTurno !== turno) return;
        const finanzas = (gas.value?.length ?? 0) + (car.value?.length ?? 0) + (dev.value?.length ?? 0);
        const nueva = barraPestanas(pestana, { novedades: nov.value ?? null, finanzas });
        barra.replaceWith(nueva);
        barra = nueva;
      });
    } else raiz.replaceChildren(vista);
    window.scrollTo(0, 0);
  } catch (e) {
    if (e.status === 401 || miTurno !== turno) return;
    raiz.replaceChildren(el('section', {},
      el('h1', {}, 'No se pudo cargar'),
      el('p', { class: 'subtitulo' }, e.status === 404 ? 'Eso ya no existe. Puede que lo hayan borrado.' : !(e instanceof ErrorApi) ? 'No hay conexión. Probá de nuevo cuando vuelva la señal.' : e.message),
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
