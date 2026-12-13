// Montos en pesos enteros, sin centavos.

// '$ 1.250.000' -> 1250000; '45.000,00' -> 45000; '' -> null; con centavos o texto -> NaN.
export function leerMonto(texto) {
  let t = String(texto ?? '').replace(/[$\s]/g, '');
  if (t === '') return null;
  t = t.replace(/[.,]0{1,2}$/, '');
  if (/[.,]\d{1,2}$/.test(t)) return NaN;
  t = t.replace(/[.,]/g, '');
  return /^\d+$/.test(t) ? Number(t) : NaN;
}

export function pesos(n) {
  return `$ ${String(Math.trunc(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}
