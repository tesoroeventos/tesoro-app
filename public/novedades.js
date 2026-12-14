// Pantallas de Novedades: lista, detalle, formulario y la barra de pestañas.
import { etiquetaDia, hoyTexto, estaVencida } from './fechas-app.js';
import { sesion, esSocio, el, icono, aviso, ErrorApi, api, ir, confirmar } from './base.js';

const TIPOS = ['Armar', 'Reparar', 'Retirar', 'Otro'];
let verCerradas = false;

const esMia = (n) => sesion.personaId != null && n.asignados.some((p) => p.id === sesion.personaId);

export function contarParaMi(novedades) {
  if (!novedades) return 0;
  return esSocio()
    ? novedades.filter((n) => n.estado === 'Hecha').length
    : novedades.filter((n) => n.estado === 'Pendiente' && esMia(n)).length;
}

// datos: { novedades, finanzas } para las burbujas; finanzas es cuántas cosas esperan (eventos para cargar pagos + gastos para aprobar).
export function barraPestanas(activa, datos) {
  const cuenta = contarParaMi(datos?.novedades);
  const gastos = datos?.finanzas ?? 0;
  const pestana = (id, href, texto, nombreIcono, extra) => el('a', { class: 'pestana', href, 'aria-current': activa === id ? 'page' : null },
    icono(nombreIcono), el('span', {}, texto), extra);
  const burbuja = (n, etiqueta) => (n ? el('span', { class: 'burbuja', 'aria-label': etiqueta }, String(n)) : null);
  return el('nav', { class: 'pestanas', 'aria-label': 'Secciones' },
    pestana('agenda', '#/', 'Agenda', 'calendario'),
    pestana('novedades', '#/novedades', 'Novedades', 'lista', burbuja(cuenta, esSocio() ? `${cuenta} para cerrar` : `${cuenta} pendientes`)),
    esSocio() ? pestana('presupuestos', '#/presupuestos', 'Presupuestos', 'hoja') : null,
    esSocio() ? pestana('finanzas', '#/finanzas', 'Finanzas', 'plata', burbuja(gastos, `${gastos} cosas para revisar`)) : null);
}

function lineaFecha(n, hoy) {
  if (!n.para) return null;
  return estaVencida(n, hoy)
    ? el('span', { class: 'vencida' }, `Vencida, era para el ${etiquetaDia(n.para)}`)
    : el('span', { class: 'servicio' }, `Para el ${etiquetaDia(n.para)}`);
}

function filaNovedad(n, hoy) {
  return el('a', { class: `evento novedad${n.estado !== 'Pendiente' ? ' resuelta' : ''}`, href: `#/novedad/${n.id}` },
    el('div', { class: 'cuerpo' },
      el('div', { class: 'arriba' },
        el('span', { class: 'chips', style: 'margin: 0' }, el('span', { class: 'tipo-nov' }, n.tipo), n.urgente ? el('span', { class: 'etiqueta urgente' }, 'Urgente') : null),
        el('span', { class: `estado nov-${n.estado}` }, n.estado)),
      el('span', { class: 'tipo' }, n.que),
      lineaFecha(n, hoy),
      n.donde ? el('span', { class: 'lugar' }, n.donde) : null,
      n.asignados.length ? el('div', { class: 'chips' }, n.asignados.map((p) => el('span', { class: `chip${p.id === sesion.personaId ? ' yo' : ''}` }, p.nombre))) : null,
      n.estado === 'Hecha' && n.hechaPor ? el('span', { class: 'servicio' }, `La hizo ${n.hechaPor.nombre}`) : null),
  );
}

