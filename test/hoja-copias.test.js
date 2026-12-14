// Copias de la hoja para ver sin señal: pocas y livianas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guardarCopia, leerCopia, MAX_COPIAS } from '../public/hoja/copias.js';

function almacenFalso(limite = Infinity) {
  const m = new Map();
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => {
      const total = [...m].reduce((s, [kk, vv]) => s + (kk === k ? 0 : vv.length), 0) + String(v).length;
      if (total > limite) { const e = new Error('lleno'); e.name = 'QuotaExceededError'; throw e; }
      m.set(k, String(v));
    },
    removeItem: (k) => m.delete(k),
    claves: () => [...m.keys()],
  };
}
const datos = (id, foto = null) => ({ evento: { id }, hoja: { plano: { fondo: foto } } });

test('guarda pocas copias y descarta las más viejas', async () => {
  const a = almacenFalso();
  for (let id = 1; id <= MAX_COPIAS + 3; id++) { guardarCopia(a, id, datos(id)); await new Promise((r) => setTimeout(r, 2)); }
  const copias = a.claves().filter((k) => k.startsWith('hoja-lectura-'));
  assert.equal(copias.length, MAX_COPIAS);
  assert.equal(leerCopia(a, 1), null);
  assert.equal(leerCopia(a, MAX_COPIAS + 3).evento.id, MAX_COPIAS + 3);
});

test('si no entra con la foto, la guarda sin foto y no toca lo demás', () => {
  const a = almacenFalso(3000);
  a.setItem('agenda', 'x'.repeat(1000));
  guardarCopia(a, 7, datos(7, 'data:image/jpeg;base64,' + 'A'.repeat(5000)));
  assert.equal(leerCopia(a, 7).hoja.plano.fondo, null);
  assert.equal(a.getItem('agenda').length, 1000);
});
