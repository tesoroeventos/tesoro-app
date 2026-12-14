// Catálogos de la hoja de ruta (solo socios): tipos de luces, equipos y vehículos.
import { el, icono, aviso, ErrorApi, api, confirmar } from './base.js';
import { CATEGORIAS } from './hoja/comun.js';

const fallo = (e) => aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.');
const COLORES = ['#7F77DD', '#1D9E75', '#EF9F27', '#D85A30', '#3B8BD4', '#C3D118', '#E05A9B', '#8C8A84'];

// Campo que se guarda solo al salir, si cambió.
function campo(valor, etiqueta, guardar, extra = {}) {
  let anterior = valor ?? '';
  const i = el('input', { value: anterior, 'aria-label': etiqueta, ...extra });
  i.addEventListener('change', async () => {
    try { await guardar(i.value); anterior = i.value; } catch (e) { i.value = anterior; fallo(e); }
  });
  return i;
}

function botonBorrar(nombre, ruta, recargar) {
  return el('button', { class: 'quitar', 'aria-label': `Borrar ${nombre}`, onclick: async () => {
    if (!(await confirmar(`Borrar ${nombre}`, 'Sale del catálogo. Las hojas de ruta que ya lo usan lo siguen mostrando.', 'Borrar', true))) return;
    try { await api(ruta, { metodo: 'DELETE' }); aviso(`${nombre} borrado`); recargar(); } catch (e) { fallo(e); }
  } }, icono('cruz'));
}

function seccionLuces(luces, recargar) {
  const guardar = (l, cambio) => api(`/catalogos/luces/${l.id}`, { metodo: 'PUT', cuerpo: { ...l, ...cambio } }).then(() => Object.assign(l, cambio));
  const filas = luces.map((l) => el('div', { class: 'cat-fila cat-luz' },
    campo(l.color, `Color de ${l.nombre}`, (v) => guardar(l, { color: v }), { type: 'color' }),
    campo(l.nombre, `Nombre de ${l.nombre}`, (v) => guardar(l, { nombre: v })),
    campo(l.sigla, `Sigla de ${l.nombre}`, (v) => guardar(l, { sigla: v }), { maxlength: 2, class: 'sigla' }),
    botonBorrar(l.nombre, `/catalogos/luces/${l.id}`, recargar)));
  const color = el('input', { type: 'color', 'aria-label': 'Color nuevo', value: COLORES[luces.length % COLORES.length] });
  const nombre = el('input', { 'aria-label': 'Nombre del tipo nuevo', placeholder: 'Beam, PAR, Strobo…' });
  const sigla = el('input', { 'aria-label': 'Sigla nueva', placeholder: 'B', maxlength: 2, class: 'sigla' });
  const agregar = async () => {
    if (!nombre.value.trim()) { nombre.focus(); return; }
    try { await api('/catalogos/luces', { metodo: 'POST', cuerpo: { nombre: nombre.value, sigla: sigla.value, color: color.value } }); recargar(); } catch (e) { fallo(e); }
  };
  return el('div', {},
    el('h2', { class: 'seccion' }, 'Tipos de luces'),
    el('p', { class: 'nota' }, 'La sigla y el color son los que salen en la planta de luces.'),
    filas.length ? filas : el('p', { class: 'vacio' }, 'Todavía no hay tipos de luces.'),
    el('div', { class: 'cat-fila cat-luz cat-nueva' }, color, nombre, sigla, el('span')),
    el('button', { class: 'boton borde chico', onclick: agregar }, 'Agregar tipo'));
}