export async function vistaNovedades() {
  const novedades = await api('/novedades');
  const hoy = hoyTexto();
  const partes = [el('div', { class: 'barra' }, el('h1', { style: 'font-size: 32px' }, 'Novedades'))];
  const bloque = (titulo, lista) => (lista.length ? [el('h2', { class: 'seccion' }, titulo), ...lista.map((n) => filaNovedad(n, hoy))] : []);
  if (esSocio()) {
    partes.push(...bloque('Para cerrar', novedades.filter((n) => n.estado === 'Hecha')));
    partes.push(...bloque('Pendientes', novedades.filter((n) => n.estado === 'Pendiente')));
    if (!novedades.length) partes.push(el('p', { class: 'vacio' }, 'No hay novedades abiertas. Cargá una con el botón de abajo.'));
    if (verCerradas) {
      const cerradas = await api('/novedades?cerradas=1');
      partes.push(...(cerradas.length ? bloque('Cerradas en los últimos 60 días', cerradas) : [el('p', { class: 'vacio' }, 'No hay novedades cerradas en los últimos 60 días.')]));
    }
    partes.push(el('button', { class: 'enlace', onclick: () => { verCerradas = !verCerradas; ir('#/novedades'); } }, verCerradas ? 'Ocultar las cerradas' : 'Ver cerradas'));
    partes.push(el('a', { class: 'boton primario flotante', href: '#/novedad/nueva' }, icono('mas'), 'Cargar novedad'));
  } else {
    const mias = novedades.filter(esMia);
    partes.push(...bloque('Mías', mias));
    partes.push(...bloque(mias.length ? 'Del resto' : 'Novedades del equipo', novedades.filter((n) => !esMia(n))));
    if (!novedades.length) partes.push(el('p', { class: 'vacio' }, 'No hay novedades por ahora.'));
  }
  return el('section', { class: 'agenda', style: esSocio() ? 'padding-bottom: 88px' : null }, partes);
}

async function mostrarFoto(id, contenedor) {
  try {
    const res = await api(`/novedades/${id}/foto`);
    const url = URL.createObjectURL(await res.blob());
    contenedor.replaceChildren(el('img', { class: 'foto-nov', src: url, alt: 'Foto de la novedad' }));
  } catch (e) {
    contenedor.replaceChildren(el('p', { class: 'archivo' }, e instanceof ErrorApi ? e.message : 'La foto se ve cuando vuelva la señal.'));
  }
}

export async function vistaNovedad(id) {
  const n = await api(`/novedades/${id}`);
  const hoy = hoyTexto();
  const accion = (ruta, cuerpo, texto) => async (e) => {
    const boton = e.currentTarget; // después del await, e.currentTarget ya es null
    boton.disabled = true;
    try { await api(`/novedades/${n.id}/${ruta}`, { metodo: 'POST', cuerpo }); aviso(texto); ir(`#/novedad/${n.id}`); } catch (err) {
      aviso(err instanceof ErrorApi ? err.message : 'No hay conexión. Probá de nuevo cuando vuelva la señal.');
      boton.disabled = false;
    }
  };
  const botones = [];
  if (!esSocio() && n.estado === 'Pendiente' && esMia(n)) {
    botones.push(el('button', { class: 'boton primario ancho', onclick: accion('hecha', { persona_id: sesion.personaId }, 'Listo, quedó marcada como hecha') }, icono('ok'), 'Ya lo hice'));
  }
  if (esSocio()) {
    if (n.estado === 'Hecha') botones.push(el('button', { class: 'boton primario ancho', onclick: accion('cerrar', {}, 'Novedad cerrada') }, 'Cerrar'));
    if (n.estado === 'Pendiente') {
      botones.push(el('button', { class: 'boton borde ancho', onclick: accion('hecha', {}, 'Marcada como hecha') }, 'Marcar hecha'));
      botones.push(el('button', { class: 'boton suave ancho', onclick: accion('cerrar', {}, 'Novedad cerrada') }, 'Cerrar sin hacer'));
    }
    if (n.estado !== 'Pendiente') botones.push(el('button', { class: 'boton suave ancho', onclick: accion('reabrir', {}, 'Novedad reabierta') }, 'Reabrir'));
    botones.push(el('a', { class: 'boton borde ancho', href: `#/novedad/${n.id}/editar` }, 'Editar'));
  }
  const foto = el('div', { class: 'acciones' }, el('p', { class: 'archivo' }, 'Cargando foto…'));
  if (n.tieneFoto) mostrarFoto(n.id, foto);
  const datos = [];
  if (n.para) datos.push(['Para', estaVencida(n, hoy) ? el('span', { class: 'vencida' }, `${etiquetaDia(n.para)}, vencida`) : etiquetaDia(n.para)]);
  if (n.donde) datos.push(['Dónde', n.donde]);
  if (n.evento) datos.push(['Evento', el('a', { href: `#/evento/${n.evento.id}` }, `${n.evento.tipo}, ${etiquetaDia(n.evento.fecha)}`)]);
  if (n.hechaPor) datos.push(['La hizo', n.hechaPor.nombre]);
  return el('section', { class: 'detalle' },
    el('a', { class: 'volver', href: '#/novedades' }, icono('atras'), 'Novedades'),
    el('div', { class: 'chips', style: 'margin-top: 14px' }, el('span', { class: 'tipo-nov' }, n.tipo), n.urgente ? el('span', { class: 'etiqueta urgente' }, 'Urgente') : null),
    el('h1', { style: 'font-size: 34px' }, n.que),
    el('span', { class: `estado nov-${n.estado}`, style: 'font-size: 15px' }, n.estado),
    datos.length ? el('dl', { class: 'datos' }, datos.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])) : null,
    el('h2', { class: 'seccion', style: 'font-size: 20px' }, 'Asignada a'),
    n.asignados.length
      ? el('div', { class: 'chips' }, n.asignados.map((p) => el('span', { class: `chip${p.id === sesion.personaId ? ' yo' : ''}`, style: 'font-size: 15px; padding: 6px 12px' }, p.nombre)))
      : el('p', { class: 'vacio' }, 'Todavía no está asignada a nadie.'),
    n.tieneFoto ? foto : null,
    el('div', { class: 'acciones' }, botones),
  );
}

