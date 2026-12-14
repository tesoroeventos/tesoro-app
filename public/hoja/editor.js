// Editor de la hoja de ruta (solo socios). Pestañas como en la app vieja: Datos, Horarios, Equipo, Plano, Luces, Lista.
import { el, icono, aviso, ErrorApi, api, ir, abrirDialogo, cerrarDialogo, confirmar } from '../base.js';
import { DIAS_CRONO, fechaDeDia, etiquetaCorta, quienesArman, pendientes } from './comun.js';
import { crearGuardador, leerPendiente, borrarPendiente, frenarGuardador } from './guardado.js';

const fallo = (e) => aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.');
let pestanaActual = 'datos';

// Las pestañas de Plano, Luces y Lista se registran desde sus módulos.
export const PESTANAS = [
  ['datos', 'Datos', tabDatos],
  ['horarios', 'Horarios', tabHorarios],
  ['equipo', 'Equipo', tabEquipo],
];
export function registrarPestana(id, texto, fn) {
  if (!PESTANAS.some(([k]) => k === id)) PESTANAS.push([id, texto, fn]);
}

/* ---------- campos atados a la hoja ---------- */
// ctx: { hoja, evento, catalogos, cambio(), repintar() }
export function entrada(ctx, obj, clave, attrs = {}) {
  return el('input', { value: obj[clave] ?? '', ...attrs, oninput: (e) => { obj[clave] = e.target.value; ctx.cambio(); } });
}
export function renglones(ctx, obj, clave, attrs = {}) {
  return el('textarea', { ...attrs, oninput: (e) => { obj[clave] = e.target.value.split('\n'); ctx.cambio(); } }, (obj[clave] ?? []).join('\n'));
}
const titulo = (t) => el('h2', { class: 'seccion' }, t);
const nota = (t) => el('p', { class: 'nota' }, t);
const etiqueta = (texto, control) => el('label', { class: 'campo' }, texto, control);
export function botonChico(texto, aria, fn) { return el('button', { type: 'button', class: 'mini', 'aria-label': aria, onclick: fn }, texto); }
function mover(ctx, lista, i, d) {
  const j = i + d;
  if (j < 0 || j >= lista.length) return;
  [lista[i], lista[j]] = [lista[j], lista[i]];
  ctx.cambio(); ctx.repintar();
}
const quitar = (ctx, lista, i) => { lista.splice(i, 1); ctx.cambio(); ctx.repintar(); };

/* ---------- Datos ---------- */
function tabDatos(ctx) {
  const { hoja, evento } = ctx;
  const dato = (k, v) => el('div', { class: 'dato-fijo' }, el('span', {}, k), el('strong', {}, v || 'Sin cargar'));
  return el('div', {},
    el('div', { class: 'falta' }),
    titulo('El evento'),
    nota('Sale de la agenda. Se cambia editando el evento.'),
    el('div', { class: 'datos-fijos' },
      dato('Evento', evento.tipo), dato('Fecha', etiquetaCorta(evento.fecha)), dato('Cliente', evento.cliente),
      dato('Lugar', evento.lugar), dato('Servicio', evento.servicio)),
    etiqueta('Dirección', entrada(ctx, hoja, 'direccion', { 'aria-label': 'Dirección', placeholder: 'Si queda vacía sale como A CONFIRMAR' })),
    etiqueta('Contacto en el lugar', entrada(ctx, hoja, 'contacto', { 'aria-label': 'Contacto en el lugar', placeholder: 'Nombre y teléfono de quien los recibe' })),
    titulo('Reglas del día'),
    nota('Una por renglón. Salen en la primera página.'),
    renglones(ctx, hoja, 'reglas', { 'aria-label': 'Reglas del día', style: 'min-height: 150px' }),
    titulo('Esta hoja de ruta'),
    el('div', { class: 'botones-hoja' },
      el('button', { type: 'button', class: 'boton borde chico', onclick: async (e) => {
        const b = e.currentTarget;
        b.disabled = true;
        try { const { bajarPdfHoja } = await import('./pdf.js'); await bajarPdfHoja({ evento: ctx.evento, hoja: ctx.hoja, catalogos: ctx.catalogos }, b); } catch (err) { aviso(err.message || 'No se pudo armar el PDF.'); }
        b.disabled = false;
      } }, 'Bajar PDF'),
      el('button', { type: 'button', class: 'boton borde chico', onclick: () => duplicar(ctx) }, 'Duplicar en otro evento'),
      ctx.estado.publicada ? el('button', { type: 'button', class: 'boton suave chico', onclick: () => despublicar(ctx) }, 'Despublicar') : null,
      el('button', { type: 'button', class: 'boton peligro chico', onclick: () => borrarHoja(ctx) }, 'Borrar hoja')));
}

