import test from 'node:test';
import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirDb } from '../src/db.js';

function baseVieja() {
  const ruta = join(mkdtempSync(join(tmpdir(), 'mig-')), 'vieja.db');
  const db = new Database(ruta);
  db.exec(`CREATE TABLE personas (id INTEGER PRIMARY KEY, nombre TEXT UNIQUE NOT NULL, telefono TEXT, tarifa INTEGER NOT NULL DEFAULT 0, activo INTEGER NOT NULL DEFAULT 1, es_socio INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE eventos (id INTEGER PRIMARY KEY, fecha TEXT NOT NULL, estado TEXT NOT NULL, tipo TEXT NOT NULL, cliente TEXT, lugar TEXT, servicio TEXT, vehiculo TEXT, observaciones TEXT, monto INTEGER, rider_archivo TEXT, rider_nombre TEXT, creado TEXT NOT NULL, actualizado TEXT NOT NULL);
    CREATE TABLE asignaciones (evento_id INTEGER REFERENCES eventos(id) ON DELETE CASCADE, persona_id INTEGER REFERENCES personas(id), monto INTEGER NOT NULL, PRIMARY KEY(evento_id, persona_id));
    INSERT INTO personas (id, nombre, es_socio) VALUES (1, 'Nico', 0), (2, 'Lean', 0), (3, 'Matias', 1);
    INSERT INTO eventos (id, fecha, estado, tipo, creado, actualizado) VALUES (1, '2027-01-15', 'Confirmado', 'Casamiento', 'x', 'x');
    INSERT INTO asignaciones VALUES (1, 1, 0), (1, 2, 45000), (1, 3, 0);`);
  db.close();
  return ruta;
}

test('una base de versión 0 migra: montos 0 y de socios pasan a NULL, el resto se conserva', () => {
  const db = abrirDb(baseVieja());
  const filas = db.prepare('SELECT persona_id, monto, pagado_en FROM asignaciones ORDER BY persona_id').all();
  assert.deepEqual(filas, [{ persona_id: 1, monto: null, pagado_en: null }, { persona_id: 2, monto: 45000, pagado_en: null }, { persona_id: 3, monto: null, pagado_en: null }]);
  assert.equal(db.pragma('user_version', { simple: true }), 10);
});

test('migrar dos veces no rompe', () => {
  const ruta = baseVieja();
  abrirDb(ruta).close();
  const db = abrirDb(ruta);
  assert.equal(db.prepare('SELECT count(*) n FROM asignaciones').get().n, 3);
  db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto) VALUES (1, 1, NULL) ON CONFLICT DO NOTHING').run();
});

test('una base nueva arranca en la última versión y acepta monto NULL', () => {
  const db = abrirDb(':memory:');
  assert.equal(db.pragma('user_version', { simple: true }), 10);
  db.exec("INSERT INTO personas (nombre) VALUES ('Nico'); INSERT INTO eventos (fecha, estado, tipo, creado, actualizado) VALUES ('2027-01-15','Confirmado','X','x','x'); INSERT INTO asignaciones (evento_id, persona_id, monto) VALUES (1, 1, NULL);");
});
