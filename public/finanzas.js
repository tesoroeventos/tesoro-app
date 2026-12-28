// Pantallas de Finanzas (solo socios): resumen del mes, cuenta de cada evento, pagos al personal y gastos.
import { leerMonto, pesos } from './montos.js';
import { etiquetaDia, hoyTexto } from './fechas-app.js';
import { el, icono, aviso, ErrorApi, api, ir, confirmar, abrirDialogo, cerrarDialogo } from './base.js';
import { numeroPresupuesto, fechaCorta } from './documento-presupuesto.js';
import { dialogoGasto, verTicket, estadoGasto } from './gastos.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
let mesVisto = hoyTexto().slice(0, 7);

const nombreMes = (mes) => { const [a, m] = mes.split('-').map(Number); return `${MESES[m - 1]} ${a}`; };
function moverMes(mes, delta) {
  const [a, m] = mes.split('-').map(Number);
  const f = new Date(a, m - 1 + delta, 1);
  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}`;
}
const fallo = (e) => aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.');
const volver = (href, texto) => el('a', { class: 'volver', href }, icono('atras'), texto);
const cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Campo de pesos: se escribe libre y al salir se muestra con puntos.
function entradaPesos(valor, attrs = {}) {
  return el('input', { inputmode: 'numeric', value: valor == null ? '' : pesos(valor), ...attrs,
    onblur: (e) => { const m = leerMonto(e.target.value); if (!Number.isNaN(m)) e.target.value = m == null ? '' : pesos(m); } });
}

/* ---------- resumen del mes ---------- */
function acceso(href, titulo, detalle, numero) {
  return el('a', { class: 'acceso', href },
    el('span', {}, el('span', { class: 'acceso-titulo' }, titulo), el('span', { class: 'acceso-detalle' }, detalle)),
    numero ? el('span', { class: 'acceso-numero' }, String(numero)) : el('span', { class: 'acceso-ok' }, icono('ok')));
}

function filaEventoFinanzas(e) {
  return el('a', { class: 'evento', href: `#/finanzas/evento/${e.eventoId}` },
    el('div', { class: 'cuerpo' },
      el('div', { class: 'arriba' }, el('span', { class: 'tipo' }, e.tipo), e.parteDe ? el('span', { class: 'estado' }, 'Otro día') : el('span', { class: `estado cobro-${e.estadoCobro.replace(' ', '-')}` }, e.estadoCobro)),
      el('span', { class: 'lugar' }, etiquetaDia(e.fecha), e.lugar ? `, ${e.lugar}` : ''),
      e.parteDe ? el('span', { class: 'lugar' }, `El monto está en el día 1, ${etiquetaDia(e.parteDe.fecha)}`) : null,
      el('span', { class: 'monto' }, e.ganancia == null ? 'Falta monto' : e.parteDe ? `Costo ${pesos(-e.ganancia)}` : `Ganancia ${pesos(e.ganancia)}`),
      e.faltanMontos ? el('span', { class: 'vencida', style: 'font-size: 14px' }, 'Faltan cargar pagos') : null));
}

/* ---------- gastos generales del mes ---------- */
const CATEGORIAS_GENERALES = ['Impuestos', 'Seguros', 'Cochera', 'Equipamiento', 'Mantenimiento', 'Vehículos', 'Otros'];

