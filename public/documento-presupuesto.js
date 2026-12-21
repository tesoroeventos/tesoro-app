// El presupuesto como lo ve el cliente: hojas A4 de 794 px de ancho, listas para pasar a PDF.
import { el } from './base.js';
import { pesos } from './montos.js';
import { fechaLocal } from './fechas-app.js';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const dos = (n) => String(n).padStart(2, '0');

export const numeroPresupuesto = (n) => String(n).padStart(5, '0');

export function fechaCorta(texto) {
  const f = fechaLocal(texto);
  return `${dos(f.getDate())}/${dos(f.getMonth() + 1)}/${f.getFullYear()}`;
}
const fechaConDia = (texto) => `${DIAS[fechaLocal(texto).getDay()]} ${fechaCorta(texto)}`;

// "Viernes 09/01/2027, Sábado 10/01/2027 y Domingo 11/01/2027"
const textoFechas = (fechas) => {
  const partes = fechas.map(fechaConDia);
  return partes.length < 2 ? partes[0] : `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}`;
};

const instagram = (t) => (t ? (t.startsWith('@') ? t : `@${t}`) : null);

function contacto(ajustes, clase) {
  const c = ajustes.contacto;
  const persona = (nombre, tel) => (tel ? el('div', { class: 'dp-contacto' }, el('span', { class: 'dp-quien' }, nombre), el('span', { class: 'dp-tel' }, tel)) : null);
  return el('div', { class: clase },
    persona('Matias', c.matias),
    persona('Lucas', c.lucas),
    c.instagram ? el('div', { class: 'dp-contacto' }, el('span', { class: 'dp-quien' }, 'Instagram'), el('span', { class: 'dp-tel' }, instagram(c.instagram))) : null);
}

function hojaPresupuesto(p) {
  const { ajustes } = p;
  const subtotal = p.servicios.reduce((s, x) => s + x.monto, 0);
  const condiciones = [
    ['Vigencia', ajustes.condiciones.vigencia],
    ['Reserva', ajustes.condiciones.reserva],
    ['Cancelación', ajustes.condiciones.cancelacion],
    ['Formas de pago', ajustes.condiciones.formasPago],
  ].filter(([, v]) => v);
  const dato = (etiqueta, valor) => (valor ? el('div', { class: 'dp-dato' }, el('span', { class: 'dp-etiqueta' }, etiqueta), el('span', { class: 'dp-valor' }, valor)) : null);

  return el('div', { class: 'hoja dp-hoja' },
    el('header', { class: 'dp-cabeza' },
      el('img', { class: 'dp-logo', src: 'iconos/logo.png', alt: 'Tesoro Eventos' }),
      el('div', { class: 'dp-numero' },
        el('span', { class: 'dp-palabra' }, 'Presupuesto'),
        el('span', { class: 'dp-cifra' }, numeroPresupuesto(p.numero)),
        el('span', { class: 'dp-emision' }, `Emitido el ${fechaCorta(p.fechaEmision)}`))),
    el('div', { class: 'dp-cuerpo' },
      p.fechaEvento ? el('div', {}, el('span', { class: 'dp-cinta' }, textoFechas(p.fechas?.length ? p.fechas : [p.fechaEvento]))) : null,
      el('div', { class: 'dp-datos' }, dato('Evento', p.tipo), dato('Cliente', p.cliente), dato('Lugar', p.lugar)),
      el('h2', { class: 'dp-titulo' }, 'Servicios'),
      el('div', { class: 'dp-servicios' },
        p.servicios.map((s) => el('div', { class: 'dp-servicio' }, el('span', {}, s.descripcion), el('span', { class: 'dp-plata' }, pesos(s.monto))))),
      p.descuento ? el('div', { class: 'dp-cuentas' },
        el('div', { class: 'dp-servicio dp-sub' }, el('span', {}, 'Subtotal'), el('span', { class: 'dp-plata' }, pesos(subtotal))),
        el('div', { class: 'dp-servicio dp-sub' }, el('span', {}, 'Descuento'), el('span', { class: 'dp-plata' }, `− ${pesos(p.descuento)}`))) : null,
      el('div', { class: 'dp-total' }, el('span', {}, 'Total'), el('span', { class: 'dp-total-plata' }, pesos(p.total))),
      condiciones.length ? el('h2', { class: 'dp-titulo' }, 'Condiciones') : null,
      condiciones.length ? el('dl', { class: 'dp-condiciones' }, condiciones.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])) : null),
    el('footer', { class: 'dp-pie' },
      el('span', { class: 'dp-pie-titulo' }, 'Para hablar con nosotros'),
      contacto(ajustes, 'dp-contactos')),
  );
}

// "Resolución: 1920 x 1080" se muestra como etiqueta y valor; sin dos puntos, como una línea sola.
function itemLamina(texto) {
  const i = texto.indexOf(':');
  if (i > 0 && i < 40) {
    return el('div', { class: 'dl-item' }, el('span', { class: 'dl-marca' }),
      el('div', {}, el('span', { class: 'dl-clave' }, texto.slice(0, i).trim()), el('span', { class: 'dl-valor' }, texto.slice(i + 1).trim())));
  }
  return el('div', { class: 'dl-item' }, el('span', { class: 'dl-marca' }), el('div', {}, el('span', { class: 'dl-valor' }, texto)));
}

function pantallaDibujada() {
  const modulos = Array.from({ length: 24 }, () => el('span', { class: 'dl-modulo' }));
  return el('div', { class: 'dl-escena' },
    el('div', { class: 'dl-pantalla' }, modulos, el('span', { class: 'dl-play' })),
    el('div', { class: 'dl-patas' }, el('span'), el('span')));
}

function hojaLamina(p) {
  const { ajustes } = p;
  return el('div', { class: 'hoja dl-hoja' },
    el('header', { class: 'dl-cabeza' },
      el('img', { class: 'dl-logo', src: 'iconos/logo.png', alt: 'Tesoro Eventos' }),
      el('span', { class: 'dl-ref' }, `Presupuesto ${numeroPresupuesto(p.numero)}`)),
    el('h1', { class: 'dl-titulo' }, ajustes.lamina.titulo || 'Material para la pantalla LED'),
    pantallaDibujada(),
    el('div', { class: 'dl-items' }, ajustes.lamina.items.map(itemLamina)),
    el('footer', { class: 'dl-pie' },
      el('span', { class: 'dp-pie-titulo' }, 'Dudas con el material'),
      contacto(ajustes, 'dp-contactos')),
  );
}

// p: el presupuesto completo de GET /api/presupuestos/:id (con servicios, ajustes y llevaLamina).
export function armarDocumento(p) {
  return el('div', { class: 'doc-presupuesto' }, hojaPresupuesto(p), p.llevaLamina ? hojaLamina(p) : null);
}
