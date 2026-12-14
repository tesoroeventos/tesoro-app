// Pestañas Plano y Luces del editor de la hoja de ruta.
import { el, icono, aviso, abrirDialogo, cerrarDialogo, confirmar } from '../base.js';
import { TIPOS_PLANO, uid, todasLasLuces } from './comun.js';
import { svgPlano, svgPlantaTodo, CAT_PLANO, ESCALA, MARGEN, colorSeguro, textoSobre } from './dibujo.js';
import { registrarPestana, botonChico } from './editor.js';

const r1 = (n) => Math.round(n * 10) / 10;
const pad3 = (n) => String(n).padStart(3, '0');
let seleccionado = null;
let verPlanta = false;

function campoNumero(etiqueta, valor, attrs, alCambiar) {
  const i = el('input', { type: 'number', inputmode: 'decimal', value: valor ?? '', ...attrs,
    oninput: (e) => { const v = e.target.value === '' ? null : Number(e.target.value); if (v === null || Number.isFinite(v)) alCambiar(v); } });
  return el('label', { class: 'campo' }, etiqueta, i);
}

/* ---------- foto de fondo: se achica en el celular ---------- */
function achicarFoto(archivo) {
  return new Promise((resolver, rechazar) => {
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolver(c.toDataURL('image/jpeg', 0.6));
    };
    img.onerror = () => { URL.revokeObjectURL(url); rechazar(new Error('No se pudo leer la foto. Probá con una JPG o PNG.')); };
    img.src = url;
  });
}