function dialogoGastoGeneral({ gasto = null, mes, socios, alGuardar }) {
  const error = el('p', { class: 'error', role: 'alert' });
  const hoy = hoyTexto();
  const fecha = el('input', { type: 'date', 'aria-label': 'Fecha del gasto general', value: gasto?.fecha ?? (hoy.startsWith(mes) ? hoy : `${mes}-01`) });
  const concepto = el('input', { 'aria-label': 'Concepto del gasto general', placeholder: 'Monotributo, seguro del Boxer…', value: gasto?.concepto ?? '' });
  const categoria = el('select', { 'aria-label': 'Categoría' }, CATEGORIAS_GENERALES.map((c) => el('option', { value: c, selected: gasto?.categoria === c }, c)));
  const monto = entradaPesos(gasto?.monto ?? null, { 'aria-label': 'Monto del gasto general', placeholder: '$' });
  const pago = el('select', { 'aria-label': 'Lo pagó' },
    el('option', { value: '' }, 'La caja'),
    socios.map((s) => el('option', { value: s.id, selected: gasto?.pagadoPor?.personaId === s.id }, `${s.nombre}, de su bolsillo`)));
  const nota = el('input', { 'aria-label': 'Nota del gasto general', placeholder: 'Opcional', value: gasto?.nota ?? '' });
  const guardar = el('button', { class: 'boton primario chico', onclick: async () => {
    error.textContent = '';
    const m = leerMonto(monto.value);
    if (!concepto.value.trim()) { error.textContent = 'Contá qué fue el gasto.'; return; }
    if (m == null || Number.isNaN(m)) { error.textContent = 'El monto va en pesos, sin centavos, por ejemplo 45.000.'; return; }
    const cuerpo = { fecha: fecha.value, concepto: concepto.value, categoria: categoria.value, monto: m, pagado_por: pago.value ? Number(pago.value) : null, nota: nota.value };
    guardar.disabled = true;
    try {
      if (gasto) await api(`/finanzas/gastos-generales/${gasto.id}`, { metodo: 'PUT', cuerpo });
      else await api('/finanzas/gastos-generales', { metodo: 'POST', cuerpo });
    } catch (e) { error.textContent = e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.'; guardar.disabled = false; return; }
    cerrarDialogo();
    aviso(gasto ? 'Gasto general guardado' : 'Gasto general cargado');
    alGuardar();
  } }, gasto ? 'Guardar' : 'Cargar gasto');
  abrirDialogo(
    el('h2', {}, gasto ? 'Gasto general' : 'Cargar gasto general'),
    el('div', { class: 'formulario' },
      el('label', { class: 'campo' }, 'Fecha', fecha),
      el('label', { class: 'campo' }, 'Concepto', concepto),
      el('label', { class: 'campo' }, 'Categoría', categoria),
      el('label', { class: 'campo' }, 'Monto', monto),
      el('label', { class: 'campo' }, 'Lo pagó', pago),
      el('label', { class: 'campo' }, 'Nota', nota)),
    error,
    el('div', { class: 'botones' }, el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Cancelar'), guardar));
}

function seccionGastosGenerales(mes, lista, socios) {
  const recargar = () => ir('#/finanzas');
  const filas = lista.map((g) => g.deLaPlanilla ? el('div', { class: 'gasto-fila' },
    el('div', { class: 'gasto-cuerpo' },
      el('span', { class: 'gasto-concepto' }, g.concepto),
      el('span', { class: 'gasto-linea' }, [fechaCorta(g.fecha), g.categoria, g.pagadoPor ? `Lo pagó ${g.pagadoPor.nombre}` : 'De la caja', 'De la planilla'].join(', '))),
    el('span', { class: 'monto' }, pesos(g.monto))) : el('div', { class: 'gasto-fila' },
    el('button', { class: 'gasto-cuerpo gg-abrir', 'aria-label': `Editar ${g.concepto}`, onclick: () => dialogoGastoGeneral({ gasto: g, mes, socios, alGuardar: recargar }) },
      el('span', { class: 'gasto-concepto' }, g.concepto),
      el('span', { class: 'gasto-linea' }, [fechaCorta(g.fecha), g.categoria, g.pagadoPor ? `Lo pagó ${g.pagadoPor.nombre}` : 'De la caja'].join(', '))),
    el('span', { class: 'monto' }, pesos(g.monto)),
    el('button', { class: 'quitar', 'aria-label': `Borrar ${g.concepto}`, onclick: async () => {
      if (!(await confirmar('Borrar gasto general', `Se borra ${g.concepto} de ${pesos(g.monto)}.`, 'Borrar', true))) return;
      try { await api(`/finanzas/gastos-generales/${g.id}`, { metodo: 'DELETE' }); aviso('Gasto general borrado'); recargar(); } catch (e) { fallo(e); }
    } }, icono('cruz'))));
  return el('div', { class: 'gastos-generales' },
    el('h2', { class: 'seccion' }, 'Gastos generales'),
    filas.length ? filas : el('p', { class: 'vacio' }, 'Monotributo, seguros, cocheras y cuotas del mes. Se reparten entre los socios.'),
    el('button', { class: 'boton borde chico', style: 'margin-top: 10px', onclick: () => dialogoGastoGeneral({ mes, socios, alGuardar: recargar }) }, 'Cargar gasto general'));
}

export async function vistaFinanzas() {
  const mes = mesVisto;
  const [r, eventos, paraCargar, gastos, deudas, generales, personas, porCobrar, aDevolver] = await Promise.all([
    api(`/finanzas/resumen?mes=${mes}`), api(`/finanzas/eventos?mes=${mes}`), api('/finanzas/para-cargar'), api('/finanzas/gastos-pendientes'), api('/finanzas/deudas'),
    api(`/finanzas/gastos-generales?mes=${mes}`), api('/personas'), api('/finanzas/falta-cobrar'), api('/finanzas/devoluciones')]);
  const totalADevolver = aDevolver.reduce((s, d) => s + d.total, 0);
  const totalPorCobrar = porCobrar.reduce((s, e) => s + e.falta, 0);
  // En "Lo pagó" van los socios activos y, si un gasto ya lo pagó alguien que dejó de estarlo, también esa persona.
  const socios = personas.filter((p) => p.es_socio && p.activo);
  const pagadores = [...socios, ...personas.filter((p) => !socios.includes(p) && generales.some((g) => g.pagadoPor?.personaId === p.id))];
  const cambiar = (delta) => { mesVisto = moverMes(mesVisto, delta); ir('#/finanzas'); };
  const totalDeuda = deudas.reduce((s, d) => s + d.total, 0);
  const notas = [];
  if (r.eventosSinMonto) notas.push(`${cuantos(r.eventosSinMonto, 'evento sin monto', 'eventos sin monto')}: no suma${r.eventosSinMonto === 1 ? '' : 'n'} en la ganancia.`);
  if (r.eventosConMontosSinCargar) notas.push(`${cuantos(r.eventosConMontosSinCargar, 'evento tiene', 'eventos tienen')} pagos sin cargar: la ganancia todavía puede bajar.`);
  const dato = (titulo, valor) => el('div', { class: 'dato-mes' }, el('span', {}, titulo), el('strong', {}, pesos(valor)));

  return el('section', { class: 'agenda' },
    el('div', { class: 'barra' }, el('h1', { style: 'font-size: 32px' }, 'Finanzas')),
    el('div', { class: 'selector-mes' },
      el('button', { class: 'icono-boton', 'aria-label': 'Mes anterior', onclick: () => cambiar(-1) }, icono('atras')),
      el('span', {}, nombreMes(mes)),
      el('button', { class: 'icono-boton', 'aria-label': 'Mes siguiente', style: 'transform: scaleX(-1)', onclick: () => cambiar(1) }, icono('atras'))),
    el('div', { class: 'resumen-mes' },
      el('span', { class: 'resumen-etiqueta' }, 'Ganancia del mes'),
      el('span', { class: `resumen-ganancia${r.ganancia < 0 ? ' en-perdida' : ''}` }, pesos(r.ganancia)),
      repartoSocios(r.ganancia, r.porSocio, (s) => el('div', {}, el('span', {}, `Le toca a ${s.nombre}`), el('strong', {}, pesos(s.monto))), 'socios-mes', true),
      el('div', { class: 'datos-mes' },
        dato('Facturado', r.facturado), dato('Cobrado', r.cobrado), dato('Falta cobrar', r.pendienteCobro), dato('Falta pagar al personal', r.pendientePersonal),
        dato('Gastos generales', r.gastosGenerales)),
      notas.length ? el('p', { class: 'advertencia' }, notas.join(' ')) : null),
    el('div', { class: 'accesos' },
      acceso('#/finanzas/pagos', 'Para cargar pagos', paraCargar.length ? `${cuantos(paraCargar.length, 'evento', 'eventos')} con personas sin monto` : 'Está todo cargado', paraCargar.length),
      acceso('#/finanzas/gastos', 'Gastos para aprobar', gastos.length ? 'Cargados por el equipo' : 'No hay gastos esperando', gastos.length),
      acceso('#/finanzas/falta-cobrar', 'Falta cobrar', porCobrar.length ? `${pesos(totalPorCobrar)} de ${cuantos(porCobrar.length, 'evento', 'eventos')}, de todos los meses` : 'Está todo cobrado', porCobrar.length),
      acceso('#/finanzas/deudas', 'A pagar al personal', deudas.length ? `${pesos(totalDeuda)} entre ${cuantos(deudas.length, 'persona', 'personas')}` : 'No se le debe a nadie', deudas.length),
      acceso('#/finanzas/devoluciones', 'A devolver a socios', aDevolver.length ? `${pesos(totalADevolver)}: ${aDevolver.map((d) => d.nombre).join(' y ')} ${aDevolver.length > 1 ? 'pusieron' : 'puso'} de su bolsillo` : 'No hay nada para devolver', aDevolver.length)),
    el('h2', { class: 'seccion' }, `Eventos de ${MESES[Number(mes.slice(5)) - 1].toLowerCase()}`),
    eventos.length ? eventos.map(filaEventoFinanzas)
      : el('p', { class: 'vacio' }, 'No hay eventos confirmados de este mes que ya hayan pasado. Un evento entra en finanzas desde el día que se hace.'),
    seccionGastosGenerales(mes, generales, pagadores));
}

/* ---------- falta cobrar ---------- */
export async function vistaFaltaCobrar() {
  const lista = await api('/finanzas/falta-cobrar');
  const total = lista.reduce((s, e) => s + e.falta, 0);
  return el('section', { class: 'agenda' },
    volver('#/finanzas', 'Finanzas'),
    el('h1', { style: 'font-size: 32px; margin: 6px 0 4px' }, 'Falta cobrar'),
    lista.length ? el('p', { class: 'nota', style: 'margin: 0 0 10px' }, `${pesos(total)} en ${cuantos(lista.length, 'evento', 'eventos')}`) : null,
    lista.length ? lista.map((e) => el('a', { class: 'evento', href: `#/finanzas/evento/${e.eventoId}` },
      el('div', { class: 'cuerpo' },
        el('div', { class: 'arriba' }, el('span', { class: 'tipo' }, e.tipo), el('span', { class: 'monto' }, pesos(e.falta))),
        el('span', { class: 'lugar' }, etiquetaDia(e.fecha), e.fecha.slice(0, 4) !== hoyTexto().slice(0, 4) ? ` ${e.fecha.slice(0, 4)}` : '', e.lugar ? `, ${e.lugar}` : ''),
        el('span', { class: 'lugar' }, e.cobrado ? `Cobrado ${pesos(e.cobrado)} de ${pesos(e.monto)}` : `Sin cobrar, ${pesos(e.monto)}`))))
      : el('p', { class: 'vacio' }, 'Está todo cobrado.'));
}

/* ---------- cuenta de un evento ---------- */
export async function vistaEventoFinanzas(id) {
  const c = await api(`/finanzas/eventos/${id}`);
  const recargar = () => ir(`#/finanzas/evento/${id}`);
  const error = el('p', { class: 'error', role: 'alert' });
  const accion = async (fn, texto) => { try { await fn(); if (texto) aviso(texto); recargar(); } catch (e) { fallo(e); } };

  // Monto del evento
  let bloqueMonto;
  if (c.parteDe) {
    bloqueMonto = el('div', { class: 'linea-plata' }, el('span', {}, 'Monto', el('small', {}, 'Está en el ', el('a', { href: `#/finanzas/evento/${c.parteDe.eventoId}` }, `día 1, ${etiquetaDia(c.parteDe.fecha)}`))),
      el('strong', {}, 'Otro día'));
  } else if (c.historia) {
    bloqueMonto = el('div', { class: 'linea-plata' }, el('span', {}, 'Monto', el('small', {}, 'De la planilla')), el('strong', {}, c.monto == null ? 'Sin monto' : pesos(c.monto)));
  } else if (c.presupuesto) {
    bloqueMonto = el('div', { class: 'linea-plata' }, el('span', {}, 'Monto', el('small', {}, 'Lo pone el ', el('a', { href: `#/presupuesto/${c.presupuesto.id}` }, `presupuesto ${numeroPresupuesto(c.presupuesto.numero)}`))),
      el('strong', {}, pesos(c.monto)));
  } else {
    const entrada = entradaPesos(c.monto, { 'aria-label': 'Monto del evento', placeholder: 'Sin cargar' });
    bloqueMonto = el('div', { class: 'linea-plata' }, el('span', {}, 'Monto', el('small', {}, 'Cargado a mano')),
      el('span', { class: 'con-boton' }, entrada, el('button', { class: 'boton borde chico', onclick: () => {
        const v = leerMonto(entrada.value);
        if (Number.isNaN(v)) { error.textContent = 'El monto va sin centavos, por ejemplo 900.000.'; return; }
        accion(() => api(`/finanzas/eventos/${id}/monto`, { metodo: 'PUT', cuerpo: { monto: v } }), 'Monto guardado');
      } }, 'Guardar')));
  }

  // Cobros
  const fechaCobro = el('input', { type: 'date', value: hoyTexto(), 'aria-label': 'Fecha del cobro' });
  const montoCobro = el('input', { inputmode: 'numeric', placeholder: '$', 'aria-label': 'Monto cobrado' });
  const notaCobro = el('input', { placeholder: 'Seña, saldo…', 'aria-label': 'Nota del cobro' });
  const cobros = el('div', {},
    c.cobros.map((k) => el('div', { class: 'gasto-fila' },
      el('div', { class: 'gasto-cuerpo' }, el('span', { class: 'gasto-concepto' }, k.nota || 'Cobro'), el('span', { class: 'gasto-linea' }, fechaCorta(k.fecha))),
      el('span', { class: 'monto' }, pesos(k.monto)),
      el('button', { class: 'quitar', 'aria-label': `Borrar el cobro de ${pesos(k.monto)}`, onclick: async () => {
        if (await confirmar('Borrar cobro', `Se borra el cobro de ${pesos(k.monto)} del ${fechaCorta(k.fecha)}.`, 'Borrar cobro', true)) accion(() => api(`/finanzas/cobros/${k.id}`, { metodo: 'DELETE' }), 'Cobro borrado');
      } }, icono('cruz')))),
    el('div', { class: 'alta-cobro' }, fechaCobro, montoCobro, notaCobro,
      el('button', { class: 'boton borde chico', onclick: () => {
        const m = leerMonto(montoCobro.value);
        if (m == null || Number.isNaN(m) || m <= 0) { error.textContent = 'El cobro va en pesos, sin centavos.'; return; }
        accion(() => api(`/finanzas/eventos/${id}/cobros`, { metodo: 'POST', cuerpo: { fecha: fechaCobro.value, monto: m, nota: notaCobro.value } }), 'Cobro registrado');
      } }, 'Agregar cobro')));

  // Personal
  const entradas = new Map();
  const personal = c.personal.map((p) => {
    if (p.esSocio) return el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre), el('span', { class: 'socio' }, 'Socio, va por el 50/50'));
    if (p.pagadoEn) return el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre, el('small', { class: 'pagado' }, `Pagado el ${fechaCorta(p.pagadoEn)}`)), el('span', { class: 'monto' }, pesos(p.monto ?? 0)));
    if (c.historia) return el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre, el('small', { class: 'vencida' }, 'Falta pagar')), el('span', { class: 'monto' }, p.monto == null ? 'Sin monto' : pesos(p.monto)));
    const input = entradaPesos(p.monto, { 'aria-label': `Monto de ${p.nombre}`, placeholder: 'Sin cargar' });
    entradas.set(p.personaId, input);
    return el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre), input);
  });
  const guardarMontos = entradas.size ? el('button', { class: 'boton borde ancho', style: 'margin-top: 10px', onclick: () => {
    const montos = [];
    for (const [pid, input] of entradas) {
      const v = leerMonto(input.value);
      if (Number.isNaN(v)) { error.textContent = 'Los montos van sin centavos, por ejemplo 40.000.'; return; }
      montos.push({ persona_id: pid, monto: v });
    }
    accion(() => api(`/finanzas/eventos/${id}/montos`, { metodo: 'PUT', cuerpo: { montos } }), 'Pagos guardados');
  } }, 'Guardar pagos') : null;

  // Gastos
  const quienes = [{ valor: null, texto: 'Extra del evento (flete, compras)' },
    ...c.personal.map((p) => ({ valor: p.personaId, texto: p.esSocio ? `${p.nombre} (lo puso de su bolsillo)` : p.nombre }))];
  const gastos = c.gastos.map((g) => el('div', { class: 'gasto-fila' },
    el('div', { class: 'gasto-cuerpo' },
      el('span', { class: 'gasto-concepto' }, g.concepto),
      el('span', { class: 'gasto-linea' }, g.nombre || 'Extra del evento', estadoGasto(g),
        g.tieneFoto ? el('button', { class: 'enlace chico-enlace', onclick: () => verTicket(g.id) }, 'Ver ticket') : null),
      g.estado === 'Pendiente' && !c.historia ? el('span', { class: 'botones-gasto' },
        el('button', { class: 'boton primario chico', onclick: () => accion(() => api(`/gastos/${g.id}/aprobar`, { metodo: 'POST' }), 'Gasto aprobado') }, 'Aprobar'),
        el('button', { class: 'boton peligro chico', onclick: () => accion(() => api(`/gastos/${g.id}/rechazar`, { metodo: 'POST' }), 'Gasto rechazado') }, 'Rechazar')) : null),
    el('span', { class: `monto${g.estado === 'Rechazado' ? ' tachado' : ''}` }, pesos(g.monto))));

  const linea = (texto, valor, clase = '') => el('div', { class: `cuenta-linea ${clase}` }, el('span', {}, texto), el('span', {}, valor));
  const cuenta = c.monto == null
    ? el('p', { class: 'advertencia' }, 'Falta el monto del evento: sin eso no hay ganancia.')
    : el('div', { class: 'cuenta' },
      linea('Monto', pesos(c.monto)), linea('Personal', `− ${pesos(c.totalPersonal)}`), linea('Gastos', `− ${pesos(c.totalGastos)}`),
      linea('Ganancia', pesos(c.ganancia), 'total'),
      repartoSocios(c.ganancia, c.porSocio, (s) => linea(`Le toca a ${s.nombre}`, pesos(s.monto), 'socio')),
      c.faltanMontos ? el('p', { class: 'nota', style: 'margin-top: 6px' }, 'Hay personas sin monto: la ganancia todavía puede bajar.') : null);

  const sub = (t, extra) => el('div', { class: 'barra', style: 'margin: 26px 0 4px' }, el('h2', { style: 'font-size: 22px' }, t), extra ?? null);
  return el('section', { class: 'detalle' },
    volver('#/finanzas', 'Finanzas'),
    el('div', {}, el('span', { class: 'cinta' }, etiquetaDia(c.fecha))),
    el('h1', {}, c.tipo),
    el('span', { class: 'lugar', style: 'color: var(--tiza-2)' }, [c.cliente, c.lugar].filter(Boolean).join(', ')),
    c.estado === 'Cancelado' ? el('p', { class: 'advertencia', style: 'margin-top: 12px' }, 'Evento cancelado: no cuenta en ningún total.') : null,
    c.historia ? el('p', { class: 'cartel-historia' }, 'Historia de 2026 (de la planilla). No se cambia: solo se registran cobros y se paga lo que se debe desde "A pagar al personal".') : null,
    sub('Cuenta'), cuenta,
    sub('Cobros', el('span', { class: `estado cobro-${c.estadoCobro.replace(' ', '-')}` }, c.estadoCobro)),
    bloqueMonto, c.parteDe ? null : [linea('Cobrado', pesos(c.cobrado)), cobros],
    sub('Personal'), personal.length ? personal : el('p', { class: 'vacio' }, 'No hubo nadie asignado.'), guardarMontos,
    sub('Gastos', c.historia ? null : el('button', { class: 'boton borde chico', onclick: () => dialogoGasto({ eventoId: id, quienes, alGuardar: recargar }) }, 'Cargar gasto')),
    gastos.length ? gastos : el('p', { class: 'vacio' }, 'Sin gastos.'),
    error);
}