function textoAvisos(avisos) {
  const partes = [];
  if (avisos.enviados.length) partes.push(`Se avisó por WhatsApp a ${avisos.enviados.join(', ')}.`);
  if (avisos.sinAviso.length) partes.push(`No le llegó a ${avisos.sinAviso.map((s) => `${s.nombre} (${s.motivo})`).join(', ')}.`);
  return partes.join(' ');
}

export async function vistaFormularioNovedad(id) {
  const [personas, eventos, n] = await Promise.all([api('/personas'), api('/eventos'), id ? api(`/novedades/${id}`) : null]);
  const activas = personas.filter((p) => p.activo);
  const porId = new Map(personas.map((p) => [p.id, p]));
  let asignados = n ? n.asignados.map((p) => p.id) : [];
  let fotoNueva = null;
  let quitarFoto = false;
  const error = el('p', { class: 'error', role: 'alert' });
  const campo = (etiqueta, control) => el('label', { class: 'campo' }, etiqueta, control);

  const que = el('input', { name: 'que', value: n?.que ?? '', required: true, placeholder: 'Cambiar el conector del sub 2' });
  const tipo = el('select', { name: 'tipo' }, TIPOS.map((t) => el('option', { value: t, selected: (n?.tipo ?? 'Armar') === t }, t)));
  const para = el('input', { name: 'para', type: 'date', value: n?.para ?? '' });
  const donde = el('input', { name: 'donde', value: n?.donde ?? '', placeholder: 'Depósito, salón…' });
  const opcionesEvento = [...eventos];
  if (n?.evento && !eventos.some((e) => e.id === n.evento.id)) opcionesEvento.unshift(n.evento);
  const evento = el('select', { name: 'evento' }, el('option', { value: '' }, 'Sin evento'),
    opcionesEvento.map((e) => el('option', { value: e.id, selected: n?.evento?.id === e.id }, `${etiquetaDia(e.fecha)}, ${e.tipo}`)));
  const urgente = el('input', { type: 'checkbox', checked: !!n?.urgente });

  const lista = el('div');
  const selector = el('select', { 'aria-label': 'Asignar a', onchange: () => {
    const pid = Number(selector.value);
    if (pid) { asignados.push(pid); pintar(); }
  } });
  function pintar() {
    lista.replaceChildren(...asignados.map((pid) => {
      const p = porId.get(pid);
      return el('div', { class: 'persona-fila' },
        el('span', { class: 'nombre-p' }, p.nombre, p.activo ? '' : ' (de baja)', p.telefono ? '' : el('span', { class: 'socio' }, ', sin WhatsApp')),
        el('button', { type: 'button', class: 'quitar', 'aria-label': `Quitar a ${p.nombre}`, onclick: () => { asignados = asignados.filter((x) => x !== pid); pintar(); } }, icono('cruz')));
    }));
    selector.replaceChildren(el('option', { value: '' }, 'Asignar a…'), ...activas.filter((p) => !asignados.includes(p.id)).map((p) => el('option', { value: p.id }, p.nombre)));
  }
  pintar();

  const entradaFoto = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: () => { fotoNueva = entradaFoto.files[0] || null; pintarFoto(); } });
  const zonaFoto = el('div', { style: 'display: flex; flex-direction: column; gap: 8px' });
  function pintarFoto() {
    const actual = fotoNueva ? fotoNueva.name : (!quitarFoto && n?.tieneFoto ? 'Foto cargada' : null);
    zonaFoto.replaceChildren(
      actual ? el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p', style: 'font-size: 15px' }, actual),
        el('button', { type: 'button', class: 'quitar', 'aria-label': 'Quitar la foto', onclick: () => { if (fotoNueva) { fotoNueva = null; entradaFoto.value = ''; } else quitarFoto = true; pintarFoto(); } }, icono('cruz'))) : null,
      el('button', { type: 'button', class: 'subir', onclick: () => entradaFoto.click() }, icono('subir'), actual ? 'Cambiar la foto' : 'Agregar una foto'),
    );
  }
  pintarFoto();

  const form = el('form', { class: 'formulario' });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    if (fotoNueva && fotoNueva.size > 10 * 1024 * 1024) { error.textContent = 'La foto pesa más de 10 MB. Probá con una más liviana.'; return; }
    const cuerpo = { que: que.value, tipo: tipo.value, para: para.value || null, donde: donde.value, evento_id: evento.value || null, urgente: urgente.checked, asignados };
    const boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    let novId = id;
    let avisos;
    try {
      if (id) avisos = (await api(`/novedades/${id}`, { metodo: 'PUT', cuerpo })).avisos;
      else ({ id: novId, avisos } = await api('/novedades', { metodo: 'POST', cuerpo }));
    } catch (err) {
      error.textContent = err instanceof ErrorApi ? err.message : id
        ? 'Se cortó la conexión mientras se guardaba. Fijate en Novedades si quedó el cambio antes de volver a guardar.'
        : 'Se cortó la conexión mientras se guardaba. Puede que la novedad haya quedado cargada: fijate en Novedades antes de cargarla de nuevo.';
      boton.disabled = false;
      return;
    }
    let textoFoto = '';
    try {
      if (fotoNueva) await api(`/novedades/${novId}/foto`, { metodo: 'PUT', archivo: fotoNueva });
      else if (quitarFoto) await api(`/novedades/${novId}/foto`, { metodo: 'DELETE' });
    } catch (err) {
      textoFoto = ` La foto no se subió: ${err instanceof ErrorApi ? err.message : 'no hay conexión'}. Subila desde Editar.`;
    }
    aviso(`${id ? 'Novedad guardada.' : 'Novedad cargada.'} ${textoAvisos(avisos)}${textoFoto}`.trim(), 7000);
    ir(`#/novedad/${novId}`);
  });

  const borrar = async () => {
    if (!(await confirmar('Borrar novedad', 'Se borra la novedad con su foto. No se puede deshacer.', 'Borrar novedad', true))) return;
    try { await api(`/novedades/${id}`, { metodo: 'DELETE' }); aviso('Novedad borrada'); ir('#/novedades'); } catch (err) { error.textContent = err.message; }
  };

  form.append(...[
    el('div', { class: 'barra' },
      el('a', { class: 'volver', href: id ? `#/novedad/${id}` : '#/novedades', style: 'color: var(--niebla)' }, 'Cancelar'),
      el('h1', { style: 'font-size: 26px' }, id ? 'Editar novedad' : 'Nueva novedad'),
      el('button', { class: 'boton primario chico', type: 'submit' }, 'Guardar')),
    campo('Qué hay que hacer', que),
    el('div', { class: 'fila-campos' }, campo('Tipo', tipo), campo('Para cuándo', para)),
    campo('Dónde', donde),
    campo('Evento', evento),
    el('label', { class: 'casilla' }, urgente, 'Es urgente'),
    el('h2', { class: 'seccion', style: 'font-size: 20px; margin: 8px 0 0' }, 'Asignada a'),
    lista,
    el('label', { class: 'campo' }, selector),
    el('p', { class: 'nota' }, 'A cada persona que sumes le llega un WhatsApp con la novedad.'),
    el('h2', { class: 'seccion', style: 'font-size: 20px; margin: 8px 0 0' }, 'Foto'),
    zonaFoto, entradaFoto,
    error,
    id ? el('button', { type: 'button', class: 'boton peligro ancho', onclick: borrar, style: 'margin-top: 12px' }, 'Borrar novedad') : null,
  ].filter(Boolean));
  return el('section', {}, form);
}
