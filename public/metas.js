// Metas del año (solo socios): lo que hay que reforzar en la empresa y en el personal, con su avance.
import { el, icono, aviso, ErrorApi, api, ir, abrirDialogo, cerrarDialogo, confirmar } from './base.js';
import { hoyTexto } from './fechas-app.js';

const fallo = (e) => aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.');
const ddmm = (f) => (f ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : '');
const ddmmaa = (f) => (f ? `${ddmm(f)}/${f.slice(0, 4)}` : '');
const barra = (avance) => el('div', { class: 'avance-barra', role: 'progressbar', 'aria-valuenow': String(avance), 'aria-valuemin': '0', 'aria-valuemax': '100' },
  el('span', { style: `width: ${avance}%` }));
const quien = (m) => (m.responsable ? m.responsable.nombre : 'Los dos');

async function accion(fn, despues) {
  try { await fn(); despues(); } catch (e) { fallo(e); }
}

/* ---------- lista ---------- */
export async function vistaMetas(anioPedido) {
  const datos = await api(`/metas${anioPedido ? `?anio=${anioPedido}` : ''}`);
  const { anio, resumen, metas } = datos;
  const fila = (m) => el('a', { class: `meta-fila${m.vencida ? ' vencida' : ''}${m.concluida ? ' concluida' : ''}`, href: `#/meta/${m.id}` },
    el('div', { class: 'meta-fila-titulo' }, el('span', {}, m.titulo), el('span', { class: 'meta-porcentaje' }, m.concluida ? 'Concluida' : `${m.avance}%`)),
    m.concluida ? null : barra(m.avance),
    el('span', { class: 'sub' },
      [quien(m), m.persona ? `con ${m.persona.nombre}` : null,
        m.concluida ? `cerrada el ${ddmm(m.concluidaEn)}` : m.fechaLimite ? `${m.vencida ? 'venció' : 'hasta'} el ${ddmm(m.fechaLimite)}` : null,
        m.porPasos && !m.concluida ? `${m.pasosResumen.hechos} de ${m.pasosResumen.total} pasos` : null].filter(Boolean).join(', ')));
  const grupo = (titulo, lista) => (lista.length ? [el('h2', { class: 'seccion' }, titulo), el('div', { class: 'meta-lista' }, lista.map(fila))] : null);
  const abiertas = metas.filter((m) => !m.concluida);
  const elegirAnio = datos.anios.length > 1
    ? el('select', { class: 'metas-anio', 'aria-label': 'Año', onchange: (e) => ir(`#/metas/${e.target.value}`) },
      datos.anios.map((a) => el('option', { value: String(a), selected: a === anio }, String(a))))
    : null;
  return el('section', {},
    el('a', { class: 'volver', href: '#/' }, icono('atras'), 'Agenda'),
    el('div', { class: 'barra' }, el('h1', { style: 'margin: 6px 0 12px; font-size: 34px' }, 'Metas'), elegirAnio),
    el('div', { class: 'tarjeta metas-resumen' },
      el('div', { class: 'meta-fila-titulo' }, el('strong', {}, `${anio}: ${resumen.avance}%`),
        el('span', { class: 'sub' }, `${resumen.concluidas} de ${resumen.total} concluidas`)),
      barra(resumen.avance)),
    el('button', { class: 'boton primario ancho', style: 'margin-top: 12px', onclick: () => formulario(null, datos) }, anio > datos.anioActual ? `Nueva meta para ${anio}` : 'Nueva meta'),
    metas.length ? null : el('p', { class: 'vacio' }, `Todavía no hay metas para ${anio}. Anotá la primera con "Nueva meta".`),
    grupo('Empresa', abiertas.filter((m) => m.categoria === 'Empresa')),
    grupo('Personal', abiertas.filter((m) => m.categoria === 'Personal')),
    grupo('Concluidas', metas.filter((m) => m.concluida)));
}