/* ---------- para cargar pagos ---------- */
export async function vistaParaCargar() {
  const eventos = await api('/finanzas/para-cargar');
  const tarjeta = (e) => {
    const entradas = e.personas.map((p) => [p, entradaPesos(null, { 'aria-label': `Monto de ${p.nombre}`, placeholder: '$' })]);
    const error = el('p', { class: 'error', role: 'alert' });
    const caja = el('div', { class: 'tarjeta', style: 'margin-top: 12px' },
      el('a', { href: `#/finanzas/evento/${e.eventoId}`, class: 'tarjeta-titulo' }, el('span', { class: 'tipo' }, e.tipo), el('span', { class: 'lugar' }, etiquetaDia(e.fecha), e.lugar ? `, ${e.lugar}` : '')),
      entradas.map(([p, input]) => el('div', { class: 'persona-fila' }, el('span', { class: 'nombre-p' }, p.nombre), input)),
      error,
      el('button', { class: 'boton primario', onclick: async (ev) => {
        const boton = ev.currentTarget;
        const montos = [];
        for (const [p, input] of entradas) {
          const v = leerMonto(input.value);
          if (Number.isNaN(v)) { error.textContent = `El monto de ${p.nombre} va sin centavos.`; return; }
          if (v != null) montos.push({ persona_id: p.personaId, monto: v });
        }
        if (!montos.length) { error.textContent = 'Cargá al menos un monto (0 si no cobra).'; return; }
        boton.disabled = true;
        try { await api(`/finanzas/eventos/${e.eventoId}/montos`, { metodo: 'PUT', cuerpo: { montos } }); aviso('Pagos guardados'); ir('#/finanzas/pagos'); } catch (err) { error.textContent = err instanceof ErrorApi ? err.message : 'No hay conexión.'; boton.disabled = false; }
      } }, 'Guardar'));
    return caja;
  };
  return el('section', {},
    volver('#/finanzas', 'Finanzas'),
    el('h1', { style: 'margin: 6px 0 4px; font-size: 34px' }, 'Para cargar pagos'),
    el('p', { class: 'subtitulo' }, 'Lo que cobra cada uno por evento. Si alguien fue y no cobra, poné 0.'),
    eventos.length ? eventos.map(tarjeta) : el('p', { class: 'vacio' }, 'No hay pagos para cargar. Cuando pase un evento con gente sin monto, aparece acá.'));
}

