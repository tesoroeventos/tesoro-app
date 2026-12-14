// Vista de lectura de la hoja de ruta: la que ve el equipo (y los socios con "Vista del equipo").
// Guarda en el celular la última versión para verla sin señal.
import { el, icono, aviso, api, ErrorApi, esSocio, abrirDialogo, cerrarDialogo } from '../base.js';
import { CATEGORIAS, textoDia, fechaDeDia, etiquetaCorta, quienesArman, pendientes } from './comun.js';
import { svgPlano, svgPlantaTodo } from './dibujo.js';

const claveLectura = (id) => `hoja-lectura-${id}`;
const dos = (n) => String(n).padStart(2, '0');
function fechaHora(iso) {
  const f = new Date(iso);
  return Number.isNaN(f.getTime()) ? '' : `${dos(f.getDate())}/${dos(f.getMonth() + 1)} ${dos(f.getHours())}:${dos(f.getMinutes())}`;
}

// [{ estructura, tipos: [{ nombre, cantidad }] }] para "qué llevar".
export function lucesPorEstructura(hoja, catalogos) {
  const L = new Map((catalogos?.luces ?? []).map((l) => [l.id, l]));
  return hoja.estructuras.filter((e) => e.fx.length).map((e) => {
    const cuenta = new Map();
    e.fx.forEach((f) => { const n = L.get(f.lib)?.nombre ?? 'Luz'; cuenta.set(n, (cuenta.get(n) || 0) + 1); });
    return { estructura: e.nombre || 'Estructura', tipos: [...cuenta].map(([nombre, cantidad]) => ({ nombre, cantidad })) };
  });
}

function guardarCopia(id, datos) {
  try { localStorage.setItem(claveLectura(id), JSON.stringify(datos)); } catch {
    // Sin lugar: se guarda sin la foto de fondo, que es lo más pesado.
    try { localStorage.setItem(claveLectura(id), JSON.stringify({ ...datos, hoja: { ...datos.hoja, plano: { ...datos.hoja.plano, fondo: null } } })); } catch { /* nada */ }
  }
}
function leerCopia(id) { try { return JSON.parse(localStorage.getItem(claveLectura(id))); } catch { return null; } }
const borrarCopia = (id) => { try { localStorage.removeItem(claveLectura(id)); } catch { /* nada */ } };

// Devuelve { datos, sinSenal, borrador } o lanza ErrorApi 404 si no hay hoja para ver.
async function traer(eventoId) {
  try {
    if (esSocio()) {
      try { return { datos: await api(`/eventos/${eventoId}/hoja?como=equipo`) }; } catch (e) {
        if (!(e instanceof ErrorApi) || e.status !== 404) throw e;
        const b = await api(`/eventos/${eventoId}/hoja`);
        return { datos: { hoja: b.borrador, catalogos: b.catalogos, evento: b.evento, cambios: [], versionPub: 0 }, borrador: true };
      }
    }
    const datos = await api(`/eventos/${eventoId}/hoja`);
    guardarCopia(eventoId, datos);
    return { datos };
  } catch (e) {
    if (e instanceof ErrorApi) { if (e.status === 404) borrarCopia(eventoId); throw e; }
    const copia = leerCopia(eventoId);
    if (!copia) throw new Error('Sin señal y este celular todavía no tiene guardada esta hoja de ruta.');
    return { datos: copia, sinSenal: true };
  }
}

const aConfirmar = () => el('span', { class: 'a-confirmar' }, 'A CONFIRMAR');
const fila = (k, v) => el('div', { class: 'fila-lectura' }, el('span', {}, k), v);
const seccion = (titulo, ...hijos) => el('section', { class: 'seccion-lectura' }, el('h2', {}, titulo), ...hijos);

function dibujoAmpliable(titulo, svg) {
  return seccion(titulo,
    el('div', { class: 'papel-plano', html: svg }),
    el('button', { type: 'button', class: 'boton borde chico', onclick: () => abrirDialogo(
      el('div', { class: 'ampliado', html: svg }),
      el('div', { class: 'botones' }, el('button', { class: 'boton primario chico', onclick: cerrarDialogo }, 'Cerrar'))) }, 'Ampliar'));
}

