// PDF de la hoja de ruta, armado en el celular con jsPDF (pasado de buildPDF de la app vieja).
// Páginas: resumen, plano, planta de luces con patch DMX y lista de equipos para marcar.
import { cargarScript, compartirODescargar } from '../presupuestos.js';
import { fechaDeDia, etiquetaCorta, quienesArman, todasLasLuces, CATEGORIAS } from './comun.js';
import { svgPlano, svgEstructura, ESCALA, MARGEN } from './dibujo.js';

const pad3 = (n) => String(n).padStart(3, '0');
const sinTildes = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
const slug = (s) => sinTildes(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'evento';

export function nombrePdfHoja(evento) {
  const [, m, d] = evento.fecha.split('-');
  return `Hoja-de-ruta-${slug(evento.tipo)}-${d}-${m}.pdf`;
}

function cargarImagen(src) {
  return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
}

// SVG a canvas blanco, con la foto de fondo del plano si tiene.
async function svgACanvas(svg, anchoPx, fondo) {
  const m = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  const vw = Number(m[1]); const vh = Number(m[2]); const k = anchoPx / vw;
  const c = document.createElement('canvas');
  c.width = Math.round(anchoPx); c.height = Math.round(vh * k);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  if (fondo) {
    const im = await cargarImagen(fondo.src);
    g.globalAlpha = 0.55; g.drawImage(im, fondo.x * k, fondo.y * k, fondo.w * k, fondo.h * k); g.globalAlpha = 1;
  }
  // El fondo blanco del SVG taparía la foto: se saca el primer rect cuando hay fondo.
  const svgDibujo = fondo ? svg.replace(/<rect width="[\d.]+" height="[\d.]+" fill="#fff"\/>/, '') : svg;
  const im = await cargarImagen(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgDibujo)}`);
  g.drawImage(im, 0, 0, c.width, c.height);
  return c;
}

export async function armarPdfHoja({ evento, hoja, catalogos }) {
  await cargarScript('vendor/jspdf.umd.min.js');
  const logo = await cargarImagen('iconos/logo.png').catch(() => null);
  const { jsPDF } = window.jspdf;
  const d = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  const PW = 595.28; const PH = 841.89; const M = 36; const BOT = PH - 56;
  const K = { azul: [15, 26, 46], lima: [195, 209, 24], gris: [95, 94, 90], claro: [241, 239, 232], linea: [180, 178, 169], ambFondo: [250, 238, 218], ambTexto: [133, 79, 11], amb: [239, 159, 39], blanco: [255, 255, 255], negro: [26, 26, 26] };
  const F = (c) => d.setFillColor(...c); const TC = (c) => d.setTextColor(...c); const DC = (c) => d.setDrawColor(...c);
  const letra = (w, s) => { d.setFont('helvetica', w); d.setFontSize(s); };
  const L = new Map((catalogos?.luces ?? []).map((l) => [l.id, l]));
  const VH = new Map((catalogos?.vehiculos ?? []).map((v) => [v.id, v]));
  const fechaTxt = etiquetaCorta(evento.fecha);
  let y = 0; let sub = '';

  function cabecera(s) {
    sub = s;
    F(K.azul); d.rect(0, 0, PW, 74, 'F'); F(K.lima); d.rect(0, 74, PW, 4, 'F');
    if (logo) { const h = 50; d.addImage(logo, 'PNG', M, 12, (logo.width / logo.height) * h, h); }
    const x = logo ? M + (logo.width / logo.height) * 50 + 14 : M;
    letra('bold', 13); TC(K.lima); d.text('HOJA DE RUTA', x, 34);
    letra('normal', 10); TC(K.blanco); d.text(`${sinTildes(evento.tipo).toUpperCase()}  ·  ${s}`, x, 52, { maxWidth: PW - x - 110 });
    letra('bold', 14); TC(K.blanco); d.text(fechaTxt, PW - M, 40, { align: 'right' });
    y = 110;
  }
  const pagina = (s) => { d.addPage(); cabecera(s); };
  const hace = (h) => { if (y + h > BOT) pagina(sub); };
  function seccion(t) { hace(40); F(K.lima); d.rect(M, y - 12, 4, 16, 'F'); letra('bold', 14); TC(K.negro); d.text(t, M + 10, y); y += 24; }
  function etiqueta(x, yy, t, s = 10) {
    letra('bold', s); const w = d.getTextWidth(t) + 12;
    F(K.ambFondo); DC(K.amb); d.roundedRect(x, yy - s, w, s + 7, 3, 3, 'FD'); TC(K.ambTexto); d.text(t, x + 6, yy); return w;
  }

  // ---- Resumen
  cabecera('RESUMEN');
  seccion('El evento');
  [['Cliente', evento.cliente], ['Lugar', evento.lugar], ['Dirección', hoja.direccion], ['Contacto en el lugar', hoja.contacto], ['Servicio', evento.servicio]].forEach(([k, v]) => {
    letra('bold', 12);
    const renglones = v ? d.splitTextToSize(v, PW - M - 170) : [''];
    hace(renglones.length * 15 + 7);
    letra('normal', 11); TC(K.gris); d.text(k, M + 10, y);
    if (v) { letra('bold', 12); TC(K.negro); d.text(renglones, 170, y); } else etiqueta(170, y, 'A CONFIRMAR');
    y += renglones.length * 15 + 7;
  });
  const crono = hoja.cronograma.filter((c) => c.texto.trim() || c.hora);
  if (crono.length) {
    y += 10; seccion('Cronograma');
    let diaAnterior = null;
    crono.forEach((c, i) => {
      letra('normal', 11);
      const tw = c.conf ? 260 : PW - M - 180;
      const renglones = d.splitTextToSize(c.texto || '', tw);
      hace(renglones.length * 14 + 8);
      const nuevoDia = c.dia !== diaAnterior;
      if (nuevoDia && i > 0) { DC(K.linea); d.setLineWidth(0.5); d.line(M + 10, y - 14, PW - M, y - 14); }
      letra('bold', 12); TC(K.negro);
      if (nuevoDia) d.text(etiquetaCorta(fechaDeDia(evento.fecha, c.dia)), M + 10, y);
      diaAnterior = c.dia;
      letra('bold', 13); if (c.hora) d.text(c.hora, 130, y);
      letra('normal', 11); d.text(renglones, 180, y);
      if (c.conf) etiqueta(180 + Math.min(tw, d.getTextWidth(renglones[0] || '')) + 8, y, 'HORARIO A CONFIRMAR', 9);
      y += renglones.length * 14 + 8;
    });
  }
  y += 10; seccion('Equipo de trabajo');
  const arman = quienesArman(evento, hoja);
  const responsable = hoja.responsable.trim();
  if (arman.length) {
    hace(60); letra('bold', 11); TC(K.gris); d.text('ARMADO', M + 10, y); y += 12;
    let x = M + 10;
    arman.forEach((n) => {
      letra('bold', 12);
      const w = Math.max(80, d.getTextWidth(n) + 24);
      if (x + w > PW - M) { x = M + 10; y += 38; hace(40); }
      const esResp = responsable && n.toLowerCase() === responsable.toLowerCase();
      F(esResp ? K.azul : K.claro); d.roundedRect(x, y, w, 30, 4, 4, 'F');
      TC(esResp ? K.lima : K.negro); d.text(n, x + w / 2, esResp ? y + 14 : y + 19, { align: 'center' });
      if (esResp) { letra('bold', 7); TC(K.blanco); d.text('RESPONSABLE', x + w / 2, y + 24, { align: 'center' }); }
      x += w + 8;
    });
    y += 52;
  }
  const durante = hoja.durante.filter((p) => p.nombre.trim());
  if (durante.length) {
    hace(40); letra('bold', 11); TC(K.gris); d.text('DURANTE EL EVENTO', M + 10, y); y += 20;
    durante.forEach((p) => { hace(20); letra('bold', 12); TC(K.negro); d.text(p.nombre, M + 10, y); letra('normal', 11); d.text(p.tarea || '', 140, y); y += 19; });
  }
  const vehiculos = hoja.vehiculos.map((v) => ({ ...(VH.get(v.vid) ?? {}), chofer: v.chofer })).filter((v) => v.nombre);
  if (vehiculos.length) {
    y += 6; hace(40); letra('bold', 11); TC(K.gris); d.text('VEHÍCULOS', M + 10, y); y += 20;
    vehiculos.forEach((v) => {
      hace(20); letra('bold', 12); TC(K.negro); d.text(v.nombre, M + 10, y);
      let x = M + 10 + d.getTextWidth(v.nombre) + 10;
      if (v.patente) { letra('normal', 11); TC(K.gris); d.text(v.patente, x, y); x += d.getTextWidth(v.patente) + 10; }
      letra('normal', 11); TC(K.negro);
      if (v.chofer) d.text(`Maneja: ${v.chofer}`, Math.max(x, 300), y); else etiqueta(Math.max(x, 300), y, 'CHOFER A CONFIRMAR', 9);
      y += 19;
    });
  }
  const reglas = hoja.reglas.filter((r) => r.trim());
  if (reglas.length) {
    y += 12; seccion('Reglas del día');
    reglas.forEach((r) => {
      letra('normal', 11); const renglones = d.splitTextToSize(r, PW - M - 70); hace(renglones.length * 14 + 6);
      F(K.lima); d.circle(M + 14, y - 4, 2.5, 'F'); TC(K.negro); d.text(renglones, M + 24, y); y += renglones.length * 14 + 6;
    });
  }

  // ---- Plano
  const P = hoja.plano;
  if (P.items.length) {
    pagina('PLANO DE UBICACIÓN'); seccion('Vista de arriba');
    const fondo = P.fondo ? { src: P.fondo, x: MARGEN * ESCALA, y: MARGEN * ESCALA, w: P.ancho * ESCALA, h: P.largo * ESCALA } : null;
    const c = await svgACanvas(svgPlano(hoja, { raster: true }), 1600, fondo);
    const k = Math.min((PW - 2 * M) / c.width, (BOT - y - 4) / c.height);
    const w = c.width * k; const h = c.height * k;
    d.addImage(c.toDataURL('image/jpeg', 0.9), 'JPEG', (PW - w) / 2, y, w, h);
  }

  // ---- Planta de luces y patch
  const luces = todasLasLuces(hoja);
  if (luces.length) {
    pagina('PLANTA DE LUCES');
    letra('normal', 10); TC(K.gris); d.text('Número = Fixture ID en la consola. Debajo de cada luz: universo.address DMX.', M + 10, y - 6); y += 8;
    for (let i = 0; i < hoja.estructuras.length; i++) {
      if (!hoja.estructuras[i].fx.length) continue;
      const c = await svgACanvas(svgEstructura(hoja, catalogos, i, { raster: true }), 1600);
      const w = PW - 2 * M; const h = (c.height * w) / c.width;
      if (y + h > BOT) pagina('PLANTA DE LUCES');
      d.addImage(c.toDataURL('image/jpeg', 0.92), 'JPEG', M, y, w, h); y += h + 14;
    }
    const cols = [M + 10, M + 60, M + 200, M + 380];
    const encabezado = () => { letra('bold', 9); TC(K.gris); ['Nº', 'EQUIPO', 'ESTRUCTURA', 'DMX (U.ADDR)'].forEach((t, i) => d.text(t, cols[i], y)); y += 16; };
    if (y + 80 > BOT) pagina('PATCH DMX');
    seccion('Patch DMX'); encabezado();
    luces.forEach(({ f, e, n }) => {
      if (y + 16 > BOT) { pagina('PATCH DMX'); encabezado(); }
      const l = L.get(f.lib) ?? { nombre: 'Sin tipo' };
      if (n % 2) { F(K.claro); d.rect(M + 4, y - 11, PW - 2 * M - 4, 16, 'F'); }
      letra('bold', 10); TC(K.negro); d.text(String(n), cols[0], y);
      letra('normal', 10); d.text(d.splitTextToSize(l.nombre, 130)[0], cols[1], y); d.text(d.splitTextToSize(e.nombre || '', 170)[0], cols[2], y);
      if (f.a) { letra('bold', 10); d.text(`${f.u || 1}.${pad3(f.a)}`, cols[3], y); } else { TC(K.ambTexto); letra('bold', 10); d.text('A CONFIRMAR', cols[3], y); TC(K.negro); }
      y += 16;
    });
  }

  // ---- Lista de equipos
  pagina('LISTA DE EQUIPOS'); seccion('Marcar al cargar en depósito y al volver');
  const cx1 = 460; const cx2 = 520;
  letra('bold', 9); TC(K.gris); d.text('CANT.', 380, y - 4); d.text('CARGA', cx1 + 7, y - 4, { align: 'center' }); d.text('VUELTA', cx2 + 7, y - 4, { align: 'center' }); y += 8;
  const grupo = (t) => { hace(46); F(K.azul); d.rect(M + 10, y - 12, PW - 2 * M - 10, 18, 'F'); letra('bold', 10); TC(K.lima); d.text(sinTildes(t).toUpperCase(), M + 18, y + 1); y += 24; };
  const item = (n, c) => {
    letra('normal', 11); const renglones = d.splitTextToSize(n || '', 300); hace(renglones.length * 13 + 9);
    letra('normal', 11); TC(K.negro); d.text(renglones, M + 18, y); letra('bold', 12); d.text(String(c ?? ''), 380, y);
    DC(K.negro); d.setLineWidth(0.8); d.rect(cx1, y - 10, 14, 14); d.rect(cx2, y - 10, 14, 14);
    DC(K.linea); d.setLineWidth(0.5); const yy = y + (renglones.length - 1) * 13 + 7; d.line(M + 10, yy, PW - M, yy); y = yy + 15;
  };
  hoja.estructuras.forEach((e) => {
    if (!e.fx.length) return;
    grupo(`Iluminación: ${e.nombre}`);
    const cuenta = new Map();
    e.fx.forEach((f) => { const n = L.get(f.lib)?.nombre ?? 'Sin tipo'; cuenta.set(n, (cuenta.get(n) || 0) + 1); });
    cuenta.forEach((k, n) => item(n, k));
  });
  CATEGORIAS.forEach((g) => {
    const de = hoja.equipos.filter((x) => x.g === g && x.n.trim());
    if (!de.length) return;
    grupo(g); de.forEach((x) => item(x.n, x.c));
  });
  const checklist = hoja.checklist.filter((t) => t.trim());
  if (checklist.length) {
    y += 8; seccion('Checklist del armado');
    checklist.forEach((t) => {
      letra('normal', 11); const renglones = d.splitTextToSize(t, PW - M - 90); hace(renglones.length * 14 + 6);
      DC(K.negro); d.setLineWidth(0.8); d.rect(M + 18, y - 10, 12, 12); TC(K.negro); d.text(renglones, M + 38, y); y += renglones.length * 14 + 6;
    });
  }

  // ---- Pie de cada página
  const N = d.getNumberOfPages();
  const resp = responsable ? responsable.toUpperCase() : 'A CONFIRMAR';
  for (let i = 1; i <= N; i++) {
    d.setPage(i); DC(K.linea); d.setLineWidth(0.5); d.line(M, PH - 40, PW - M, PH - 40);
    letra('normal', 9); TC(K.gris);
    d.text(`Responsable en el lugar: ${resp}${responsable ? `  ·  Ante cualquier duda, primero ${responsable}` : ''}`, M, PH - 28);
    d.text(`Página ${i} de ${N}`, PW - M, PH - 28, { align: 'right' });
  }
  return new File([d.output('blob')], nombrePdfHoja(evento), { type: 'application/pdf' });
}

// Arma el PDF y lo comparte o lo baja. Si el celular pide otro toque (Safari), el botón queda listo para compartir.
let listo = null;
export async function bajarPdfHoja(datos, boton) {
  const clave = JSON.stringify(datos);
  const texto = boton?.lastChild;
  if (listo?.clave !== clave) {
    if (texto) texto.textContent = 'Armando el PDF…';
    try { listo = { clave, archivo: await armarPdfHoja(datos) }; } catch (e) { if (texto) texto.textContent = 'Bajar PDF'; throw e; }
  }
  const ok = await compartirODescargar(listo.archivo);
  if (texto) texto.textContent = ok ? 'Bajar PDF' : 'PDF listo: tocá para compartir';
}