function seccionEquipos(equipos, recargar) {
  const guardar = (q, cambio) => api(`/catalogos/equipos/${q.id}`, { metodo: 'PUT', cuerpo: { ...q, ...cambio } }).then(() => Object.assign(q, cambio));
  const grupos = CATEGORIAS.map((c) => {
    const de = equipos.filter((q) => q.categoria === c);
    if (!de.length) return null;
    return el('div', { class: 'cat-grupo' }, el('h3', {}, c),
      de.map((q) => el('div', { class: 'cat-fila cat-equipo' },
        campo(q.nombre, `Nombre de ${q.nombre}`, (v) => guardar(q, { nombre: v })),
        botonBorrar(q.nombre, `/catalogos/equipos/${q.id}`, recargar))));
  }).filter(Boolean);
  const categoria = el('select', { 'aria-label': 'Categoría nueva' }, CATEGORIAS.map((c) => el('option', { value: c }, c)));
  const nombre = el('input', { 'aria-label': 'Equipo nuevo', placeholder: 'Splitter, pie de bafle…' });
  const agregar = async () => {
    if (!nombre.value.trim()) { nombre.focus(); return; }
    try { await api('/catalogos/equipos', { metodo: 'POST', cuerpo: { categoria: categoria.value, nombre: nombre.value } }); recargar(); } catch (e) { fallo(e); }
  };
  return el('div', {},
    el('h2', { class: 'seccion' }, 'Equipos'),
    el('p', { class: 'nota' }, 'Lo que se elige en la lista de qué llevar de cada hoja.'),
    grupos.length ? grupos : el('p', { class: 'vacio' }, 'Todavía no hay equipos.'),
    el('div', { class: 'cat-fila cat-nuevo-equipo' }, categoria, nombre),
    el('button', { class: 'boton borde chico', onclick: agregar }, 'Agregar equipo'));
}

function seccionVehiculos(vehiculos, recargar) {
  const guardar = (v, cambio) => api(`/catalogos/vehiculos/${v.id}`, { metodo: 'PUT', cuerpo: { ...v, ...cambio } }).then(() => Object.assign(v, cambio));
  const filas = vehiculos.map((v) => el('div', { class: 'tarjeta cat-vehiculo' },
    el('div', { class: 'cat-fila cat-equipo' },
      campo(v.nombre, `Nombre de ${v.nombre}`, (x) => guardar(v, { nombre: x })),
      botonBorrar(v.nombre, `/catalogos/vehiculos/${v.id}`, recargar)),
    el('div', { class: 'fila-campos' },
      campo(v.patente, `Patente de ${v.nombre}`, async (x) => { await guardar(v, { patente: x }); }, { placeholder: 'Patente', style: 'text-transform: uppercase' }),
      campo(v.notas, `Notas de ${v.nombre}`, (x) => guardar(v, { notas: x }), { placeholder: 'Notas' }))));
  const nombre = el('input', { 'aria-label': 'Vehículo nuevo', placeholder: 'Nombre, por ejemplo Trafic' });
  const patente = el('input', { 'aria-label': 'Patente nueva', placeholder: 'AB 123 CD', style: 'text-transform: uppercase' });
  const agregar = async () => {
    if (!nombre.value.trim()) { nombre.focus(); return; }
    try { await api('/catalogos/vehiculos', { metodo: 'POST', cuerpo: { nombre: nombre.value, patente: patente.value, notas: '' } }); recargar(); } catch (e) { fallo(e); }
  };
  return el('div', {},
    el('h2', { class: 'seccion' }, 'Vehículos'),
    filas.length ? filas : el('p', { class: 'vacio' }, 'Todavía no hay vehículos.'),
    el('div', { class: 'fila-campos' }, nombre, patente),
    el('button', { class: 'boton borde chico', style: 'margin-top: 8px', onclick: agregar }, 'Agregar vehículo'));
}

export async function vistaCatalogos() {
  const caja = el('div');
  const pintar = async () => {
    const [luces, equipos, vehiculos] = await Promise.all([api('/catalogos/luces'), api('/catalogos/equipos'), api('/catalogos/vehiculos')]);
    const recargar = () => pintar().catch(fallo);
    caja.replaceChildren(seccionLuces(luces, recargar), seccionEquipos(equipos, recargar), seccionVehiculos(vehiculos, recargar));
  };
  await pintar();
  return el('section', { class: 'catalogos' },
    el('a', { class: 'volver', href: '#/ajustes' }, icono('atras'), 'Ajustes'),
    el('h1', { style: 'margin: 6px 0 4px; font-size: 34px' }, 'Catálogos de la hoja de ruta'),
    el('p', { class: 'subtitulo' }, 'Se cargan una vez y sirven para todas las hojas.'),
    caja);
}