/* ---------- gastos para aprobar ---------- */
export async function vistaGastosPendientes() {
  const gastos = await api('/finanzas/gastos-pendientes');
  const accion = async (ruta, texto) => { try { await api(ruta, { metodo: 'POST' }); aviso(texto); ir('#/finanzas/gastos'); } catch (e) { fallo(e); } };
  return el('section', {},
    volver('#/finanzas', 'Finanzas'),
    el('h1', { style: 'margin: 6px 0 12px; font-size: 34px' }, 'Gastos para aprobar'),
    gastos.length ? gastos.map((g) => el('div', { class: 'gasto-fila' },
      el('div', { class: 'gasto-cuerpo' },
        el('span', { class: 'gasto-concepto' }, `${g.nombre || 'Extra'}: ${g.concepto}`),
        el('a', { class: 'gasto-linea', href: `#/finanzas/evento/${g.eventoId}` }, `${etiquetaDia(g.fecha)}, ${g.evento}`),
        el('span', { class: 'botones-gasto' },
          el('button', { class: 'boton primario chico', onclick: () => accion(`/gastos/${g.id}/aprobar`, 'Gasto aprobado') }, 'Aprobar'),
          el('button', { class: 'boton peligro chico', onclick: () => accion(`/gastos/${g.id}/rechazar`, 'Gasto rechazado') }, 'Rechazar'),
          g.tieneFoto ? el('button', { class: 'enlace chico-enlace', onclick: () => verTicket(g.id) }, 'Ver ticket') : null)),
      el('span', { class: 'monto' }, pesos(g.monto))))
      : el('p', { class: 'vacio' }, 'No hay gastos esperando. Cuando alguien del equipo cargue uno, aparece acá.'));
}

