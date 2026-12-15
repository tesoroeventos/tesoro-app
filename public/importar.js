// Carga de datos preparados desde las planillas (solo socios).
import { el, icono, aviso, ErrorApi, api, confirmar } from './base.js';
import { pesos } from './montos.js';
import { etiquetaDia } from './fechas-app.js';

const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const nombreMes = (mes) => `${MESES[Number(mes.slice(5)) - 1]} ${mes.slice(0, 4)}`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const fallo = (e) => aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.');
const ORIGEN = { 'agenda-2026': 'Agenda de 2026', 'finanzas-2026': 'Finanzas de 2026' };

function tablaMeses(porMes) {
  if (!porMes.length) return null;
  return el('div', { class: 'carga-meses' },
    el('h2', { class: 'seccion' }, 'Por mes'),
    porMes.map((m) => el('div', { class: 'tarjeta carga-mes' },
      el('div', { class: 'fila' }, el('strong', {}, nombreMes(m.mes)), el('span', {}, `Ganancia ${pesos(m.ganancia)}`)),
      el('div', { class: 'carga-mes-numeros' },
        ...[['Facturado', m.facturado], ['Cobrado', m.cobrado], ['Personal', m.personal], ['Gastos', m.gastos], ['Gastos generales', m.gastosGenerales]]
          .map(([t, v]) => el('span', {}, el('span', { class: 'sub' }, t), pesos(v)))))));
}

function advertencias(p) {
  const cajas = [];
  if (p.nombresFaltantes.length) {
    cajas.push(el('div', { class: 'carga-aviso' }, el('strong', {}, 'Nombres que no están en la app'),
      el('p', {}, p.nombresFaltantes.join(', ')),
      el('p', { class: 'sub' }, p.origen === 'agenda-2026'
        ? 'No se asignan. Quedan anotados en las observaciones del evento. Si son del equipo, agregalos en Personas y volvé a cargar.'
        : 'Se crean como personas de baja, para que sus pagos queden a su nombre.')));
  }
  if (p.duplicados.length) {
    cajas.push(el('div', { class: 'carga-aviso' }, el('strong', {}, 'Ya están en la app y no se cargan'),
      p.duplicados.map((d) => el('p', {}, `${etiquetaDia(d.fecha)}: ${d.tipo}`))));
  }
  if (p.pagosQueSeMantienen?.length) {
    cajas.push(el('div', { class: 'carga-aviso' }, el('strong', {}, 'Pagos hechos en la app que se mantienen'),
      el('p', { class: 'sub' }, 'El archivo los trae sin pagar, pero ya se pagaron desde la app. Quedan pagados.'),
      p.pagosQueSeMantienen.map((x) => el('p', {}, `${etiquetaDia(x.fecha)}: ${x.tipo}, ${x.nombre}`))));
  }
  if (p.reemplaza.gastosGenerales) {
    cajas.push(el('div', { class: 'carga-aviso' }, el('strong', {}, `Se reemplazan ${plural(p.reemplaza.gastosGenerales, 'gasto general cargado', 'gastos generales cargados')} antes`)));
  }
  if (p.reemplaza.eventos) {
    cajas.push(el('div', { class: 'carga-aviso' }, el('strong', {}, `Se reemplazan ${plural(p.reemplaza.eventos, 'evento cargado', 'eventos cargados')} antes`),
      p.reemplaza.conCosasDeLaApp.length
        ? [el('p', { class: 'sub' }, 'Estos tienen cosas agregadas en la app que se pierden:'),
          p.reemplaza.conCosasDeLaApp.map((x) => el('p', {}, `${etiquetaDia(x.fecha)}: ${x.tipo} (${x.que.join(', ')})`))]
        : el('p', { class: 'sub' }, 'No tienen nada agregado en la app.')));
  }
  return cajas;
}

