// Dibujo del plano y de la planta de luces en SVG (texto), pasado de la app vieja de hoja de ruta.
// Sin DOM: lo usan el editor, la vista del equipo, el PDF y los tests.
import { TIPOS_PLANO } from './comun.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const colorSeguro = (c) => (/^#[0-9a-fA-F]{6}$/.test(c ?? '') ? c : '#888780');
const r1 = (n) => Math.round(n * 10) / 10;
const pad3 = (n) => String(n).padStart(3, '0');
const num = (n) => (Number.isFinite(Number(n)) ? Number(n) : 0);

export const CAT_PLANO = {
  sonido: { c: '#D85A30', n: 'Sonido' }, pantalla: { c: '#534AB7', n: 'Pantalla' }, control: { c: '#0F6E56', n: 'Control' },
  energia: { c: '#BA7517', n: 'Energía' }, truss: { c: '#888780', n: 'Truss' }, estructura: { c: '#B4B2A9', n: 'Tarima' }, zona: { c: '#9A9890', n: '' },
};

/* ---------- plano ---------- */
export const ESCALA = 40; // px por metro
export const MARGEN = 3.5; // metros alrededor del lugar
const X = (m) => (MARGEN + m) * ESCALA;

export function textoSobre(hex) {
  const h = colorSeguro(hex).replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return (0.299 * r + 0.587 * g + 0.114 * b) > 170 ? '#1A1A1A' : '#FFFFFF';
}

function itemSvg(it, o) {
  const T = TIPOS_PLANO[it.t] || TIPOS_PLANO.zona;
  const cat = T.cat;
  const col = CAT_PLANO[cat].c;
  const w = num(it.w) * ESCALA;
  const h = num(it.h) * ESCALA;
  let g = `<g data-id="${esc(it.id)}" transform="translate(${X(num(it.x))} ${X(num(it.y))})">`;
  if (o.editor) g += `<rect x="-10" y="-10" width="${w + 20}" height="${h + 20}" fill="transparent"/>`;
  let fill = col; let stroke = 'none'; let tcol = '#fff'; let dash = '';
  if (cat === 'estructura') { fill = '#F1EFE8'; stroke = '#888780'; tcol = '#1A1A1A'; }
  if (cat === 'zona') { fill = 'none'; tcol = '#9A9890'; if (o.editor) { stroke = '#CFCDC6'; dash = 'stroke-dasharray="5 4"'; } }
  g += `<rect width="${w}" height="${h}" rx="3" fill="${fill}" stroke="${stroke}" stroke-width="1.5" ${dash}/>`;
  const label = it.label || T.n;
  const fs = cat === 'zona' ? 22 : 16;
  const tw = label.length * fs * 0.56;
  if (tw <= w - 8 && fs + 6 <= h) {
    g += `<text x="${w / 2}" y="${h / 2}" dy=".35em" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${tcol}">${esc(label)}</text>`;
  } else if (w > h * 3 && tw <= w + 40) {
    g += `<text x="${w / 2}" y="-7" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${cat === 'estructura' ? '#5F5E5A' : col}">${esc(label)}</text>`;
  } else if (h > w * 2.5) {
    g += `<text x="${w + 8}" y="${h / 2}" dy=".35em" font-size="${fs}" font-weight="700" fill="${cat === 'truss' ? '#5F5E5A' : col}">${esc(label)}</text>`;
  } else {
    const c2 = cat === 'estructura' || cat === 'zona' ? '#5F5E5A' : col;
    g += `<text x="${w / 2}" y="${h + fs + 3}" text-anchor="middle" font-size="${fs}" font-weight="700" fill="${c2}">${esc(label)}</text>`;
  }
  if (it.fase) g += `<circle cx="${w}" cy="0" r="11" fill="#1A1A1A"/><text x="${w}" y="0" dy=".35em" text-anchor="middle" font-size="10" font-weight="700" fill="#fff">${esc(it.fase)}</text>`;
  if (o.sel === it.id) g += `<rect x="-5" y="-5" width="${w + 10}" height="${h + 10}" rx="5" fill="none" stroke="#8A9400" stroke-width="3" stroke-dasharray="7 4"/>`;
  return `${g}</g>`;
}