/* ---------- a pagar al personal ---------- */
// "Le toca a" solo cuando hay ganancia para repartir: nunca muestra montos negativos.
function repartoSocios(ganancia, porSocio, fila, clase = null, delMes = false) {
  if (ganancia == null) return porSocio.map(fila);
  if (ganancia <= 0) return el('p', { class: 'sin-reparto' }, ganancia < 0 && delMes ? 'No hay ganancia para repartir: el mes cerró en pérdida.' : 'No hay ganancia para repartir.');
  return clase ? el('div', { class: clase }, porSocio.map(fila)) : porSocio.map(fila);
}

/* ---------- a devolver a socios ---------- */
export async function vistaDevoluciones() {
  const lista = await api('/finanzas/devoluciones');
  return el('section', {},
    volver('#/finanzas', 'Finanzas'),
    el('h1', { style: 'margin: 6px 0 4px; font-size: 34px' }, 'A devolver a socios'),
    el('p', { class: 'nota', style: 'margin: 0 0 12px; display: block' }, 'Lo que cada uno puso de su bolsillo para Tesoro y todavía no se le devolvió.'),
    lista.length ? lista.map((d) => el('a', { class: 'persona', href: `#/finanzas/devolucion/${d.personaId}`, style: 'text-decoration: none; color: var(--tiza)' },
      el('span', {}, el('span', { class: 'nom' }, d.nombre), el('span', { class: 'sub' }, cuantos(d.items.length, 'gasto', 'gastos'))),
      el('span', { class: 'monto' }, pesos(d.total))))
      : el('p', { class: 'vacio' }, 'No hay nada para devolver.'));
}