/* ---------- Horarios ---------- */
function tabHorarios(ctx) {
  const { hoja, evento } = ctx;
  const filas = hoja.cronograma.map((c, i) => {
    const nombre = c.texto || `renglón ${i + 1}`;
    const dia = el('select', { 'aria-label': `Día de ${nombre}`, onchange: (e) => { c.dia = Number(e.target.value); ctx.cambio(); } },
      DIAS_CRONO.map((d) => el('option', { value: String(d.dia), selected: d.dia === c.dia }, `${d.texto}, ${etiquetaCorta(fechaDeDia(evento.fecha, d.dia))}`)));
    return el('div', { class: 'tarjeta crono-fila' },
      dia,
      el('div', { class: 'crono-linea' },
        entrada(ctx, c, 'hora', { type: 'time', 'aria-label': `Hora de ${nombre}`, class: 'hora' }),
        entrada(ctx, c, 'texto', { 'aria-label': `Qué pasa (renglón ${i + 1})`, placeholder: 'Qué pasa' })),
      el('div', { class: 'crono-pie' },
        el('label', { class: 'chk' }, el('input', { type: 'checkbox', checked: c.conf, onchange: (e) => { c.conf = e.target.checked; ctx.cambio(); } }), 'Horario a confirmar'),
        el('span', { class: 'mini-botones' },
          botonChico('↑', `Subir ${nombre}`, () => mover(ctx, hoja.cronograma, i, -1)),
          botonChico('↓', `Bajar ${nombre}`, () => mover(ctx, hoja.cronograma, i, 1)),
          botonChico('✕', `Borrar ${nombre}`, () => quitar(ctx, hoja.cronograma, i)))));
  });
  return el('div', {},
    titulo('Cronograma'),
    nota('Todo lo del día, no solo el evento: carga, llegada, armado, prueba, inicio, fin y desarme. La fecha sale sola de la del evento.'),
    filas,
    el('button', { type: 'button', class: 'boton borde chico', onclick: () => { hoja.cronograma.push({ dia: 0, hora: '', texto: '', conf: false }); ctx.cambio(); ctx.repintar(); } }, icono('mas'), 'Agregar horario'));
}

