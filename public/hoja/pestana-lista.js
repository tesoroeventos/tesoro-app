// Pestaña Lista del editor: qué llevar y checklist del armado.
import { el, icono, aviso, api, abrirDialogo, cerrarDialogo, ErrorApi } from '../base.js';
import { CATEGORIAS, uid } from './comun.js';
import { registrarPestana, botonChico, renglones } from './editor.js';
import { lucesPorEstructura } from './lectura.js';

async function dialogoCatalogo(ctx) {
  let equipos;
  try { equipos = await api('/catalogos/equipos'); } catch (e) { aviso(e instanceof ErrorApi ? e.message : 'No hay conexión.'); return; }
  if (!equipos.length) { aviso('El catálogo de equipos está vacío. Cargalo en Ajustes.'); return; }
  const lista = el('div', { class: 'opciones-evento' });
  const buscar = el('input', { type: 'search', class: 'buscar', placeholder: 'Buscar', 'aria-label': 'Buscar en el catálogo', oninput: () => pintar() });
  const pintar = () => {
    const q = buscar.value.trim().toLowerCase();
    lista.replaceChildren(...equipos.filter((q2) => !q || q2.nombre.toLowerCase().includes(q)).map((q2) => {
      const ya = ctx.hoja.equipos.some((x) => x.cid === q2.id || x.n.toLowerCase() === q2.nombre.toLowerCase());
      return el('button', { type: 'button', class: 'opcion-evento', disabled: ya, onclick: () => {
        ctx.hoja.equipos.push({ id: uid(), g: q2.categoria, n: q2.nombre, c: '1', cid: q2.id });
        ctx.cambio(); ctx.repintar(); pintar();
        aviso(`${q2.nombre} agregado`);
      } }, el('span', {}, q2.nombre, el('small', {}, ya ? `${q2.categoria}, ya está en la lista` : q2.categoria)));
    }));
  };
  pintar();
  abrirDialogo(el('h2', {}, 'Agregar del catálogo'), buscar, lista,
    el('div', { class: 'botones' }, el('button', { class: 'boton primario chico', onclick: cerrarDialogo }, 'Listo')));
}

function tabLista(ctx) {
  const { hoja, catalogos } = ctx;
  const grupos = CATEGORIAS.map((c) => {
    const de = hoja.equipos.map((q, i) => [q, i]).filter(([q]) => q.g === c);
    if (!de.length) return null;
    return el('div', { class: 'grupo-lista' }, el('h3', {}, c),
      de.map(([q, i]) => el('div', { class: 'fila-equipo' },
        el('input', { value: q.n, 'aria-label': `Equipo ${q.n || i + 1}`, oninput: (e) => { q.n = e.target.value; ctx.cambio(); } }),
        el('input', { value: q.c, class: 'cantidad', 'aria-label': `Cantidad de ${q.n || i + 1}`, placeholder: 'Cant.', oninput: (e) => { q.c = e.target.value; ctx.cambio(); } }),
        botonChico('✕', `Quitar ${q.n || 'renglón'}`, () => { hoja.equipos.splice(i, 1); ctx.cambio(); ctx.repintar(); }))));
  }).filter(Boolean);
  const categoria = el('select', { 'aria-label': 'Categoría del renglón nuevo' }, CATEGORIAS.map((c) => el('option', { value: c, selected: c === 'Varios' }, c)));
  const nombre = el('input', { 'aria-label': 'Renglón nuevo', placeholder: 'Alargues, cinta, precintos…' });
  const luces = lucesPorEstructura(hoja, catalogos);
  return el('div', {},
    el('h2', { class: 'seccion' }, 'Qué llevar'),
    el('p', { class: 'nota' }, 'La cantidad es texto libre: 2, 14 m, un rollo.'),
    grupos.length ? grupos : el('p', { class: 'vacio' }, 'La lista está vacía.'),
    el('button', { type: 'button', class: 'boton borde chico', onclick: () => dialogoCatalogo(ctx) }, icono('mas'), 'Agregar del catálogo'),
    el('div', { class: 'renglon-libre' }, categoria, nombre,
      el('button', { type: 'button', class: 'boton borde chico', onclick: () => {
        if (!nombre.value.trim()) { nombre.focus(); return; }
        hoja.equipos.push({ id: uid(), g: categoria.value, n: nombre.value.trim(), c: '1', cid: null });
        ctx.cambio(); ctx.repintar();
      } }, 'Agregar renglón')),
    luces.length ? el('div', { class: 'grupo-lista' }, el('h3', {}, 'Iluminación (sale de la planta)'),
      luces.map((g) => el('div', {}, el('strong', { class: 'sub-luces' }, g.estructura),
        g.tipos.map((t) => el('div', { class: 'fila-lectura' }, el('span', {}, t.nombre), el('b', {}, String(t.cantidad))))))) : null,
    el('h2', { class: 'seccion' }, 'Checklist del armado'),
    el('p', { class: 'nota' }, 'Uno por renglón. Sale en el PDF con casilleros para marcar en papel.'),
    renglones(ctx, hoja, 'checklist', { 'aria-label': 'Checklist del armado', style: 'min-height: 170px' }));
}

registrarPestana('lista', 'Lista', tabLista);
