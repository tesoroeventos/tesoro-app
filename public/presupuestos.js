// Pantallas de Presupuestos (solo socios): lista, formulario, documento con PDF y ajustes.
import { leerMonto, pesos } from './montos.js';
import { etiquetaDia, hoyTexto } from './fechas-app.js';
import { el, icono, aviso, ErrorApi, api, ir, abrirDialogo, cerrarDialogo, confirmar } from './base.js';
import { armarDocumento, numeroPresupuesto } from './documento-presupuesto.js';

const SERVICIOS_SUGERIDOS = ['Sonido', 'Iluminación', 'Pantalla', 'Alquiler', 'Sonido e iluminación', 'Sonido, iluminación y pantalla'];
const ESTADO_CLASE = (estado) => `estado pre-${estado}`;
let busqueda = '';

/* ---------- lista ---------- */
function filaPresupuesto(p) {
  return el('a', { class: `presu ${p.estado}`, href: `#/presupuesto/${p.id}` },
    el('span', { class: 'num' }, numeroPresupuesto(p.numero)),
    el('span', { class: 'medio' },
      el('span', { class: 'tipo' }, p.cliente || p.tipo),
      el('span', { class: 'sub' }, p.cliente ? p.tipo : 'Sin cliente'),
      el('span', { class: 'servicio', style: 'font-size: 14px; color: var(--niebla)' }, p.fechaEvento ? `${etiquetaDia(p.fechaEvento)}${p.fechas?.length > 1 ? ` +${p.fechas.length - 1}` : ''}` : 'Sin fecha')),
    el('span', { class: 'derecha' },
      el('span', { class: 'monto' }, pesos(p.total)),
      el('span', { class: ESTADO_CLASE(p.estado) }, p.estado)));
}

export async function vistaPresupuestos() {
  const todos = await api('/presupuestos');
  const lista = el('div');
  const coincide = (p, q) => [p.cliente, p.tipo, p.lugar, numeroPresupuesto(p.numero)].some((t) => t && t.toLowerCase().includes(q));
  const pintar = () => {
    const q = busqueda.trim().toLowerCase();
    const filtrados = q ? todos.filter((p) => coincide(p, q)) : todos;
    lista.replaceChildren(...(filtrados.length
      ? filtrados.map(filaPresupuesto)
      : [el('p', { class: 'vacio' }, todos.length ? 'Ningún presupuesto coincide con la búsqueda.' : 'Todavía no hay presupuestos. Armá el primero con el botón de abajo.')]));
  };
  const buscar = el('input', { class: 'buscar', type: 'search', placeholder: 'Buscar por cliente, evento o número', 'aria-label': 'Buscar presupuestos', value: busqueda,
    oninput: () => { busqueda = buscar.value; pintar(); } });
  pintar();
  return el('section', { class: 'agenda', style: 'padding-bottom: 88px' },
    el('div', { class: 'barra' }, el('h1', { style: 'font-size: 32px' }, 'Presupuestos'),
      el('a', { class: 'icono-boton', href: '#/presupuestos/ajustes', 'aria-label': 'Ajustes de presupuestos', style: 'color: var(--tiza)' }, icono('engranaje'))),
    todos.length ? buscar : null,
    lista,
    el('a', { class: 'boton primario flotante', href: '#/presupuesto/nuevo' }, icono('mas'), 'Nuevo presupuesto'));
}