/* ---------- Equipo ---------- */
function tabEquipo(ctx) {
  const { hoja, evento, catalogos } = ctx;
  const lista = el('datalist', { id: 'nombres-hoja' }, quienesArman(evento, hoja).map((n) => el('option', { value: n })));
  const extra = hoja.armadoExtra.map((n, i) => el('div', { class: 'fila-quitar' },
    el('input', { value: n, 'aria-label': `Nombre de afuera ${i + 1}`, placeholder: 'Nombre',
      oninput: (e) => { hoja.armadoExtra[i] = e.target.value; ctx.cambio(); } }),
    botonChico('✕', `Quitar a ${n || 'esta persona'}`, () => quitar(ctx, hoja.armadoExtra, i))));
  const durante = hoja.durante.map((d, i) => el('div', { class: 'fila-dos' },
    entrada(ctx, d, 'nombre', { list: 'nombres-hoja', 'aria-label': `Nombre durante ${i + 1}`, placeholder: 'Nombre' }),
    entrada(ctx, d, 'tarea', { 'aria-label': `Tarea durante ${i + 1}`, placeholder: 'Qué hace' }),
    botonChico('✕', `Quitar renglón ${i + 1}`, () => quitar(ctx, hoja.durante, i))));
  const vehiculos = hoja.vehiculos.map((v, i) => el('div', { class: 'fila-dos' },
    el('select', { 'aria-label': `Vehículo ${i + 1}`, onchange: (e) => { v.vid = Number(e.target.value); ctx.cambio(); } },
      catalogos.vehiculos.map((x) => el('option', { value: String(x.id), selected: x.id === v.vid }, x.patente ? `${x.nombre} (${x.patente})` : x.nombre))),
    entrada(ctx, v, 'chofer', { list: 'nombres-hoja', 'aria-label': `Quién maneja ${i + 1}`, placeholder: 'Quién maneja' }),
    botonChico('✕', `Quitar vehículo ${i + 1}`, () => quitar(ctx, hoja.vehiculos, i))));
  const personal = evento.personal.map((p) => el('span', { class: 'chip-persona' }, p.nombre));
  return el('div', {}, lista,
    titulo('Responsable en el lugar'),
    nota('Quien decide cuando ustedes no están. Sale en el pie de todas las páginas del PDF.'),
    entrada(ctx, hoja, 'responsable', { list: 'nombres-hoja', 'aria-label': 'Responsable', placeholder: 'Nombre' }),
    titulo('Quiénes arman'),
    nota('El personal del evento sale de la agenda. Acá se suma gente de afuera.'),
    el('div', { class: 'arman-vivo' }, personal.length ? personal : el('span', { class: 'nota' }, 'Todavía no hay personal asignado en la agenda.')),
    extra,
    el('button', { type: 'button', class: 'boton borde chico', onclick: () => { hoja.armadoExtra.push(''); ctx.cambio(); ctx.repintar(); } }, icono('mas'), 'Agregar alguien de afuera'),
    titulo('Durante el evento'),
    durante,
    el('button', { type: 'button', class: 'boton borde chico', onclick: () => { hoja.durante.push({ nombre: '', tarea: '' }); ctx.cambio(); ctx.repintar(); } }, icono('mas'), 'Agregar persona'),
    titulo('Vehículos'),
    catalogos.vehiculos.length
      ? [vehiculos, el('button', { type: 'button', class: 'boton borde chico', onclick: () => { hoja.vehiculos.push({ vid: catalogos.vehiculos[0].id, chofer: '' }); ctx.cambio(); ctx.repintar(); } }, icono('mas'), 'Asignar vehículo')]
      : el('p', { class: 'nota' }, 'Todavía no hay vehículos. ', el('a', { href: '#/ajustes/catalogos' }, 'Cargalos en los catálogos.')));
}

/* ---------- acciones de la hoja ---------- */
async function duplicar(ctx) {
  try {
    await ctx.guardador.ahora();
    const eventos = (await api('/eventos')).filter((e) => !e.hoja && e.id !== ctx.evento.id && e.estado !== 'Cancelado');
    if (!eventos.length) { aviso('No hay eventos próximos sin hoja de ruta.'); return; }
    const sel = el('select', { 'aria-label': 'Evento de destino' }, eventos.map((e) => el('option', { value: String(e.id) }, `${etiquetaCorta(e.fecha)}, ${e.tipo}`)));
    abrirDialogo(el('h2', {}, 'Duplicar en otro evento'),
      el('p', {}, 'Se copia esta hoja (sin publicar) al evento que elijas. La fecha, el lugar y el personal salen del evento nuevo.'),
      sel,
      el('div', { class: 'botones' },
        el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Cancelar'),
        el('button', { class: 'boton primario chico', onclick: async () => {
          try {
            await api(`/eventos/${ctx.evento.id}/hoja/duplicar`, { metodo: 'POST', cuerpo: { destino: Number(sel.value) } });
            cerrarDialogo(); aviso('Hoja copiada. Revisala antes de publicar.');
            ir(`#/evento/${sel.value}/hoja/editar`);
          } catch (e) { cerrarDialogo(); fallo(e); }
        } }, 'Duplicar')));
  } catch (e) { fallo(e); }
}

async function despublicar(ctx) {
  if (!(await confirmar('Despublicar', 'El equipo deja de ver la hoja hasta que la vuelvas a publicar.', 'Despublicar'))) return;
  try { await api(`/eventos/${ctx.evento.id}/hoja/despublicar`, { metodo: 'POST' }); aviso('El equipo ya no la ve'); ctx.estado.publicada = false; ctx.estado.hayCambios = true; ctx.repintarTodo(); } catch (e) { fallo(e); }
}