/* ---------- Plano ---------- */
function tabPlano(ctx) {
  const P = ctx.hoja.plano;
  const caja = el('div', { class: 'papel-plano', id: 'cajaPlano' });
  const panel = el('div');
  const dibujar = () => { caja.innerHTML = svgPlano(ctx.hoja, { editor: true, sel: seleccionado }); };
  const pintarPanel = () => {
    const i = P.items.findIndex((x) => x.id === seleccionado);
    if (i < 0) { panel.replaceChildren(); return; }
    const it = P.items[i];
    const T = TIPOS_PLANO[it.t] || TIPOS_PLANO.zona;
    const cambio = () => { ctx.cambio(); dibujar(); };
    const nombre = T.n;
    panel.replaceChildren(el('div', { class: 'tarjeta panel-elemento' },
      el('h3', {}, nombre),
      el('label', { class: 'campo' }, 'Nombre en el plano', el('input', { value: it.label, placeholder: T.n, 'aria-label': 'Nombre en el plano', oninput: (e) => { it.label = e.target.value; cambio(); } })),
      el('div', { class: 'fila-campos' },
        campoNumero('Ancho (m)', it.w, { step: '0.1', min: '0.1', 'aria-label': 'Ancho del elemento' }, (v) => { if (v > 0) { it.w = v; cambio(); } }),
        campoNumero('Largo (m)', it.h, { step: '0.1', min: '0.1', 'aria-label': 'Largo del elemento' }, (v) => { if (v > 0) { it.h = v; cambio(); } })),
      el('div', { class: 'fila-campos' },
        campoNumero('Desde la izquierda (m)', it.x, { step: '0.1', 'aria-label': 'Desde la izquierda' }, (v) => { it.x = v ?? 0; cambio(); }),
        campoNumero('Desde el frente (m)', it.y, { step: '0.1', 'aria-label': 'Desde el frente' }, (v) => { it.y = v ?? 0; cambio(); })),
      el('label', { class: 'campo' }, 'Fase del tablero', el('select', { 'aria-label': 'Fase del tablero', onchange: (e) => { it.fase = e.target.value; cambio(); } },
        ['', 'L1', 'L2', 'L3'].map((f) => el('option', { value: f, selected: it.fase === f }, f || 'Sin indicar')))),
      el('div', { class: 'botones-hoja' },
        el('button', { type: 'button', class: 'boton borde chico', onclick: () => { [it.w, it.h] = [it.h, it.w]; cambio(); pintarPanel(); } }, 'Girar 90°'),
        el('button', { type: 'button', class: 'boton borde chico', onclick: () => {
          const c = { ...it, id: uid(), x: r1(it.x + 0.6), y: r1(it.y + 0.6) }; P.items.push(c); seleccionado = c.id; cambio(); pintarPanel();
        } }, 'Duplicar'),
        el('button', { type: 'button', class: 'boton peligro chico', onclick: () => { P.items.splice(i, 1); seleccionado = null; cambio(); pintarPanel(); } }, 'Borrar'))));
  };

  // Tocar para elegir y arrastrar para ubicar.
  let arrastre = null;
  const aSvg = (svg, e) => { const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY; return p.matrixTransform(svg.getScreenCTM().inverse()); };
  caja.addEventListener('pointerdown', (e) => {
    const g0 = e.target.closest('g[data-id]');
    if (!g0) { if (seleccionado) { seleccionado = null; dibujar(); pintarPanel(); } return; }
    const id = g0.dataset.id;
    const it = P.items.find((x) => x.id === id);
    if (!it) return;
    if (seleccionado !== id) { seleccionado = id; dibujar(); pintarPanel(); }
    const svg = caja.querySelector('svg');
    const pt = aSvg(svg, e);
    arrastre = { it, g: caja.querySelector(`g[data-id="${CSS.escape(id)}"]`), svg, sx: pt.x, sy: pt.y, ox: it.x, oy: it.y, movio: false };
    try { caja.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
    e.preventDefault();
  });
  caja.addEventListener('pointermove', (e) => {
    if (!arrastre) return;
    const pt = aSvg(arrastre.svg, e);
    let nx = r1(arrastre.ox + (pt.x - arrastre.sx) / ESCALA);
    let ny = r1(arrastre.oy + (pt.y - arrastre.sy) / ESCALA);
    nx = Math.min(Math.max(nx, -MARGEN + 0.1), P.ancho + MARGEN - arrastre.it.w - 0.1);
    ny = Math.min(Math.max(ny, -MARGEN + 0.1), P.largo + MARGEN - arrastre.it.h - 0.1);
    if (nx !== arrastre.it.x || ny !== arrastre.it.y) arrastre.movio = true;
    arrastre.it.x = nx; arrastre.it.y = ny;
    arrastre.g.setAttribute('transform', `translate(${(MARGEN + nx) * ESCALA} ${(MARGEN + ny) * ESCALA})`);
  });
  const soltar = () => {
    if (!arrastre) return;
    const movio = arrastre.movio;
    arrastre = null;
    if (movio) { ctx.cambio(); dibujar(); pintarPanel(); }
  };
  caja.addEventListener('pointerup', soltar);
  caja.addEventListener('pointercancel', soltar);

  const entradaFoto = el('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => {
    const archivo = e.target.files[0];
    e.target.value = '';
    if (!archivo) return;
    try { P.fondo = await achicarFoto(archivo); ctx.cambio(); ctx.repintar(); } catch (err) { aviso(err.message); }
  } });
  const agregar = (t) => {
    const T = TIPOS_PLANO[t];
    const it = { id: uid(), t, w: T.w, h: T.h, x: r1((P.ancho - T.w) / 2), y: r1((P.largo - T.h) / 2), label: '', fase: '' };
    P.items.push(it); seleccionado = it.id; ctx.cambio(); dibujar(); pintarPanel();
  };
  dibujar(); pintarPanel();
  return el('div', {},
    el('div', { class: 'fila-campos' },
      campoNumero('Ancho del lugar (m)', P.ancho, { step: '0.5', min: '2', 'aria-label': 'Ancho del lugar' }, (v) => { if (v >= 2) { P.ancho = v; ctx.cambio(); dibujar(); } }),
      campoNumero('Largo del lugar (m)', P.largo, { step: '0.5', min: '2', 'aria-label': 'Largo del lugar' }, (v) => { if (v >= 2) { P.largo = v; ctx.cambio(); dibujar(); } })),
    el('div', { class: 'botones-hoja' },
      el('button', { type: 'button', class: 'boton borde chico', onclick: () => entradaFoto.click() }, P.fondo ? 'Cambiar foto de fondo' : 'Poner foto o croquis de fondo'),
      P.fondo ? el('button', { type: 'button', class: 'boton peligro chico', onclick: () => { P.fondo = null; ctx.cambio(); ctx.repintar(); } }, 'Quitar foto') : null,
      entradaFoto),
    el('div', { class: 'paleta' }, Object.entries(TIPOS_PLANO).map(([k, T]) => el('button', { type: 'button', onclick: () => agregar(k) },
      el('span', { class: 'punto', style: T.cat === 'estructura' ? 'background:#F1EFE8' : T.cat === 'zona' ? 'border:1px dashed #9A9890' : `background:${CAT_PLANO[T.cat].c}` }), T.n))),
    caja,
    el('p', { class: 'nota' }, 'Tocá un elemento para editarlo y arrastralo para ubicarlo. Arriba del plano está el escenario.'),
    panel);
}

