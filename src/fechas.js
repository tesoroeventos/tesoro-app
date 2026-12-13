const ZONA = 'America/Argentina/Buenos_Aires';
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const FORMATO_AR = new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' });

const dos = (n) => String(n).padStart(2, '0');

function partes(fecha) {
  const [a, m, d] = fecha.split('-').map(Number);
  return { a, m, d };
}

// Día de la semana (0 = domingo) por la fórmula de Sakamoto, sin pasar por Date en UTC.
function diaSemana({ a, m, d }) {
  const t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4];
  const y = m < 3 ? a - 1 : a;
  return (y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) + t[m - 1] + d) % 7;
}

function diasDelMes(a, m) {
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

function sumarDias(fecha, n) {
  let { a, m, d } = partes(fecha);
  d += n;
  while (d > diasDelMes(a, m)) {
    d -= diasDelMes(a, m);
    m += 1;
    if (m > 12) { m = 1; a += 1; }
  }
  return `${a}-${dos(m)}-${dos(d)}`;
}

export function hoyAR(ahora = new Date()) {
  return FORMATO_AR.format(ahora);
}

export function domingoDeSemana(fecha) {
  const ds = diaSemana(partes(fecha));
  return sumarDias(fecha, ds === 0 ? 0 : 7 - ds);
}

export function etiquetaDia(fecha) {
  const p = partes(fecha);
  return `${DIAS[diaSemana(p)]} ${dos(p.d)}/${dos(p.m)}`;
}

export function esFechaValida(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const { a, m, d } = partes(fecha);
  return m >= 1 && m <= 12 && d >= 1 && d <= diasDelMes(a, m);
}