async function borrarHoja(ctx) {
  if (!(await confirmar('Borrar hoja de ruta', 'Se borra la hoja de este evento, publicada y borrador. No se puede deshacer.', 'Borrar hoja', true))) return;
  try {
    ctx.guardador.detener(); borrarPendiente(ctx.evento.id);
    await api(`/eventos/${ctx.evento.id}/hoja`, { metodo: 'DELETE' });
    aviso('Hoja de ruta borrada'); ir(`#/evento/${ctx.evento.id}`);
  } catch (e) { fallo(e); }
}

async function publicar(ctx, boton) {
  boton.disabled = true;
  try {
    await ctx.guardador.ahora();
    if (ctx.guardador.pendiente()) {
      throw new Error(ctx.ultimoEstado === 'sin-senal' ? 'Sin señal: la hoja todavía no se guardó. Probá cuando vuelva.' : 'La hoja todavía no se guardó. Esperá un momento y probá de nuevo.');
    }
    const primera = !ctx.estado.publicada;
    const r = await api(`/eventos/${ctx.evento.id}/hoja/publicar`, { metodo: 'POST' });
    ctx.estado.publicada = true; ctx.estado.hayCambios = false;
    aviso(primera ? 'Publicada. El equipo ya la ve en el evento.' : r.cambios.length ? `Publicada con ${r.cambios.length === 1 ? '1 cambio' : `${r.cambios.length} cambios`}` : 'Publicada, sin cambios nuevos');
    ctx.repintarTodo();
  } catch (e) { boton.disabled = false; aviso(e.message || 'No se pudo publicar'); }
}

/* ---------- conflicto y pendiente sin señal ---------- */
function preguntarCual(titulo2, texto) {
  return new Promise((resolver) => {
    abrirDialogo(el('h2', {}, titulo2), el('p', {}, texto),
      el('div', { class: 'botones' },
        el('button', { class: 'boton suave chico', onclick: () => { cerrarDialogo(); resolver('suya'); } }, 'Quedarme con lo del otro'),
        el('button', { class: 'boton primario chico', onclick: () => { cerrarDialogo(); resolver('mia'); } }, 'Quedarme con lo mío')));
  });
}

const TEXTO_ESTADO = { guardado: 'Guardado', esperando: 'Guardando…', guardando: 'Guardando…', 'sin-senal': 'Sin señal: lo cargado queda en el celular', conflicto: 'La hoja cambió', error: 'No se guardó' };