/* ---------- Luces ---------- */
function dialogoLuz(ctx, ei, fi) {
  const e = ctx.hoja.estructuras[ei];
  const f = e?.fx[fi];
  if (!f) { cerrarDialogo(); return; }
  const todas = todasLasLuces(ctx.hoja);
  const yo = todas.find((x) => x.f.id === f.id);
  const listo = () => { cerrarDialogo(); ctx.repintar(); };
  const universo = el('input', { type: 'number', min: '1', max: '8', inputmode: 'numeric', value: f.u || 1, 'aria-label': 'Universo',
    oninput: (ev) => { const v = Math.round(Number(ev.target.value)); if (v >= 1 && v <= 8) { f.u = v; ctx.cambio(); } } });
  const address = el('input', { type: 'number', min: '1', max: '512', inputmode: 'numeric', value: f.a ?? '', 'aria-label': 'Address', placeholder: 'Sin address',
    oninput: (ev) => { const t = ev.target.value; const v = Math.round(Number(t)); if (t === '') { f.a = null; ctx.cambio(); } else if (v >= 1 && v <= 512) { f.a = v; ctx.cambio(); } } });
  const tipo = el('select', { 'aria-label': 'Tipo de luz', onchange: (ev) => { f.lib = Number(ev.target.value); ctx.cambio(); } },
    ctx.catalogos.luces.map((l) => el('option', { value: String(l.id), selected: l.id === f.lib }, l.nombre)));
  const mover = (d) => {
    const j = fi + d;
    if (j < 0 || j >= e.fx.length) return;
    [e.fx[fi], e.fx[j]] = [e.fx[j], e.fx[fi]]; ctx.cambio(); ctx.repintar(); dialogoLuz(ctx, ei, j);
  };
  const siguiente = todas[yo.n];
  abrirDialogo(
    el('h2', {}, `Luz ${yo.n} en ${e.nombre || 'la estructura'}`),
    el('div', { class: 'formulario' },
      el('label', { class: 'campo' }, 'Tipo', tipo),
      el('div', { class: 'fila-campos' }, el('label', { class: 'campo' }, 'Universo', universo), el('label', { class: 'campo' }, 'Address', address)),
      el('div', { class: 'botones-hoja' },
        el('button', { type: 'button', class: 'boton borde chico', onclick: () => mover(-1) }, 'Mover a la izquierda'),
        el('button', { type: 'button', class: 'boton borde chico', onclick: () => mover(1) }, 'Mover a la derecha'))),
    el('div', { class: 'botones' },
      el('button', { class: 'boton peligro chico', onclick: () => { e.fx.splice(fi, 1); ctx.cambio(); listo(); } }, 'Borrar luz'),
      siguiente
        ? el('button', { class: 'boton primario chico', onclick: () => { ctx.repintar(); dialogoLuz(ctx, siguiente.ei, siguiente.fi); } }, 'Siguiente luz')
        : el('button', { class: 'boton primario chico', onclick: listo }, 'Listo')));
  setTimeout(() => address.focus(), 50);
}

