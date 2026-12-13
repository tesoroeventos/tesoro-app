import test from 'node:test';
import assert from 'node:assert/strict';
import { hoyAR, domingoDeSemana, etiquetaDia } from '../src/fechas.js';

test('hoyAR usa la hora argentina aunque el servidor esté en UTC', () => {
  assert.equal(hoyAR(new Date('2027-01-11T01:30:00Z')), '2027-01-10');
  assert.equal(hoyAR(new Date('2027-01-11T03:00:00Z')), '2027-01-11');
});

test('domingoDeSemana', () => {
  assert.equal(domingoDeSemana('2027-01-11'), '2027-01-17');
  assert.equal(domingoDeSemana('2027-01-17'), '2027-01-17');
  assert.equal(domingoDeSemana('2027-12-29'), '2028-01-02');
});

test('etiquetaDia', () => {
  assert.equal(etiquetaDia('2027-01-15'), 'Viernes 15/01');
  assert.equal(etiquetaDia('2027-01-16'), 'Sábado 16/01');
});