export async function vistaDevolucion(personaId) {
  const d = (await api('/finanzas/devoluciones')).find((x) => x.personaId === personaId);
  if (!d) {
    return el('section', {}, volver('#/finanzas/devoluciones', 'A devolver'), el('h1', { style: 'margin-top: 6px' }, 'Está todo devuelto'),
      el('p', { class: 'subtitulo' }, 'A este socio no se le debe nada.'));
  }
  const devolver = async (ev) => {
    if (!(await confirmar(`Devolver a ${d.nombre}`, `Se marca todo como devuelto hoy: ${pesos(d.total)}.`, 'Marcar devuelto'))) return;
    ev.target.disabled = true;
    try { const r = await api(`/finanzas/devoluciones/${personaId}/devolver`, { metodo: 'POST' }); aviso(`Devuelto: ${pesos(r.total)} a ${d.nombre}`); ir('#/finanzas/devoluciones'); } catch (e) { fallo(e); ev.target.disabled = false; }
  };
  return el('section', {},
    volver('#/finanzas/devoluciones', 'A devolver'),
    el('h1', { style: 'margin: 6px 0 12px; font-size: 38px' }, d.nombre),
    d.items.map((it) => el('div', { class: 'gasto-fila' },
      el('div', { class: 'gasto-cuerpo' },
        el('span', { class: 'gasto-concepto' }, it.concepto),
        it.tipo === 'gasto'
          ? el('a', { class: 'gasto-linea', href: `#/finanzas/evento/${it.eventoId}` }, `${etiquetaDia(it.fecha)}, gasto de ${it.evento}`)
          : el('span', { class: 'gasto-linea' }, `${etiquetaDia(it.fecha)}, gasto general`)),
      el('span', { class: 'monto' }, pesos(it.monto)))),
    el('div', { class: 'total-vivo', style: 'margin-top: 16px' }, el('span', {}, 'Total'), el('strong', {}, pesos(d.total))),
    el('button', { class: 'boton primario', style: 'margin-top: 14px; width: 100%', onclick: devolver }, 'Marcar devuelto'));
}