/* ---------- formulario ---------- */
export async function vistaFormularioPresupuesto(id) {
  const p = id ? await api(`/presupuestos/${id}`) : null;
  const error = el('p', { class: 'error', role: 'alert' });
  const campo = (etiqueta, control) => el('label', { class: 'campo' }, etiqueta, control);
  const tipo = el('input', { name: 'tipo', value: p?.tipo ?? '', required: true, placeholder: 'Casamiento, cumpleaños de 15…' });
  const esMuni = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().includes('municipalidad');
  // Si el cliente dice "Municipalidad", se eligen sus condiciones, salvo que se hayan elegido a mano.
  let condicionesTocadas = !!p;
  const condiciones = el('select', { name: 'condiciones', onchange: () => { condicionesTocadas = true; } },
    [['generales', 'Generales'], ['municipalidad', 'Municipalidad']].map(([v, t]) => el('option', { value: v, selected: (p?.condiciones ?? 'generales') === v }, t)));
  const cliente = el('input', { name: 'cliente', value: p?.cliente ?? '', placeholder: 'Nombre del cliente',
    oninput: () => { if (!condicionesTocadas) condiciones.value = esMuni(cliente.value) ? 'municipalidad' : 'generales'; } });
  const lugar = el('input', { name: 'lugar', value: p?.lugar ?? '', placeholder: 'Salón, quinta, dirección' });
  // Fechas: una fila por día. La primera conserva el name fecha_evento.
  const dias = el('div', { class: 'dias-presupuesto' });
  const agregarDia = (valor = '') => {
    const entrada = el('input', { type: 'date', class: 'dia-fecha', value: valor, 'aria-label': 'Día del evento' });
    const fila = el('div', { class: 'dia-fila' }, entrada,
      el('button', { type: 'button', class: 'quitar', 'aria-label': 'Quitar día', onclick: () => { if (dias.children.length > 1) fila.remove(); else entrada.value = ''; nombrarDias(); } }, icono('cruz')));
    dias.append(fila);
    nombrarDias();
    return entrada;
  };
  const nombrarDias = () => [...dias.querySelectorAll('input')].forEach((x, i) => { if (i === 0) x.name = 'fecha_evento'; else x.removeAttribute('name'); x.setAttribute('aria-label', `Día ${i + 1} del evento`); });
  (p?.fechas?.length ? p.fechas : ['']).forEach((f) => agregarDia(f));
  const leerFechas = () => [...dias.querySelectorAll('input')].map((x) => x.value).filter(Boolean);
  const fechaEmision = el('input', { name: 'fecha_emision', type: 'date', value: p?.fechaEmision ?? hoyTexto() });
  const descuento = el('input', { name: 'descuento', inputmode: 'numeric', value: p?.descuento ? String(p.descuento) : '', placeholder: '0', class: 'plata', oninput: () => actualizar() });
  const lamina = el('select', { name: 'lamina', onchange: () => actualizar() },
    [['auto', 'Automática'], ['si', 'Sí'], ['no', 'No']].map(([v, t]) => el('option', { value: v, selected: (p?.lamina ?? 'auto') === v }, t)));
  const totalVivo = el('strong', {}, '$ 0');
  const notaLamina = el('p', { class: 'nota' });
  const sugerencias = el('datalist', { id: 'servicios-sugeridos' }, SERVICIOS_SUGERIDOS.map((s) => el('option', { value: s })));

  const filas = el('div', { style: 'display: flex; flex-direction: column; gap: 8px' });
  // soloDetalle: renglón de lo que incluye el servicio de arriba, sin casillero de precio.
  function agregarFila(s = { descripcion: '', monto: '' }, soloDetalle = false) {
    const desc = el('input', { 'aria-label': 'Servicio', list: 'servicios-sugeridos', value: s.descripcion, placeholder: 'Sonido, Pantalla LED 3x2…', oninput: () => actualizar() });
    const monto = el('input', { 'aria-label': 'Total del servicio', class: 'plata', inputmode: 'numeric', value: s.monto === '' ? '' : String(s.monto), placeholder: '$', oninput: () => actualizar() });
    if (soloDetalle) { desc.placeholder = 'Qué incluye: equipo, operador…'; monto.hidden = true; }
    const fila = el('div', { class: `servicio-fila${soloDetalle ? ' detalle solo-detalle' : ''}` }, desc, monto,
      el('button', { type: 'button', class: 'quitar', 'aria-label': 'Quitar servicio', onclick: () => {
        // Si es un título, se va con su detalle (los renglones sin precio que tiene abajo).
        if (!fila.classList.contains('detalle')) {
          while (fila.nextElementSibling?.classList.contains('detalle')) fila.nextElementSibling.remove();
        }
        fila.remove(); actualizar();
      } }, icono('cruz')));
    filas.append(fila);
    return desc;
  }
  // El detalle guardado vuelve como renglones sin precio debajo de su título.
  if (p?.servicios?.length) {
    for (const s of p.servicios) { agregarFila(s); (s.detalle ?? []).forEach((d) => agregarFila({ descripcion: d, monto: '' }, true)); }
  } else agregarFila();
  const botonDetalle = el('button', { type: 'button', class: 'subir', onclick: () => { agregarFila(undefined, true).focus(); actualizar(); } }, icono('mas'), 'Agregar detalle');

  // Un renglón sin monto, con un servicio con precio arriba, es detalle de ese servicio.
  const leerRenglones = () => [...filas.children].map((f) => {
    const [d, m] = f.querySelectorAll('input');
    return { fila: f, descripcion: d.value.trim(), monto: leerMonto(m.value) };
  });
  const leerServicios = () => {
    const servicios = [];
    for (const r of leerRenglones()) {
      if (!r.descripcion && r.monto == null) continue;
      if (r.monto == null && servicios.length) servicios.at(-1).detalle.push(r.descripcion);
      else servicios.push({ descripcion: r.descripcion, monto: r.monto, detalle: [] });
    }
    return servicios;
  };

  function actualizar() {
    let hayTitulo = false;
    for (const r of leerRenglones()) {
      const esDetalle = hayTitulo && r.monto == null;
      r.fila.classList.toggle('detalle', esDetalle);
      // Las sugerencias son títulos: en un renglón de detalle molestan.
      const texto = r.fila.querySelector('input');
      if (esDetalle) texto.removeAttribute('list'); else texto.setAttribute('list', 'servicios-sugeridos');
      if (r.monto != null) hayTitulo = true;
    }
    botonDetalle.hidden = !hayTitulo;
    const servicios = leerServicios();
    const suma = servicios.reduce((t, s) => t + (Number.isFinite(s.monto) ? s.monto : 0), 0);
    const desc = leerMonto(descuento.value);
    totalVivo.textContent = pesos(suma - (Number.isFinite(desc) ? desc : 0));
    const conPantalla = servicios.some((s) => s.descripcion.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().includes('pantalla'));
    const va = lamina.value === 'si' || (lamina.value === 'auto' && conPantalla);
    notaLamina.textContent = (va ? 'El PDF lleva la lámina de la pantalla en una hoja aparte.' : 'El PDF va sin la lámina de la pantalla.') + (lamina.value === 'auto' ? ' En automática va cuando algún servicio dice "pantalla".' : '');
  }
  actualizar();

  const form = el('form', { class: 'formulario' });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    const servicios = leerServicios();
    if (!servicios.length) { error.textContent = 'Cargá al menos un servicio.'; return; }
    const malo = servicios.find((s) => !s.descripcion || s.monto == null || Number.isNaN(s.monto));
    if (malo) {
      error.textContent = !malo.descripcion ? 'Hay un servicio con monto y sin descripción.'
        : malo.monto == null ? `Falta el precio de "${malo.descripcion}": el primer renglón es el título del servicio.`
          : `Revisá el monto de "${malo.descripcion}": va en pesos, sin centavos.`;
      return;
    }
    const desc = leerMonto(descuento.value);
    if (Number.isNaN(desc)) { error.textContent = 'El descuento va en pesos, sin centavos.'; return; }
    const cuerpo = { tipo: tipo.value, cliente: cliente.value, lugar: lugar.value, fechas: leerFechas(), fecha_emision: fechaEmision.value || null, descuento: desc ?? 0, lamina: lamina.value, condiciones: condiciones.value, servicios };
    const boton = form.querySelector('button[type="submit"]');
    boton.disabled = true;
    try {
      if (id) { await api(`/presupuestos/${id}`, { metodo: 'PUT', cuerpo }); aviso('Presupuesto guardado'); ir(`#/presupuesto/${id}`); }
      else { const nuevo = await api('/presupuestos', { metodo: 'POST', cuerpo }); aviso(`Presupuesto ${numeroPresupuesto(nuevo.numero)} guardado`); ir(`#/presupuesto/${nuevo.id}`); }
    } catch (err) {
      error.textContent = err instanceof ErrorApi ? err.message : 'Se cortó la conexión mientras se guardaba. Fijate en Presupuestos si quedó guardado antes de volver a guardar.';
      boton.disabled = false;
    }
  });

  const borrable = p && (p.estado === 'Presupuestado' || p.estado === 'Cancelado');
  const borrar = async () => {
    if (!(await confirmar('Borrar presupuesto', `Se borra el presupuesto ${numeroPresupuesto(p.numero)}. No se puede deshacer.`, 'Borrar presupuesto', true))) return;
    try { await api(`/presupuestos/${id}`, { metodo: 'DELETE' }); aviso('Presupuesto borrado'); ir('#/presupuestos'); } catch (err) { error.textContent = err.message; }
  };

  form.append(...[
    el('div', { class: 'barra' },
      el('a', { class: 'volver', href: id ? `#/presupuesto/${id}` : '#/presupuestos', style: 'color: var(--niebla)' }, 'Cancelar'),
      el('h1', { style: 'font-size: 26px' }, id ? `Editar ${numeroPresupuesto(p.numero)}` : 'Nuevo presupuesto'),
      el('button', { class: 'boton primario chico', type: 'submit' }, 'Guardar')),
    p?.eventoId ? el('p', { class: 'advertencia' }, 'Está enganchado a un evento de la agenda: si cambia el total, cambia el monto del evento.') : null,
    campo('Evento', tipo),
    campo('Cliente', cliente),
    campo('Lugar', lugar),
    el('div', { class: 'campo' }, 'Fechas del evento', dias,
      el('button', { type: 'button', class: 'subir', onclick: () => { agregarDia().focus(); } }, icono('mas'), 'Agregar día')),
    campo('Fecha de emisión', fechaEmision),
    el('h2', { class: 'seccion', style: 'font-size: 20px; margin: 8px 0 0' }, 'Servicios'),
    filas, sugerencias,
    el('div', { class: 'botones-servicio' },
      el('button', { type: 'button', class: 'subir', onclick: () => { agregarFila().focus(); actualizar(); } }, icono('mas'), 'Agregar servicio'),
      botonDetalle),
    el('div', { class: 'fila-campos', style: 'align-items: flex-end' }, campo('Descuento', descuento), campo('Lámina de pantalla', lamina)),
    campo('Condiciones', condiciones),
    notaLamina,
    el('div', { class: 'total-vivo' }, el('span', {}, 'Total'), totalVivo),
    error,
    borrable ? el('button', { type: 'button', class: 'boton peligro ancho', onclick: borrar, style: 'margin-top: 12px' }, 'Borrar presupuesto') : null,
  ].filter(Boolean));
  return el('section', {}, form);
}