/* ---------- vista ---------- */
export async function vistaEditorHoja(eventoId) {
  await frenarGuardador(eventoId); // si quedó uno de una visita anterior, termina su envío antes de leer
  const datos = await api(`/eventos/${eventoId}/hoja`);
  const pendiente = leerPendiente(eventoId);
  let mandarAlAbrir = null;
  if (pendiente?.hoja) {
    if (pendiente.version === datos.version) mandarAlAbrir = pendiente.hoja;
    else if ((await preguntarCual('Quedó algo sin mandar', 'En este celular hay cambios que no llegaron al servidor, y mientras tanto la hoja cambió. ¿Con cuál te quedás?')) === 'mia') mandarAlAbrir = pendiente.hoja;
    else borrarPendiente(eventoId);
  }

  const ctx = {
    hoja: mandarAlAbrir ? structuredClone(mandarAlAbrir) : datos.borrador,
    evento: datos.evento,
    catalogos: datos.catalogos,
    estado: { publicada: datos.publicada, hayCambios: datos.hayCambios },
  };
  const indicador = el('span', { class: 'guardado-estado', role: 'status' }, 'Guardado');
  const estadoHoja = el('span', { class: 'estado-hoja' });
  const cuerpo = el('div', { class: 'cuerpo-hoja' });
  const pestanas = el('div', { class: 'pestanas-hoja', role: 'tablist' });
  const botonPublicar = el('button', { class: 'boton primario', onclick: (e) => publicar(ctx, e.currentTarget) });

  const pintarEstado = () => {
    estadoHoja.textContent = !ctx.estado.publicada ? 'Borrador: el equipo todavía no la ve' : ctx.estado.hayCambios ? 'Publicada, con cambios sin publicar' : 'Publicada';
    estadoHoja.dataset.estado = !ctx.estado.publicada ? 'borrador' : ctx.estado.hayCambios ? 'cambios' : 'publicada';
    botonPublicar.textContent = ctx.estado.publicada ? 'Publicar cambios' : 'Publicar';
    botonPublicar.disabled = ctx.estado.publicada && !ctx.estado.hayCambios;
  };
  const pintarFalta = () => {
    const caja = cuerpo.querySelector('.falta');
    if (!caja) return;
    const p = pendientes(ctx.hoja);
    caja.replaceChildren(...(p.length ? [el('strong', {}, 'Falta completar'), el('ul', {}, p.map((x) => el('li', {}, x)))] : []));
    caja.hidden = !p.length;
  };
  ctx.repintar = () => {
    const [, , fn] = PESTANAS.find(([k]) => k === pestanaActual) ?? PESTANAS[0];
    const y = window.scrollY;
    cuerpo.replaceChildren(fn(ctx));
    pintarFalta();
    window.scrollTo(0, y);
  };
  ctx.repintarTodo = () => {
    pestanas.replaceChildren(...PESTANAS.map(([k, t]) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(k === pestanaActual),
      onclick: () => { pestanaActual = k; ctx.repintarTodo(); window.scrollTo(0, 0); } }, t)));
    pintarEstado();
    ctx.repintar();
  };
  ctx.cambio = () => {
    ctx.estado.hayCambios = true;
    pintarEstado();
    pintarFalta();
    ctx.guardador.cambio(ctx.hoja);
  };
  ctx.guardador = crearGuardador({
    eventoId,
    version: datos.version,
    pedir: (hoja, version) => api(`/eventos/${eventoId}/hoja`, { metodo: 'PUT', cuerpo: { contenido: hoja, version } }),
    alEstado: (e, msj) => {
      ctx.ultimoEstado = e;
      indicador.textContent = e === 'error' && msj ? `No se guardó: ${msj}` : TEXTO_ESTADO[e];
      indicador.dataset.estado = e;
    },
    // Otro socio guardó mientras se editaba: se carga su versión. Se pierde solo lo de los últimos segundos.
    alConflicto: async ({ suya, version }) => {
      await ctx.guardador.retomar(version);
      if (suya) ctx.hoja = suya;
      ctx.estado.hayCambios = true;
      ctx.repintarTodo();
      aviso('Otro socio cambió esta hoja recién. Se cargó su versión: revisá lo último que escribiste.', 7000);
    },
  });

  // Al salir del editor se manda lo que falte; si no hay señal queda en el celular.
  const alSalir = () => {
    if (location.hash === `#/evento/${eventoId}/hoja/editar`) return;
    window.removeEventListener('hashchange', alSalir);
    window.removeEventListener('beforeunload', antesDeCerrar);
    if (ctx.guardador.pendiente()) {
      ctx.guardador.ahora().then(() => { if (leerPendiente(eventoId)) aviso('La hoja quedó guardada en este celular. Se manda cuando la abras con señal.', 6000); });
    }
  };
  const antesDeCerrar = (e) => { if (ctx.guardador.pendiente()) { ctx.guardador.ahora(); e.preventDefault(); e.returnValue = ''; } };
  window.addEventListener('hashchange', alSalir);
  window.addEventListener('beforeunload', antesDeCerrar);

  if (mandarAlAbrir) { ctx.estado.hayCambios = true; ctx.guardador.cambio(ctx.hoja); ctx.guardador.ahora(); }
  ctx.repintarTodo();

  return el('section', { class: 'editor-hoja' },
    el('a', { class: 'volver', href: `#/evento/${eventoId}` }, icono('atras'), ctx.evento.tipo),
    el('div', { class: 'cabeza-hoja' }, el('h1', {}, 'Hoja de ruta'), indicador),
    estadoHoja,
    pestanas,
    cuerpo,
    el('div', { class: 'barra-hoja' },
      el('a', { class: 'boton borde', href: `#/evento/${eventoId}/hoja` }, 'Vista del equipo'),
      botonPublicar));
}