/* ---------- nueva / editar ---------- */
async function formulario(meta, datos) {
  let personas = [];
  try { personas = (await api('/personas')).filter((p) => p.activo && !p.es_socio || p.id === meta?.persona?.id); } catch (e) { return fallo(e); }
  const socios = datos.socios ?? [];
  const titulo = el('input', { name: 'titulo', value: meta?.titulo ?? '', maxlength: '200', required: true });
  const categoria = el('select', { name: 'categoria' }, ['Empresa', 'Personal'].map((c) => el('option', { value: c, selected: meta?.categoria === c }, c)));
  const responsable = el('select', { name: 'responsableId' }, el('option', { value: '' }, 'Los dos'),
    socios.map((s) => el('option', { value: String(s.id), selected: meta?.responsable?.id === s.id }, s.nombre)));
  const persona = el('select', { name: 'personaId' }, el('option', { value: '' }, 'Nadie en particular'),
    personas.map((p) => el('option', { value: String(p.id), selected: meta?.persona?.id === p.id }, p.nombre)));
  const fecha = el('input', { name: 'fechaLimite', type: 'date', value: meta?.fechaLimite ?? '' });
  const error = el('p', { class: 'error', hidden: true });
  const guardar = el('button', { class: 'boton primario chico', onclick: async () => {
    const cuerpo = { anio: meta ? undefined : datos.anio, titulo: titulo.value, categoria: categoria.value, responsableId: responsable.value || null, personaId: persona.value || null, fechaLimite: fecha.value || null };
    guardar.disabled = true;
    try {
      if (meta) { await api(`/metas/${meta.id}`, { metodo: 'PUT', cuerpo }); cerrarDialogo(); aviso('Meta guardada'); ir(`#/meta/${meta.id}`); }
      else { const { id } = await api('/metas', { metodo: 'POST', cuerpo }); cerrarDialogo(); aviso('Meta creada'); ir(`#/meta/${id}`); }
    } catch (e) {
      guardar.disabled = false;
      error.textContent = e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.'; error.hidden = false;
    }
  } }, 'Guardar');
  abrirDialogo(
    el('h2', {}, meta ? 'Editar meta' : 'Nueva meta'),
    el('div', { class: 'formulario' },
      el('label', { class: 'campo' }, 'Qué hay que lograr', titulo),
      el('label', { class: 'campo' }, 'Grupo', categoria),
      el('label', { class: 'campo' }, 'Se encarga', responsable),
      el('label', { class: 'campo' }, 'Persona del equipo', persona),
      el('label', { class: 'campo' }, 'Fecha límite (si tiene)', fecha)),
    error,
    el('div', { class: 'botones' }, el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Cancelar'), guardar));
  titulo.focus();
}

/* ---------- detalle ---------- */
export async function vistaMeta(id) {
  const m = await api(`/metas/${id}`);
  const recargar = () => ir(`#/meta/${id}`);
  const avance = m.porPasos
    ? el('p', { class: 'sub' }, `Sale de los pasos: ${m.pasosResumen.hechos} de ${m.pasosResumen.total} hechos.`)
    : m.concluida ? null : el('label', { class: 'campo' }, 'Mover el avance',
      el('input', { name: 'avance', type: 'range', min: '0', max: '100', step: '5', value: String(m.avance),
        oninput: (e) => { numero.textContent = `${e.target.value}%`; },
        onchange: (e) => accion(() => api(`/metas/${id}/avance`, { metodo: 'PUT', cuerpo: { avance: Number(e.target.value) } }), recargar) }));
  const numero = el('span', { class: 'avance-numero' }, `${m.avance}%`);

  const nuevoPaso = el('input', { name: 'paso', placeholder: 'Ej.: probarla en un evento', maxlength: '300' });
  const agregarPaso = () => {
    if (!nuevoPaso.value.trim()) return nuevoPaso.focus();
    accion(() => api(`/metas/${id}/pasos`, { metodo: 'POST', cuerpo: { texto: nuevoPaso.value } }), recargar);
  };
  nuevoPaso.addEventListener('keydown', (e) => { if (e.key === 'Enter') agregarPaso(); });
  const pasos = el('div', { class: 'meta-pasos' },
    m.pasos.map((p) => el('div', { class: 'fila-quitar' },
      el('label', { class: `paso${p.hecho ? ' hecho' : ''}` },
        el('input', { type: 'checkbox', checked: p.hecho, disabled: m.concluida, onchange: (e) => accion(() => api(`/metas/${id}/pasos/${p.id}`, { metodo: 'PATCH', cuerpo: { hecho: e.target.checked } }), recargar) }),
        el('span', {}, p.texto)),
      m.concluida ? el('span') : el('button', { class: 'icono-boton', 'aria-label': `Quitar el paso ${p.texto}`, onclick: async () => {
        if (await confirmar('Quitar paso', `Se quita "${p.texto}".`, 'Quitar', true)) accion(() => api(`/metas/${id}/pasos/${p.id}`, { metodo: 'DELETE' }), recargar);
      } }, icono('cruz')))),
    m.concluida ? null : el('div', { class: 'fila-campos', style: 'margin-top: 8px' },
      el('label', { class: 'campo' }, 'Paso nuevo', nuevoPaso),
      el('button', { class: 'boton borde chico', style: 'align-self: flex-end; min-height: 46px', onclick: agregarPaso }, 'Agregar paso')));

  const textoNota = el('textarea', { name: 'nota', maxlength: '1000', placeholder: 'Qué se hizo, qué falta' });
  const fechaNota = el('input', { name: 'fechaNota', type: 'date', value: hoyTexto() });
  const notas = el('div', {},
    el('div', { class: 'formulario' },
      el('label', { class: 'campo' }, 'Nota de avance', textoNota),
      el('div', { class: 'fila-campos' },
        el('label', { class: 'campo' }, 'Fecha', fechaNota),
        el('button', { class: 'boton borde chico', style: 'align-self: flex-end; min-height: 46px', onclick: () => {
          if (!textoNota.value.trim()) return textoNota.focus();
          accion(() => api(`/metas/${id}/notas`, { metodo: 'POST', cuerpo: { texto: textoNota.value, fecha: fechaNota.value } }), recargar);
        } }, 'Agregar nota'))),
    m.notas.map((n) => el('div', { class: 'meta-nota' },
      el('div', { class: 'meta-fila-titulo' }, el('span', { class: 'sub' }, `${ddmmaa(n.fecha)}${n.autor ? `, ${n.autor}` : ''}`),
        el('button', { class: 'icono-boton', 'aria-label': 'Borrar nota', onclick: async () => {
          if (await confirmar('Borrar nota', 'La nota se borra.', 'Borrar', true)) accion(() => api(`/metas/${id}/notas/${n.id}`, { metodo: 'DELETE' }), recargar);
        } }, icono('cruz'))),
      el('p', {}, n.texto))));

  const botones = el('div', { class: 'meta-botones' },
    el('button', { class: 'boton suave chico', onclick: () => formulario(m, { socios: m.socios }) }, 'Editar'),
    m.concluida
      ? el('button', { class: 'boton suave chico', onclick: () => accion(() => api(`/metas/${id}/reabrir`, { metodo: 'POST' }), recargar) }, 'Reabrir')
      : el('button', { class: 'boton primario chico', onclick: async () => {
        const texto = m.avance < 100 ? `Está en ${m.avance}%. Se cierra igual y pasa a Concluidas.` : 'Pasa a Concluidas.';
        if (await confirmar('Meta concluida', texto, 'Marcar concluida')) accion(() => api(`/metas/${id}/concluir`, { metodo: 'POST' }), () => { aviso('Meta concluida'); recargar(); });
      } }, 'Concluida'),
    m.concluida ? null : el('button', { class: 'boton suave chico', onclick: async () => {
      if (await confirmar(`Pasar a ${m.anio + 1}`, `La meta se mueve a ${m.anio + 1} con sus pasos y notas.`, `Pasar a ${m.anio + 1}`)) {
        accion(() => api(`/metas/${id}/pasar`, { metodo: 'POST' }), () => { aviso(`Meta pasada a ${m.anio + 1}`); ir(`#/metas/${m.anio}`); });
      }
    } }, `Pasar a ${m.anio + 1}`),
    el('button', { class: 'boton peligro chico', onclick: async () => {
      if (await confirmar('Borrar meta', `Se borra "${m.titulo}" con sus pasos y notas. No se puede deshacer.`, 'Borrar meta', true)) {
        accion(() => api(`/metas/${id}`, { metodo: 'DELETE' }), () => { aviso('Meta borrada'); ir(`#/metas/${m.anio}`); });
      }
    } }, 'Borrar'));

  return el('section', {},
    el('a', { class: 'volver', href: `#/metas/${m.anio}` }, icono('atras'), 'Metas'),
    el('h1', { style: 'margin: 6px 0 12px; font-size: 30px' }, m.titulo),
    el('div', { class: 'tarjeta' },
      el('div', { class: 'meta-fila-titulo' }, numero, m.concluida ? el('span', { class: 'etiqueta socio' }, `Concluida el ${ddmm(m.concluidaEn)}`) : null),
      barra(m.avance), avance),
    el('div', { class: 'meta-datos' },
      el('div', { class: 'fila-lectura' }, el('span', {}, 'Grupo'), el('span', {}, m.categoria)),
      el('div', { class: 'fila-lectura' }, el('span', {}, 'Se encarga'), el('span', {}, quien(m))),
      m.persona ? el('div', { class: 'fila-lectura' }, el('span', {}, 'Persona del equipo'), el('span', {}, m.persona.nombre)) : null,
      m.fechaLimite ? el('div', { class: `fila-lectura${m.vencida ? ' vencida' : ''}` }, el('span', {}, 'Fecha límite'), el('span', {}, `${ddmmaa(m.fechaLimite)}${m.vencida ? ' (vencida)' : ''}`)) : null),
    el('h2', { class: 'seccion' }, 'Pasos'),
    m.pasos.length ? null : el('p', { class: 'sub' }, 'Sin pasos, el avance se mueve a mano. Con pasos, sale solo de los que están hechos.'),
    pasos,
    el('h2', { class: 'seccion' }, 'Notas de avance'),
    notas,
    botones);
}
