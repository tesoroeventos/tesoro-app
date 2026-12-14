import test from 'node:test';
import assert from 'node:assert/strict';
import { hojaVacia, normalizarHoja, fechaDeDia, etiquetaCorta, quienesArman, diffHojas, pendientes } from '../public/hoja/comun.js';

test('hoja vacía trae reglas, checklist y cronograma por defecto', () => {
  const h = hojaVacia();
  assert.equal(h.reglas.length, 4); assert.equal(h.checklist.length, 7);
  assert.deepEqual(h.cronograma.map((c) => c.dia), [-1, -1, 0, 0]);
});
test('normalizar descarta claves de más y corrige tipos', () => {
  const h = normalizarHoja({ monto: 5, direccion: 7, cronograma: [{ dia: 9, texto: 'x' }], plano: { ancho: 'a', fondo: 'javascript:alert(1)' } });
  assert.equal('monto' in h, false); assert.equal(h.direccion, '7');
  assert.equal(h.cronograma[0].dia, 0); assert.equal(h.plano.fondo, null); assert.equal(h.plano.ancho, 15);
});
test('fechas del cronograma desde la del evento', () => {
  assert.equal(fechaDeDia('2027-03-01', -2), '2027-02-27');
  assert.equal(fechaDeDia('2026-12-31', 1), '2027-01-01');
  assert.equal(etiquetaCorta('2026-09-24'), 'Jue 24/09');
});
test('quiénes arman: personal en vivo más los de afuera, sin repetir', () => {
  const h = { ...hojaVacia(), armadoExtra: ['Javier', 'Nico'] };
  assert.deepEqual(quienesArman({ personal: [{ nombre: 'Nico' }, { nombre: 'Lean' }] }, h), ['Nico', 'Lean', 'Javier']);
});
test('diferencias: anota lo de la hoja y no lo del evento', () => {
  const a = hojaVacia();
  const b = { ...hojaVacia(), direccion: 'Ruta 9 km 80', armadoExtra: ['Javier'], cronograma: [{ dia: -2, hora: '09:00', texto: 'Carga en depósito', conf: false }] };
  const d = diffHojas(a, b, { luces: [], vehiculos: [] });
  assert.ok(d.includes('Dirección: sin definir → Ruta 9 km 80'));
  assert.ok(d.includes('Se suma al armado: Javier'));
  assert.ok(d.some((x) => x === 'Carga en depósito: Día antes sin hora → 2 días antes 09:00'));
  assert.deepEqual(diffHojas(a, structuredClone(a), { luces: [], vehiculos: [] }), []);
});
test('pendientes cuenta luces sin address', () => {
  const h = { ...hojaVacia(), estructuras: [{ id: 'e1', nombre: 'Truss', tipo: 'truss', largo: 6, aparejos: 2, fx: [{ id: 'f1', lib: 'l1', u: 1, a: null }, { id: 'f2', lib: 'l1', u: 1, a: 17 }] }] };
  assert.ok(pendientes(h, {}).includes('1 de 2 luces sin address'));
});