/* ---------- PDF ---------- */
const cargados = new Map();
export function cargarScript(src) {
  if (!cargados.has(src)) {
    cargados.set(src, new Promise((resolver, rechazar) => {
      const s = el('script', { src });
      s.onload = resolver;
      s.onerror = () => { cargados.delete(src); s.remove(); rechazar(new Error('No se pudo cargar el armador de PDF. Revisá la conexión.')); };
      document.head.append(s);
    }));
  }
  return cargados.get(src);
}

export function nombrePdf(p) {
  const cliente = (p.cliente || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]+/g, ' ').trim().replace(/\s+/g, '-');
  return `Presupuesto-${numeroPresupuesto(p.numero)}${cliente ? `-${cliente}` : ''}.pdf`;
}

async function armarPdf(p) {
  await Promise.all([cargarScript('vendor/html2canvas.min.js'), cargarScript('vendor/jspdf.umd.min.js')]);
  await document.fonts.ready;
  const doc = armarDocumento(p);
  const fuera = el('div', { class: 'doc-fuera', 'aria-hidden': 'true' }, doc);
  document.body.append(fuera);
  try {
    await Promise.all([...doc.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    let primera = true;
    for (const hoja of doc.querySelectorAll('.hoja')) {
      if (hoja.offsetHeight > 1123) hoja.classList.add('compacta');
      const fondo = getComputedStyle(hoja).backgroundColor;
      const lienzo = await window.html2canvas(hoja, { scale: 2, backgroundColor: fondo, logging: false });
      const altoA4 = Math.round(lienzo.width * 297 / 210);
      // Si se pasa poco de una hoja, se achica para que entre; si se pasa mucho, se corta en hojas.
      if (lienzo.height <= altoA4 * 1.3) {
        if (!primera) pdf.addPage();
        const escala = Math.min(1, altoA4 / lienzo.height);
        const ancho = 210 * escala;
        if (escala < 1) { const [r, g, b] = fondo.match(/\d+/g).map(Number); pdf.setFillColor(r, g, b); pdf.rect(0, 0, 210, 297, 'F'); }
        pdf.addImage(lienzo.toDataURL('image/jpeg', 0.92), 'JPEG', (210 - ancho) / 2, 0, ancho, lienzo.height * ancho / lienzo.width);
        primera = false;
      } else {
        for (let y = 0; y < lienzo.height - 4; y += altoA4) {
          const alto = Math.min(altoA4, lienzo.height - y);
          const parte = document.createElement('canvas');
          parte.width = lienzo.width; parte.height = alto;
          parte.getContext('2d').drawImage(lienzo, 0, y, lienzo.width, alto, 0, 0, lienzo.width, alto);
          if (!primera) pdf.addPage();
          pdf.addImage(parte.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, alto * 210 / lienzo.width);
          primera = false;
        }
      }
    }
    return new File([pdf.output('blob')], nombrePdf(p), { type: 'application/pdf' });
  } finally {
    fuera.remove();
  }
}

function descargar(archivo) {
  const url = URL.createObjectURL(archivo);
  const a = el('a', { href: url, download: archivo.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// Devuelve true si el archivo se compartió o se descargó; false si el celular pide otro toque.
// El navegador de Samsung dice que puede compartir PDF, pero el menú nunca aparece: ahí se baja directo.
const navegadorSamsung = () => /SamsungBrowser/i.test(navigator.userAgent);

export async function compartirODescargar(archivo) {
  if (navegadorSamsung()) {
    descargar(archivo);
    aviso('El PDF quedó en Descargas. Para mandarlo, en WhatsApp tocá el clip, Documento, y elegilo.', 9000);
    return true;
  }
  if (navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo], title: archivo.name.replace(/\.pdf$/, '') }); return true; } catch (e) {
      if (e.name === 'AbortError') return true;
      if (e.name === 'NotAllowedError') return false; // pasó mucho desde el toque: hace falta tocar de nuevo
    }
  }
  descargar(archivo);
  return true;
}

/* ---------- documento ---------- */
function verHojas(doc) {
  const caja = el('div', { class: 'vista-hojas' });
  const marcos = [...doc.querySelectorAll('.hoja')].map((hoja) => el('div', { class: 'vista-hoja' }, hoja));
  caja.append(...marcos);
  new ResizeObserver(() => {
    const escala = caja.clientWidth / 794;
    if (!escala) return;
    marcos.forEach((m) => { const h = m.firstChild; h.style.transform = `scale(${escala})`; m.style.height = `${h.offsetHeight * escala}px`; });
  }).observe(caja);
  return caja;
}

async function dialogoConfirmar(p) {
  const eventos = await api('/eventos');
  // Un día que es parte de otro evento no se puede enganchar: el monto va en el día principal.
  const libres = eventos.filter((e) => !e.presupuesto && !e.edelweiss && e.estado !== 'Cancelado' && (!e.dias || e.dias.principalId === e.id));
  const nombre = 'evento-destino';
  const opcion = (valor, titulo, detalle, marcado, deshabilitado) => el('label', { class: 'opcion-evento', style: deshabilitado ? 'opacity: .5' : null },
    el('input', { type: 'radio', name: nombre, value: valor, checked: marcado, disabled: deshabilitado }),
    el('span', {}, titulo, detalle ? el('small', {}, detalle) : null));
  const mismoDia = libres.find((e) => e.fecha === p.fechaEvento);
  const error = el('p', { class: 'error', role: 'alert' });
  const lista = el('div', { class: 'opciones-evento' },
    opcion('', 'Crear evento nuevo', p.fechaEvento ? `${etiquetaDia(p.fechaEvento)}, con los datos del presupuesto` : 'Falta la fecha del evento: cargala en Editar', !mismoDia && !!p.fechaEvento, !p.fechaEvento),
    libres.map((e) => opcion(String(e.id), `${etiquetaDia(e.fecha)}, ${e.tipo}`, [e.cliente, e.lugar].filter(Boolean).join(', ') || null, mismoDia?.id === e.id, false)));
  const aceptar = el('button', { class: 'boton primario chico', onclick: async () => {
    const elegido = lista.querySelector(`input[name="${nombre}"]:checked`);
    if (!elegido) { error.textContent = 'Elegí un evento o creá uno nuevo.'; return; }
    aceptar.disabled = true;
    try {
      await api(`/presupuestos/${p.id}/confirmar`, { metodo: 'POST', cuerpo: { evento_id: elegido.value ? Number(elegido.value) : null } });
      cerrarDialogo();
      aviso(`Presupuesto confirmado. El evento quedó en la agenda con ${pesos(p.total)}.`, 6000);
      ir(`#/presupuesto/${p.id}`);
    } catch (e) { error.textContent = e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.'; aceptar.disabled = false; }
  } }, 'Confirmar');
  abrirDialogo(
    el('h2', {}, 'Confirmar presupuesto'),
    el('p', {}, 'Elegí el evento de la agenda que corresponde a este presupuesto. El evento queda Confirmado y su monto pasa a ser el total del presupuesto.'),
    lista, error,
    el('div', { class: 'botones' }, el('button', { class: 'boton suave chico', onclick: cerrarDialogo }, 'Volver'), aceptar));
}

export async function vistaDocumentoPresupuesto(id) {
  const p = await api(`/presupuestos/${id}`);
  const num = numeroPresupuesto(p.numero);
  const faltan = [];
  if (!p.ajustes.contacto.matias && !p.ajustes.contacto.lucas) faltan.push('los teléfonos de contacto');
  if (p.llevaLamina && !p.ajustes.lamina.items.length) faltan.push('los formatos de la lámina');

  let archivo = null;
  const botonPdf = el('button', { class: 'boton primario ancho-total' }, icono('compartir'), 'Compartir PDF');
  botonPdf.addEventListener('click', async () => {
    botonPdf.disabled = true;
    try {
      if (!archivo) {
        botonPdf.lastChild.textContent = 'Armando el PDF…';
        archivo = await armarPdf(p);
      }
      const listo = await compartirODescargar(archivo);
      botonPdf.lastChild.textContent = listo ? 'Compartir PDF' : 'PDF listo: tocá para compartir';
    } catch (e) {
      aviso(e.message || 'No se pudo armar el PDF.');
      botonPdf.lastChild.textContent = 'Compartir PDF';
    }
    botonPdf.disabled = false;
  });

  const duplicar = async () => {
    try {
      const nuevo = await api(`/presupuestos/${p.id}/duplicar`, { metodo: 'POST' });
      aviso(`Copia guardada como ${numeroPresupuesto(nuevo.numero)}`);
      ir(`#/presupuesto/${nuevo.id}/editar`);
    } catch (e) { aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.'); }
  };
  const cancelar = async () => {
    const texto = p.eventoId ? 'El presupuesto queda Cancelado y también se cancela su evento en la agenda.' : 'El presupuesto queda Cancelado.';
    if (!(await confirmar('Cancelar presupuesto', texto, 'Cancelar presupuesto', true))) return;
    try { await api(`/presupuestos/${p.id}/cancelar`, { metodo: 'POST' }); aviso('Presupuesto cancelado'); ir(`#/presupuesto/${p.id}`); } catch (e) { aviso(e instanceof ErrorApi ? e.message : 'No hay conexión. Probá de nuevo.'); }
  };
  const confirmable = p.estado === 'Presupuestado';

  return el('section', { class: 'detalle' },
    el('a', { class: 'volver', href: '#/presupuestos' }, icono('atras'), 'Presupuestos'),
    el('h1', { style: 'font-size: 38px; margin-top: 8px' }, `Presupuesto ${num}`),
    el('div', { style: 'display: flex; gap: 14px; align-items: center; margin-top: 6px; flex-wrap: wrap' },
      el('span', { class: ESTADO_CLASE(p.estado), style: 'font-size: 15px' }, p.estado),
      el('span', { class: 'monto' }, pesos(p.total)),
      p.eventoId ? el('a', { href: `#/evento/${p.eventoId}`, style: 'font-size: 15px' }, 'Ver el evento') : null),
    faltan.length ? el('p', { class: 'advertencia', style: 'margin-top: 14px' }, `Faltan ${faltan.join(' y ')}. `, el('a', { href: '#/presupuestos/ajustes' }, 'Cargalos en Ajustes de presupuestos.')) : null,
    el('div', { class: 'botonera' },
      botonPdf,
      el('a', { class: 'boton borde chico', href: `#/presupuesto/${p.id}/editar` }, 'Editar'),
      el('button', { class: 'boton borde chico', onclick: duplicar }, 'Duplicar'),
      confirmable ? el('button', { class: 'boton suave chico', onclick: () => dialogoConfirmar(p).catch((e) => aviso(e.message)) }, 'Confirmar') : null,
      p.estado !== 'Cancelado' ? el('button', { class: 'boton peligro chico', onclick: cancelar }, 'Cancelar') : null),
    verHojas(armarDocumento(p)));
}

/* ---------- ajustes ---------- */
export async function vistaAjustesPresupuestos() {
  const a = await api('/ajustes/presupuestos');
  const error = el('p', { class: 'error', role: 'alert' });
  const campo = (etiqueta, control) => el('label', { class: 'campo' }, etiqueta, control);
  const entrada = (name, valor, extra = {}) => el('input', { name, value: valor ?? '', ...extra });
  const texto = (name, valor, placeholder) => el('textarea', { name, placeholder }, valor ?? '');
  const proximo = entrada('proximoNumero', String(a.proximoNumero), { inputmode: 'numeric' });
  const matias = entrada('matias', a.contacto.matias, { inputmode: 'tel', placeholder: '11 1234-5678' });
  const lucas = entrada('lucas', a.contacto.lucas, { inputmode: 'tel', placeholder: '11 1234-5678' });
  const insta = entrada('instagram', a.contacto.instagram, { placeholder: '@tesoroeventos' });
  const vigencia = texto('vigencia', a.condiciones.vigencia, 'Este presupuesto vale por 15 días.');
  const reserva = texto('reserva', a.condiciones.reserva, 'La fecha se reserva con una seña del…');
  const cancelacion = texto('cancelacion', a.condiciones.cancelacion, 'Si se cancela…');
  const formasPago = texto('formasPago', a.condiciones.formasPago, 'Efectivo o transferencia…');
  const vigenciaMuni = texto('vigenciaMuni', a.condicionesMuni.vigencia, 'Este presupuesto vale por 30 días.');
  const reservaMuni = texto('reservaMuni', a.condicionesMuni.reserva, 'Vacío si no se pide seña');
  const cancelacionMuni = texto('cancelacionMuni', a.condicionesMuni.cancelacion, '');
  const formasPagoMuni = texto('formasPagoMuni', a.condicionesMuni.formasPago, 'Pago a 30 días de presentada la factura…');
  const titulo = entrada('titulo', a.lamina.titulo);
  const items = el('textarea', { name: 'items', style: 'min-height: 160px', placeholder: 'Resolución: 1920 x 1080\nFormato: MP4 (H.264)\nEntregar: hasta 48 h antes del evento' }, a.lamina.items.join('\n'));

  const form = el('form', { class: 'formulario' });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    error.textContent = '';
    const n = Number(proximo.value);
    if (!Number.isInteger(n) || n < 1) { error.textContent = 'El próximo número tiene que ser un número entero, por ejemplo 160.'; return; }
    try {
      await api('/ajustes/presupuestos', { metodo: 'PUT', cuerpo: {
        proximoNumero: n,
        contacto: { matias: matias.value, lucas: lucas.value, instagram: insta.value },
        condiciones: { vigencia: vigencia.value, reserva: reserva.value, cancelacion: cancelacion.value, formasPago: formasPago.value },
        condicionesMuni: { vigencia: vigenciaMuni.value, reserva: reservaMuni.value, cancelacion: cancelacionMuni.value, formasPago: formasPagoMuni.value },
        lamina: { titulo: titulo.value, items: items.value.split('\n') },
      } });
      aviso('Ajustes guardados');
      ir('#/presupuestos');
    } catch (err) { error.textContent = err instanceof ErrorApi ? err.message : 'No hay conexión. Probá de nuevo.'; }
  });
  const subtitulo = (t) => el('h2', { class: 'seccion', style: 'font-size: 20px; margin: 10px 0 0' }, t);
  form.append(
    el('div', { class: 'barra' },
      el('a', { class: 'volver', href: '#/presupuestos', style: 'color: var(--niebla)' }, 'Cancelar'),
      el('h1', { style: 'font-size: 26px' }, 'Ajustes'),
      el('button', { class: 'boton primario chico', type: 'submit' }, 'Guardar')),
    campo('Próximo número', proximo),
    el('p', { class: 'nota' }, `El próximo presupuesto sale con el ${numeroPresupuesto(a.proximoNumero)}.`),
    subtitulo('Contacto (sale en todos)'),
    el('div', { class: 'fila-campos' }, campo('Teléfono de Matias', matias), campo('Teléfono de Lucas', lucas)),
    campo('Instagram', insta),
    subtitulo('Condiciones'),
    campo('Vigencia', vigencia), campo('Reserva', reserva), campo('Cancelación', cancelacion), campo('Formas de pago', formasPago),
    subtitulo('Condiciones para la municipalidad'),
    el('p', { class: 'nota' }, 'Salen en los presupuestos que tienen elegidas las condiciones de la municipalidad. Lo que quede vacío no sale.'),
    campo('Vigencia', vigenciaMuni), campo('Reserva', reservaMuni), campo('Cancelación', cancelacionMuni), campo('Formas de pago', formasPagoMuni),
    subtitulo('Lámina de la pantalla LED'),
    campo('Título', titulo),
    campo('Formatos, uno por renglón', items),
    el('p', { class: 'nota' }, 'Si un renglón tiene dos puntos, lo de antes sale como título: "Resolución: 1920 x 1080".'),
    error);
  return el('section', {}, form);
}

