import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirDb } from '../src/db.js';

test('abrirDb crea las tablas y rechaza un estado inválido', () => {
  const db = abrirDb(':memory:');
  assert.throws(() => db.prepare(`INSERT INTO eventos (fecha, estado, tipo, creado, actualizado)
    VALUES ('2027-01-15','Raro','Casamiento','x','x')`).run());
  db.prepare(`INSERT INTO eventos (fecha, estado, tipo, creado, actualizado)
    VALUES ('2027-01-15','Confirmado','Casamiento','x','x')`).run();
  assert.equal(db.prepare('SELECT count(*) n FROM eventos').get().n, 1);
});

test('abrirDb activa claves foráneas', () => {
  const db = abrirDb(':memory:');
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
});