function tabLuces(ctx) {
  const { hoja, catalogos } = ctx;
  const L = new Map(catalogos.luces.map((l) => [l.id, l]));
  let n = 0;
  const tarjetas = hoja.estructuras.map((e, ei) => {
    const nro = ei + 1;
    const chips = e.fx.map((f, fi) => {
      n += 1;
      const l = L.get(f.lib) || { sigla: '?', color: '#888780' };
      const color = colorSeguro(l.color);
      return el('button', { type: 'button', class: `luz${f.a ? '' : ' sin-address'}`, style: `background:${color};color:${textoSobre(color)}`, 'aria-label': `Luz ${n}`, onclick: () => dialogoLuz(ctx, ei, fi) },
        el('span', { class: 'n' }, String(n)), el('span', { class: 's' }, l.sigla), el('span', { class: 'a' }, f.a ? `${f.u || 1}.${pad3(f.a)}` : '—'));
    });
    const tipoNuevo = el('select', { 'aria-label': `Tipo de luz para la estructura ${nro}` }, catalogos.luces.map((l) => el('option', { value: String(l.id) }, l.nombre)));
    const cantidad = el('input', { type: 'number', min: '1', max: '200', value: '1', inputmode: 'numeric', 'aria-label': `Cantidad para la estructura ${nro}` });
    return el('div', { class: 'tarjeta estructura' },
      el('div', { class: 'fila-campos' },
        el('label', { class: 'campo' }, 'Nombre', el('input', { value: e.nombre, 'aria-label': `Nombre de la estructura ${nro}`, oninput: (ev) => { e.nombre = ev.target.value; ctx.cambio(); } })),
        el('label', { class: 'campo' }, 'Tipo', el('select', { 'aria-label': `Tipo de la estructura ${nro}`, onchange: (ev) => { e.tipo = ev.target.value; ctx.cambio(); ctx.repintar(); } },
          el('option', { value: 'truss', selected: e.tipo === 'truss' }, 'Truss'), el('option', { value: 'grupo', selected: e.tipo === 'grupo' }, 'Grupo (piso, grúa…)')))),
      e.tipo === 'truss' ? el('div', { class: 'fila-campos' },
        campoNumero('Largo (m)', e.largo || '', { step: '0.5', min: '0', 'aria-label': `Largo de la estructura ${nro}` }, (v) => { e.largo = v ?? 0; ctx.cambio(); }),
        campoNumero('Aparejos', e.aparejos || '', { min: '0', max: '20', 'aria-label': `Aparejos de la estructura ${nro}` }, (v) => { e.aparejos = Math.round(v ?? 0); ctx.cambio(); })) : null,
      el('div', { class: 'luces' }, chips.length ? chips : el('span', { class: 'nota' }, 'Sin luces todavía.')),
      catalogos.luces.length ? el('div', { class: 'agregar-luces' }, tipoNuevo, cantidad,
        el('button', { type: 'button', class: 'boton primario chico', onclick: () => {
          const k = Math.min(200, Math.max(1, Math.round(Number(cantidad.value)) || 1));
          for (let i = 0; i < k; i++) e.fx.push({ id: uid(), lib: Number(tipoNuevo.value), u: 1, a: null });
          ctx.cambio(); ctx.repintar();
        } }, 'Agregar luces')) : null,
      el('div', { class: 'mini-botones', style: 'margin-top: 8px' },
        botonChico('↑', `Subir la estructura ${nro}`, () => { if (ei > 0) { [hoja.estructuras[ei - 1], hoja.estructuras[ei]] = [hoja.estructuras[ei], hoja.estructuras[ei - 1]]; ctx.cambio(); ctx.repintar(); } }),
        botonChico('↓', `Bajar la estructura ${nro}`, () => { if (ei < hoja.estructuras.length - 1) { [hoja.estructuras[ei + 1], hoja.estructuras[ei]] = [hoja.estructuras[ei], hoja.estructuras[ei + 1]]; ctx.cambio(); ctx.repintar(); } }),
        el('button', { type: 'button', class: 'mini', onclick: () => {
          const c = structuredClone(e); c.id = uid(); c.nombre = `${e.nombre} (copia)`; c.fx.forEach((f) => { f.id = uid(); f.a = null; });
          hoja.estructuras.splice(ei + 1, 0, c); ctx.cambio(); ctx.repintar();
        } }, 'Duplicar'),
        el('button', { type: 'button', class: 'mini peligro-texto', onclick: async () => {
          if (e.fx.length && !(await confirmar('Borrar estructura', `Se borra "${e.nombre}" con sus ${e.fx.length} luces.`, 'Borrar', true))) return;
          hoja.estructuras.splice(ei, 1); ctx.cambio(); ctx.repintar();
        } }, 'Borrar')));
  });
  const nueva = (tipo) => { hoja.estructuras.push({ id: uid(), nombre: tipo === 'truss' ? 'Truss' : 'Grupo', tipo, largo: tipo === 'truss' ? 6 : 0, aparejos: tipo === 'truss' ? 2 : 0, fx: [] }); ctx.cambio(); ctx.repintar(); };
  return el('div', {},
    catalogos.luces.length ? el('p', { class: 'nota' }, 'Elegí el tipo de luz y la cantidad. El número de cada luz es su Fixture ID; tocala para cargar el address.')
      : el('p', { class: 'advertencia' }, 'Todavía no hay tipos de luces. ', el('a', { href: '#/ajustes/catalogos' }, 'Cargalos en los catálogos.')),
    tarjetas,
    el('div', { class: 'botones-hoja' },
      el('button', { type: 'button', class: 'boton borde chico', onclick: () => nueva('truss') }, icono('mas'), 'Agregar truss'),
      el('button', { type: 'button', class: 'boton borde chico', onclick: () => nueva('grupo') }, icono('mas'), 'Agregar grupo')),
    hoja.estructuras.length ? el('button', { type: 'button', class: 'boton suave chico', style: 'margin-top: 12px', onclick: () => { verPlanta = !verPlanta; ctx.repintar(); } }, verPlanta ? 'Ocultar la planta' : 'Ver cómo sale la planta') : null,
    verPlanta && hoja.estructuras.length ? el('div', { class: 'papel-plano', html: svgPlantaTodo(hoja, catalogos) }) : null);
}

registrarPestana('plano', 'Plano', tabPlano);
registrarPestana('luces', 'Luces', tabLuces);