export async function vistaDeudas() {
  const deudas = await api('/finanzas/deudas');
  return el('section', {},
    volver('#/finanzas', 'Finanzas'),
    el('h1', { style: 'margin: 6px 0 12px; font-size: 34px' }, 'A pagar al personal'),
    deudas.length ? deudas.map((d) => el('a', { class: 'persona', href: `#/finanzas/deuda/${d.personaId}`, style: 'text-decoration: none; color: var(--tiza)' },
      el('span', {}, el('span', { class: 'nom' }, d.nombre), el('span', { class: 'sub' }, cuantos(d.items.length, 'cosa para pagar', 'cosas para pagar'))),
      el('span', { class: 'monto' }, pesos(d.total))))
      : el('p', { class: 'vacio' }, 'No se le debe nada a nadie.'));
}

export async function vistaDeuda(personaId) {
  const d = (await api('/finanzas/deudas')).find((x) => x.personaId === personaId);
  if (!d) {
    return el('section', {}, volver('#/finanzas/deudas', 'A pagar'), el('h1', { style: 'margin-top: 6px' }, 'Está todo pagado'),
      el('p', { class: 'subtitulo' }, 'A esta persona no se le debe nada.'));
  }
  const pagar = async (ev) => {
    if (!(await confirmar(`Pagar a ${d.nombre}`, `Se marca todo como pagado hoy: ${pesos(d.total)}.`, 'Marcar pagado'))) return;
    ev.target.disabled = true;
    try { const r = await api(`/finanzas/deudas/${personaId}/pagar`, { metodo: 'POST' }); aviso(`Pagado: ${pesos(r.total)} a ${d.nombre}`); ir('#/finanzas/deudas'); } catch (e) { fallo(e); ev.target.disabled = false; }
  };
  return el('section', {},
    volver('#/finanzas/deudas', 'A pagar'),
    el('h1', { style: 'margin: 6px 0 12px; font-size: 38px' }, d.nombre),
    d.items.map((it) => el('div', { class: 'gasto-fila' },
      el('div', { class: 'gasto-cuerpo' },
        el('span', { class: 'gasto-concepto' }, it.tipo === 'pago' ? 'Pago del evento' : `Gasto: ${it.concepto}`),
        el('a', { class: 'gasto-linea', href: `#/finanzas/evento/${it.eventoId}` }, `${etiquetaDia(it.fecha)}, ${it.evento}`)),
      el('span', { class: 'monto' }, pesos(it.monto)))),
    el('div', { class: 'total-vivo', style: 'margin-top: 16px' }, el('span', {}, 'Total'), el('strong', {}, pesos(d.total))),
    el('button', { class: 'boton primario ancho', style: 'margin-top: 14px', onclick: pagar }, 'Pagar todo'));
}