export async function vistaCargar() {
  const zona = el('div');
  const archivo = el('input', { type: 'file', accept: 'application/json,.json', 'aria-label': 'Archivo de datos', class: 'oculto-archivo' });
  let paquete = null;
  let borrarSueltos = false;

  const mostrarPrevia = async () => {
    let p;
    try { p = await api('/importar/previa', { metodo: 'POST', cuerpo: { paquete, borrarSueltos } }); } catch (e) { zona.replaceChildren(el('p', { class: 'error' }, e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.')); return; }
    const sueltos = p.sueltos2026.length
      ? el('div', { class: 'carga-aviso' },
        el('strong', {}, `${plural(p.sueltos2026.length, 'evento', 'eventos')} de 2026 que no vinieron de una carga`),
        p.sueltos2026.map((x) => el('p', {}, `${etiquetaDia(x.fecha)}: ${x.tipo}${x.que.length ? ` (se pierde: ${x.que.join(', ')})` : ''}`)),
        el('label', { class: 'casilla' },
          el('input', { type: 'checkbox', checked: borrarSueltos, onchange: (e) => { borrarSueltos = e.target.checked; } }),
          'Borrar también estos eventos de 2026 que no vinieron de una carga'))
      : null;
    const cargar = async () => {
      const texto = [p.reemplaza.eventos ? `Se reemplazan ${plural(p.reemplaza.eventos, 'evento', 'eventos')} cargados antes.` : 'Se agregan a la app.',
        borrarSueltos && p.sueltos2026.length ? `Además se borran ${plural(p.sueltos2026.length, 'evento', 'eventos')} de 2026 que no vinieron de una carga.` : null].filter(Boolean).join(' ');
      if (!(await confirmar(`Cargar ${plural(p.eventos, 'evento', 'eventos')}`, texto, 'Cargar'))) return;
      try {
        const r = await api('/importar', { metodo: 'POST', cuerpo: { paquete, borrarSueltos } });
        aviso(`Listo: ${plural(r.eventos, 'evento cargado', 'eventos cargados')}`);
        paquete = null; archivo.value = '';
        zona.replaceChildren(el('p', { class: 'vacio' }, r.personasCreadas.length ? `Personas agregadas de baja: ${r.personasCreadas.join(', ')}.` : 'Ya está en la app.'));
      } catch (e) { fallo(e); }
    };
    zona.replaceChildren(el('div', { class: 'carga-previa' },
      el('div', { class: 'tarjeta' },
        el('strong', { style: 'font-size: 18px' }, ORIGEN[p.origen] ?? p.origen),
        el('p', { class: 'carga-conteo' }, [plural(p.eventos, 'evento', 'eventos'), plural(p.personal, 'asignación', 'asignaciones'),
          p.cobros ? plural(p.cobros, 'cobro', 'cobros') : null, p.gastos ? plural(p.gastos, 'gasto', 'gastos') : null,
          p.gastosGenerales ? plural(p.gastosGenerales, 'gasto general', 'gastos generales') : null].filter(Boolean).join(', '))),
      advertencias(p), sueltos, tablaMeses(p.porMes),
      el('button', { class: 'boton primario', style: 'margin-top: 18px; width: 100%', onclick: cargar }, 'Cargar')));
  };

  archivo.addEventListener('change', async () => {
    const f = archivo.files[0];
    if (!f) return;
    try { paquete = JSON.parse(await f.text()); } catch { zona.replaceChildren(el('p', { class: 'error' }, 'Ese archivo no es un paquete de datos. Elegí el .json que te pasaron.')); return; }
    borrarSueltos = false;
    zona.replaceChildren(el('p', { class: 'vacio' }, 'Revisando el archivo…'));
    await mostrarPrevia();
  });

  return el('section', {},
    el('a', { class: 'volver', href: '#/ajustes' }, icono('atras'), 'Ajustes'),
    el('h1', { style: 'margin: 6px 0 10px; font-size: 34px' }, 'Cargar datos de las planillas'),
    el('p', { class: 'nota', style: 'margin: 0 0 16px; display: block; line-height: 1.4' }, 'Elegí el archivo .json preparado. Antes de cargar te muestra qué entra y qué se reemplaza. Si algo está mal, no se carga nada.'),
    el('label', { class: 'boton borde', style: 'width: 100%' }, 'Elegir archivo', archivo),
    zona);
}
