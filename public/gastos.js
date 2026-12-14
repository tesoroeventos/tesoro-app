// Gastos de un evento: el equipo carga los suyos (comida, combustible) y los socios los aprueban.
import { leerMonto, pesos } from './montos.js';
import { sesion, esSocio, el, icono, aviso, ErrorApi, api, abrirDialogo, cerrarDialogo, confirmar } from './base.js';

const CONCEPTOS = ['Comida', 'Combustible', 'Otro'];
const conPersona = (ruta) => (esSocio() ? ruta : `${ruta}${ruta.includes('?') ? '&' : '?'}persona_id=${sesion.personaId}`);

export const estadoGasto = (g) => el('span', { class: `estado gasto-${g.estado}` }, g.estado === 'Pendiente' ? 'Para aprobar' : g.estado);

// quienes: [{ valor, texto }] para que el socio elija a nombre de quién va (null = extra del evento).
export function dialogoGasto({ eventoId, quienes = null, alGuardar }) {
  const error = el('p', { class: 'error', role: 'alert' });
  const otro = el('input', { 'aria-label': 'Qué fue', placeholder: 'Qué fue', hidden: true });
  const concepto = el('select', { 'aria-label': 'Concepto', onchange: () => { otro.hidden = concepto.value !== 'Otro'; if (!otro.hidden) otro.focus(); } },
    CONCEPTOS.map((c) => el('option', { value: c }, c)));
  const monto = el('input', { inputmode: 'numeric', 'aria-label': 'Monto del gasto', placeholder: '$' });
  const quien = quienes ? el('select', { 'aria-label': 'A nombre de' }, quienes.map((q) => el('option', { value: q.valor ?? '' }, q.texto))) : null;
  let foto = null;
  const nombreFoto = el('span', { class: 'archivo' });
  const entradaFoto = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp', hidden: true, onchange: () => {
    foto = entradaFoto.files[0] || null; nombreFoto.textContent = foto ? foto.name : '';
  } });
  const guardar = el('button', { class: 'boton primario chico', onclick: async () => {
    error.textContent = '';
    const texto = concepto.value === 'Otro' ? otro.value.trim() : concepto.value;
    const m = leerMonto(monto.value);
    if (!texto) { error.textContent = 'Contá qué fue el gasto.'; return; }
    if (m == null || Number.isNaN(m) || m <= 0) { error.textContent = 'El monto va en pesos, sin centavos, por ejemplo 15.000.'; return; }
    if (foto && foto.size > 10 * 1024 * 1024) { error.textContent = 'La foto pesa más de 10 MB. Probá con una más liviana.'; return; }
    const personaId = quienes ? (quien.value ? Number(quien.value) : null) : sesion.personaId;
    guardar.disabled = true;
    let id;
    try {
      ({ id } = await api(`/eventos/${eventoId}/gastos`, { metodo: 'POST', cuerpo: { persona_id: personaId, concepto: texto, monto: m } }));
    } catch (e) {
      error.textContent = e instanceof ErrorApi ? e.message : 'No hay conexión. El gasto no se cargó, probá de nuevo.';
      guardar.disabled = false;
      return;
    }
    let extra = '';
    if (foto) {
      try { await api(conPersona(`/gastos/${id}/foto`), { metodo: 'PUT', archivo: foto }); } catch (e) {
        extra = ` La foto no se subió: ${e instanceof ErrorApi ? e.message : 'no hay conexión'}.`;
      }
    }
    cerrarDialogo();
    aviso(`${esSocio() ? 'Gasto cargado.' : 'Gasto cargado. Queda para que lo aprueben Matias o Lucas.'}${extra}`, 5000);
    alGuardar();
  } }, 'Cargar gasto');
  abrirDialogo(
    el('h2', {}, 'Cargar un gasto'),
    el('div', { class: 'formulario' },
      quien ? el('label', { class: 'campo' }, 'A nombre de', quien) : null,
      el('label', { class: 'campo' }, 'Concepto', concepto), el('label', { class: 'campo' }, otro),
      el('label', { class: 'campo' }, 'Monto', monto),
      el('button', { type: 'button', class: 'subir', onclick: () => entradaFoto.click() }, icono('subir'), 'Foto del ticket (si tenés)'),
      nombreFoto, entradaFoto),
    error,
    el('div', { class: 'botones' }, el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Cancelar'), guardar));
}

export async function verTicket(gastoId) {
  try {
    const res = await api(conPersona(`/gastos/${gastoId}/foto`));
    const url = URL.createObjectURL(await res.blob());
    abrirDialogo(el('img', { class: 'foto-nov', src: url, alt: 'Foto del ticket' }),
      el('div', { class: 'botones' }, el('button', { class: 'boton suave chico', onclick: () => { cerrarDialogo(); URL.revokeObjectURL(url); } }, 'Cerrar')));
  } catch (e) { aviso(e instanceof ErrorApi ? e.message : 'No hay conexión para ver la foto.'); }
}

// Sección "Mis gastos" para alguien del equipo asignado al evento. Es la única plata que ve.
export async function seccionMisGastos(ev, recargar) {
  const gastos = await api(`/eventos/${ev.id}/gastos?persona_id=${sesion.personaId}`);
  const borrar = async (g) => {
    if (!(await confirmar('Borrar gasto', `Se borra "${g.concepto}" por ${pesos(g.monto)}.`, 'Borrar gasto', true))) return;
    try { await api(conPersona(`/gastos/${g.id}`), { metodo: 'DELETE' }); aviso('Gasto borrado'); recargar(); } catch (e) { aviso(e instanceof ErrorApi ? e.message : 'No hay conexión.'); }
  };
  return el('div', {},
    el('h2', { class: 'seccion', style: 'font-size: 20px' }, 'Mis gastos'),
    gastos.length ? gastos.map((g) => el('div', { class: 'gasto-fila' },
      el('div', { class: 'gasto-cuerpo' },
        el('span', { class: 'gasto-concepto' }, g.concepto),
        el('span', { class: 'gasto-linea' }, estadoGasto(g), g.tieneFoto ? el('button', { class: 'enlace chico-enlace', onclick: () => verTicket(g.id) }, 'Ver ticket') : null)),
      el('span', { class: 'monto' }, pesos(g.monto)),
      g.estado === 'Pendiente' ? el('button', { class: 'quitar', 'aria-label': `Borrar ${g.concepto}`, onclick: () => borrar(g) }, icono('cruz')) : null))
      : el('p', { class: 'vacio', style: 'padding: 4px 0' }, 'Si pagaste comida o combustible para este evento, cargalo acá y te lo devuelven con el pago.'),
    ev.estado !== 'Cancelado' ? el('button', { class: 'boton borde ancho', style: 'margin-top: 10px', onclick: () => dialogoGasto({ eventoId: ev.id, alGuardar: recargar }) }, icono('mas'), 'Cargar un gasto') : null);
}
