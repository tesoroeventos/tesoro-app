import test from 'node:test';
import assert from 'node:assert/strict';
import { leerMonto, pesos } from '../public/montos.js';

test('leerMonto entiende los puntos de miles y el signo $', () => {
  assert.equal(leerMonto('30000'), 30000);
  assert.equal(leerMonto('30.000'), 30000);
  assert.equal(leerMonto('$ 1.250.000'), 1250000);
});

test('leerMonto ignora centavos en cero', () => {
  assert.equal(leerMonto('45.000,00'), 45000);
  assert.equal(leerMonto('45000,0'), 45000);
});

test('leerMonto rechaza centavos de verdad en vez de multiplicar por 100', () => {
  assert.ok(Number.isNaN(leerMonto('1500,50')));
  assert.ok(Number.isNaN(leerMonto('1500.5')));
  assert.ok(Number.isNaN(leerMonto('treinta')));
});

test('leerMonto vacío es null', () => {
  assert.equal(leerMonto(''), null);
  assert.equal(leerMonto('  '), null);
  assert.equal(leerMonto(null), null);
});

test('pesos usa puntos de miles', () => {
  assert.equal(pesos(1250000), '$ 1.250.000');
});
