// Fechas del lado del celular. Siempre 'yyyy-mm-dd' armado a mano, nunca toISOString (corre un día por UTC).
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const dos = (n) => String(n).padStart(2, '0');

export function fechaLocal(texto) {
  const [a, m, d] = texto.split('-').map(Number);
  return new Date(a, m - 1, d);
}

export function etiquetaDia(texto) {
  const f = fechaLocal(texto);
  return `${DIAS[f.getDay()]} ${dos(f.getDate())}/${dos(f.getMonth() + 1)}`;
}

export function hoyTexto(ahora = new Date()) {
  return `${ahora.getFullYear()}-${dos(ahora.getMonth() + 1)}-${dos(ahora.getDate())}`;
}

export function estaVencida(novedad, hoy) {
  return novedad.estado === 'Pendiente' && !!novedad.para && novedad.para < hoy;
}