// o: { editor, sel, raster } — raster: con medidas fijas y sin foto de fondo (para pasar a imagen en el PDF).
export function svgPlano(hoja, o = {}) {
  const P = hoja.plano;
  const ancho = num(P.ancho) || 15;
  const largo = num(P.largo) || 20;
  const W = (ancho + MARGEN * 2) * ESCALA;
  const Hv = (largo + MARGEN * 2) * ESCALA;
  const H = Hv + 50;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${o.raster ? ` width="${W}" height="${H}"` : ''} font-family="Arial, Helvetica, sans-serif">`;
  s += `<rect width="${W}" height="${H}" fill="#fff"/>`;
  if (P.fondo && !o.raster && /^data:image\/jpeg;base64,/.test(P.fondo)) {
    s += `<image href="${esc(P.fondo)}" x="${X(0)}" y="${X(0)}" width="${ancho * ESCALA}" height="${largo * ESCALA}" preserveAspectRatio="none" opacity=".55"/>`;
  }
  if (o.editor) {
    for (let i = 1; i < ancho; i++) s += `<line x1="${X(i)}" y1="${X(0)}" x2="${X(i)}" y2="${X(largo)}" stroke="#EDEBE5"/>`;
    for (let i = 1; i < largo; i++) s += `<line x1="${X(0)}" y1="${X(i)}" x2="${X(ancho)}" y2="${X(i)}" stroke="#EDEBE5"/>`;
  }
  s += `<rect x="${X(0)}" y="${X(0)}" width="${ancho * ESCALA}" height="${largo * ESCALA}" fill="none" stroke="#1A1A1A" stroke-width="2" stroke-dasharray="10 7"/>`;
  s += `<text x="${W / 2}" y="${X(0) - 44}" text-anchor="middle" font-size="15" font-style="italic" fill="#5F5E5A">Izquierda y derecha: parado en el público, mirando al escenario</text>`;
  s += `<text x="${W / 2}" y="${X(0) - 14}" text-anchor="middle" font-size="19" font-weight="700" fill="#5F5E5A">FRENTE (ESCENARIO)</text>`;
  s += `<text x="${W / 2}" y="${X(largo) + 28}" text-anchor="middle" font-size="19" font-weight="700" fill="#5F5E5A">FONDO</text>`;
  const cy = X(largo) + 52;
  const cx = X(ancho) + 26;
  s += `<g stroke="#5F5E5A" stroke-width="1.5"><line x1="${X(0)}" y1="${cy}" x2="${X(ancho)}" y2="${cy}"/><line x1="${X(0)}" y1="${cy - 6}" x2="${X(0)}" y2="${cy + 6}"/><line x1="${X(ancho)}" y1="${cy - 6}" x2="${X(ancho)}" y2="${cy + 6}"/>`;
  s += `<line x1="${cx}" y1="${X(0)}" x2="${cx}" y2="${X(largo)}"/><line x1="${cx - 6}" y1="${X(0)}" x2="${cx + 6}" y2="${X(0)}"/><line x1="${cx - 6}" y1="${X(largo)}" x2="${cx + 6}" y2="${X(largo)}"/></g>`;
  s += `<text x="${W / 2}" y="${cy + 20}" text-anchor="middle" font-size="18" font-weight="700" fill="#5F5E5A">${r1(ancho)} m</text>`;
  s += `<text transform="translate(${cx + 22} ${(X(0) + X(largo)) / 2}) rotate(90)" text-anchor="middle" font-size="18" font-weight="700" fill="#5F5E5A">${r1(largo)} m</text>`;
  P.items.forEach((it) => { s += itemSvg(it, o); });
  const cats = [...new Set(P.items.map((i) => (TIPOS_PLANO[i.t] || TIPOS_PLANO.zona).cat))].filter((c) => c !== 'zona');
  let lx = 30;
  cats.forEach((c) => {
    s += `<rect x="${lx}" y="${Hv + 14}" width="16" height="14" rx="2" fill="${c === 'estructura' ? '#F1EFE8' : CAT_PLANO[c].c}" stroke="${c === 'estructura' ? '#888780' : 'none'}"/>`;
    s += `<text x="${lx + 22}" y="${Hv + 26}" font-size="17" fill="#1A1A1A">${CAT_PLANO[c].n}</text>`;
    lx += 40 + CAT_PLANO[c].n.length * 10;
  });
  if (P.items.some((i) => i.fase)) s += `<text x="${lx}" y="${Hv + 26}" font-size="17" fill="#1A1A1A">L1, L2, L3 = fase del tablero</text>`;
  return `${s}</svg>`;
}

/* ---------- planta de luces ---------- */
const POR_FILA = 16;
const ANCHO_CELDA = 56;
const PADX = 30;
const ALTO_FILA = 122;
const SIN_TIPO = { nombre: 'Sin tipo', sigla: '?', color: '#B4B2A9' };

function estructuraSvg(e, inicio, L) {
  const n = e.fx.length;
  const filas = Math.max(1, Math.ceil(n / POR_FILA));
  const W = PADX * 2 + POR_FILA * ANCHO_CELDA;
  let s = `<text x="${PADX}" y="28" font-size="20" font-weight="700" fill="#1A1A1A">${esc(e.nombre)}</text>`;
  const meta = [e.tipo === 'truss' && e.largo ? `${r1(e.largo)} m` : '', `${n} equipos`, n ? `Nº ${inicio} a ${inicio + n - 1}` : ''].filter(Boolean).join('   |   ');
  s += `<text x="${W - PADX}" y="28" text-anchor="end" font-size="14" fill="#5F5E5A">${esc(meta)}</text>`;
  const Lg = num(e.largo);
  const ap = e.tipo === 'truss' ? num(e.aparejos) : 0;
  const apPos = ap === 1 ? [Lg / 2] : [...Array(ap)].map((_, k) => (k * Lg) / (ap - 1));
  for (let r = 0; r < filas; r++) {
    const y0 = 44 + r * ALTO_FILA;
    const c = Math.min(POR_FILA, n - r * POR_FILA);
    if (c <= 0) break;
    if (e.tipo === 'truss') {
      s += `<rect x="${PADX}" y="${y0 + 14}" width="${c * ANCHO_CELDA}" height="10" fill="#888780"/>`;
      if (Lg) {
        const m0 = r1(((r * POR_FILA) / n) * Lg);
        const m1 = r1(((r * POR_FILA + c) / n) * Lg);
        s += `<text x="${PADX}" y="${y0 + 8}" font-size="11" fill="#5F5E5A">${m0} m</text>`;
        s += `<text x="${PADX + c * ANCHO_CELDA}" y="${y0 + 8}" text-anchor="end" font-size="11" fill="#5F5E5A">${m1} m</text>`;
        apPos.forEach((m, k) => {
          const idx = (m / Lg) * n;
          const enFila = idx >= r * POR_FILA && (idx < r * POR_FILA + c || (r === filas - 1 && idx <= r * POR_FILA + c));
          if (!enFila) return;
          const ax = PADX + (idx - r * POR_FILA) * ANCHO_CELDA;
          s += `<circle cx="${ax}" cy="${y0 + 19}" r="6" fill="#1A1A1A"/><text x="${ax}" y="${y0 + 114}" text-anchor="middle" font-size="12" font-weight="700" fill="#1A1A1A">A${k + 1}</text>`;
        });
      }
    }
    for (let i = 0; i < c; i++) {
      const f = e.fx[r * POR_FILA + i];
      const l = L.get(f.lib) || SIN_TIPO;
      const color = colorSeguro(l.color);
      const cx = PADX + (i + 0.5) * ANCHO_CELDA;
      const cyy = y0 + 48;
      const nro = inicio + r * POR_FILA + i;
      if (e.tipo === 'truss') s += `<line x1="${cx}" y1="${y0 + 24}" x2="${cx}" y2="${cyy - 18}" stroke="#888780" stroke-width="2"/>`;
      s += `<circle cx="${cx}" cy="${cyy}" r="18" fill="${color}"/>`;
      s += `<text x="${cx}" y="${cyy}" dy=".35em" text-anchor="middle" font-size="15" font-weight="700" fill="${textoSobre(color)}">${esc(l.sigla)}</text>`;
      s += `<text x="${cx}" y="${cyy + 34}" text-anchor="middle" font-size="15" font-weight="700" fill="#1A1A1A">${nro}</text>`;
      s += `<text x="${cx}" y="${cyy + 51}" text-anchor="middle" font-size="13" fill="#5F5E5A">${f.a ? `${f.u || 1}.${pad3(f.a)}` : '—'}</text>`;
    }
  }
  const cuenta = new Map();
  e.fx.forEach((f) => cuenta.set(f.lib, (cuenta.get(f.lib) || 0) + 1));
  const ly = 44 + filas * ALTO_FILA + 6;
  let lx = PADX;
  cuenta.forEach((k, id) => {
    const l = L.get(id) || SIN_TIPO;
    const color = colorSeguro(l.color);
    s += `<circle cx="${lx + 9}" cy="${ly}" r="9" fill="${color}"/><text x="${lx + 9}" y="${ly}" dy=".35em" text-anchor="middle" font-size="10" font-weight="700" fill="${textoSobre(color)}">${esc(l.sigla)}</text>`;
    const t = `${l.nombre}  x${k}`;
    s += `<text x="${lx + 24}" y="${ly + 5}" font-size="14" font-weight="700" fill="#1A1A1A">${esc(t)}</text>`;
    lx += 50 + t.length * 8;
  });
  return { cuerpo: s, W, H: ly + 24 };
}

const envolver = (cuerpo, W, H, raster) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"${raster ? ` width="${W}" height="${H}"` : ''} font-family="Arial, Helvetica, sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>${cuerpo}</svg>`;
const mapaLuces = (catalogos) => new Map((catalogos?.luces ?? []).map((l) => [l.id, l]));

// Una estructura sola (para el PDF, que pone una por bloque).
export function svgEstructura(hoja, catalogos, ei, { raster } = {}) {
  let inicio = 1;
  for (let i = 0; i < ei; i++) inicio += hoja.estructuras[i].fx.length;
  const r = estructuraSvg(hoja.estructuras[ei], inicio, mapaLuces(catalogos));
  return envolver(r.cuerpo, r.W, r.H, raster);
}

export function svgPlantaTodo(hoja, catalogos, { raster } = {}) {
  const L = mapaLuces(catalogos);
  let inicio = 1;
  let y = 10;
  let cuerpo = `<text x="${PADX}" y="${y + 22}" font-size="13" fill="#5F5E5A">Número = Fixture ID. Debajo, universo.address DMX.</text>`;
  y += 34;
  hoja.estructuras.forEach((e) => {
    const r = estructuraSvg(e, inicio, L);
    cuerpo += `<g transform="translate(0 ${y})">${r.cuerpo}</g>`;
    y += r.H + 18;
    inicio += e.fx.length;
  });
  return envolver(cuerpo, PADX * 2 + POR_FILA * ANCHO_CELDA, y, raster);
}
