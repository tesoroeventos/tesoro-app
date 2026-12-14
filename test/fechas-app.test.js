import test from 'node:test';
import assert from 'node:assert/strict';
import { etiquetaDia, hoyTexto, estaVencida } from '../public/fechas-app.js';

test('estaVencida: hoy no, ayer sí, hecha no, sin fecha no', () => {
  const hoy = '2026-12-14';
  assert.equal(estaVencida({ estado: 'Pendiente', para: '2026-12-14' }, hoy), false);
  assert.equal(estaVencida({ estado: 'Pendiente', para: '2026-12-13' }, hoy), true);
  assert.equal(estaVencida({ estado: 'Hecha', para: '2026-12-13' }, hoy), false);
  assert.equal(estaVencida({ estado: 'Pendiente', para: null }, hoy), false);
});

test('etiquetaDia y hoyTexto', () => {
  assert.equal(etiquetaDia('2026-12-18'), 'Viernes 18/12');
  assert.equal(hoyTexto(new Date(2026, 11, 14, 23, 30)), '2026-12-14');
});