export async function vistaHoja(eventoId) {
  let r;
  try { r = await traer(eventoId); } catch (e) {
    return el('section', {}, el('a', { class: 'volver', href: `#/evento/${eventoId}` }, icono('atras'), 'Evento'),
      el('h1', { style: 'margin-top: 8px' }, 'Hoja de ruta'), el('p', { class: 'vacio' }, e.message));
  }
  const { hoja, catalogos, evento, cambios, versionPub, publicadaEn } = r.datos;
  const VH = new Map((catalogos?.vehiculos ?? []).map((v) => [v.id, v]));
  const tel = (hoja.contacto.match(/\+?\d[\d\s()-]{6,}\d/) || [''])[0].replace(/[^\d+]/g, '');
  const arman = quienesArman(evento, hoja);
  const pend = pendientes(hoja).filter((x) => !/luces sin address/.test(x));
  const reglas = hoja.reglas.filter((x) => x.trim());
  const checklist = hoja.checklist.filter((x) => x.trim());
  const luces = lucesPorEstructura(hoja, catalogos);
  const grupos = CATEGORIAS.map((c) => [c, hoja.equipos.filter((q) => q.g === c && q.n.trim())]).filter(([, l]) => l.length);

  // Cronograma agrupado por día.
  const crono = [];
  let diaActual = null;
  hoja.cronograma.filter((c) => c.texto.trim() || c.hora).forEach((c) => {
    if (c.dia !== diaActual) { diaActual = c.dia; crono.push(el('div', { class: 'crono-dia' }, `${etiquetaCorta(fechaDeDia(evento.fecha, c.dia))}`, el('small', {}, textoDia(c.dia)))); }
    crono.push(el('div', { class: 'crono-lectura' }, el('span', { class: 'hora' }, c.hora || ''), el('span', {}, c.texto, c.conf ? aConfirmar() : null)));
  });

  const botonPdf = el('button', { type: 'button', class: 'boton primario ancho', onclick: async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try { const { bajarPdfHoja } = await import('./pdf.js'); await bajarPdfHoja({ evento, hoja, catalogos }, b); } catch (err) { aviso(err.message || 'No se pudo armar el PDF.'); }
    b.disabled = false;
  } }, icono('bajar'), 'Bajar PDF');

  return el('section', { class: 'lectura-hoja' },
    el('a', { class: 'volver', href: `#/evento/${eventoId}` }, icono('atras'), 'Evento'),
    el('div', {}, el('span', { class: 'cinta' }, etiquetaCorta(evento.fecha))),
    el('h1', {}, evento.tipo),
    el('p', { class: 'subtitulo' }, ['Hoja de ruta', evento.lugar].filter(Boolean).join(', ')),
    r.borrador ? el('p', { class: 'advertencia' }, 'Borrador: el equipo todavía no la ve. Así va a quedar cuando la publiques.') : null,
    r.sinSenal ? el('p', { class: 'advertencia' }, 'Sin señal: es la última versión que bajaste, puede no estar al día.') : null,
    versionPub ? el('p', { class: 'nota' }, `Versión ${versionPub}${publicadaEn ? `, publicada el ${fechaHora(publicadaEn)}` : ''}`) : null,
    cambios?.length ? seccion('Últimos cambios', cambios.slice(0, 8).map((c) => el('div', { class: 'cambio' }, el('time', {}, fechaHora(c.fecha)), c.texto))) : null,
    pend.length ? el('div', { class: 'falta' }, el('strong', {}, 'Todavía a confirmar'), el('ul', {}, pend.map((x) => el('li', {}, x)))) : null,
    seccion('Dónde',
      fila('Lugar', evento.lugar ? el('b', {}, evento.lugar) : aConfirmar()),
      fila('Dirección', hoja.direccion ? el('a', { href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hoja.direccion)}`, target: '_blank', rel: 'noopener' }, hoja.direccion) : aConfirmar()),
      fila('Contacto', hoja.contacto ? (tel ? el('a', { href: `tel:${tel}` }, hoja.contacto) : el('span', {}, hoja.contacto)) : aConfirmar())),
    crono.length ? seccion('Cronograma', crono) : null,
    seccion('Equipo',
      fila('Responsable', hoja.responsable ? el('b', {}, hoja.responsable) : aConfirmar()),
      arman.length ? fila('Arman', el('span', {}, arman.join(', '))) : null,
      hoja.durante.filter((d) => d.nombre.trim()).map((d) => fila(d.nombre, el('span', {}, d.tarea))),
      hoja.vehiculos.map((v) => { const k = VH.get(v.vid); return k ? fila(k.patente ? `${k.nombre}, ${k.patente}` : k.nombre, v.chofer ? el('span', {}, `Maneja ${v.chofer}`) : aConfirmar()) : null; })),
    hoja.plano.items.length ? dibujoAmpliable('Plano', svgPlano(hoja)) : null,
    hoja.estructuras.some((e) => e.fx.length) ? dibujoAmpliable('Planta de luces', svgPlantaTodo(hoja, catalogos)) : null,
    luces.length || grupos.length ? seccion('Qué llevar',
      luces.map((g) => el('div', { class: 'grupo-lista' }, el('h3', {}, `Iluminación: ${g.estructura}`), g.tipos.map((t) => fila(t.nombre, el('b', {}, String(t.cantidad)))))),
      grupos.map(([c, l]) => el('div', { class: 'grupo-lista' }, el('h3', {}, c), l.map((q) => fila(q.n, el('b', {}, q.c)))))) : null,
    reglas.length ? seccion('Reglas del día', el('ul', { class: 'reglas' }, reglas.map((x) => el('li', {}, x)))) : null,
    checklist.length ? seccion('Checklist del armado', el('ul', { class: 'checklist' }, checklist.map((x) => el('li', {}, x)))) : null,
    el('div', { style: 'margin-top: 22px' }, botonPdf));
}
