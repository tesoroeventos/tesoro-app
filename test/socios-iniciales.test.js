import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirDb } from '../src/db.js';
import { crearSesion, leerSesion, verificarSecreto } from '../src/auth.js';
import { cargarSociosDesdeEntorno } from '../src/socios-iniciales.js';

const silencio = { info() {}, warn() {} };
const hashDe = (db, u) => db.prepare('SELECT clave_hash FROM admins WHERE usuario = ?').get(u)?.clave_hash;

test('crea a Matias y a Lucas desde CLAVE_MATIAS y CLAVE_LUCAS', async () => {
  const db = abrirDb(':memory:');
  await cargarSociosDesdeEntorno(db, { CLAVE_MATIAS: 'clave-matias-1', CLAVE_LUCAS: 'clave-lucas-1' }, silencio);
  assert.ok(await verificarSecreto('clave-matias-1', hashDe(db, 'matias')));
  assert.ok(await verificarSecreto('clave-lucas-1', hashDe(db, 'lucas')));
  assert.equal(db.prepare("SELECT nombre FROM admins WHERE usuario = 'lucas'").get().nombre, 'Lucas');
});

test('si la clave no cambió, un reinicio no cierra las sesiones', async () => {
  const db = abrirDb(':memory:');
  await cargarSociosDesdeEntorno(db, { CLAVE_MATIAS: 'clave-matias-1' }, silencio);
  const id = db.prepare("SELECT id FROM admins WHERE usuario = 'matias'").get().id;
  const token = crearSesion(db, 'admin', id);
  await cargarSociosDesdeEntorno(db, { CLAVE_MATIAS: 'clave-matias-1' }, silencio);
  assert.ok(leerSesion(db, token));
});

test('si cambian la clave en Variables, se actualiza y se cierran las sesiones', async () => {
  const db = abrirDb(':memory:');
  await cargarSociosDesdeEntorno(db, { CLAVE_MATIAS: 'clave-matias-1' }, silencio);
  const id = db.prepare("SELECT id FROM admins WHERE usuario = 'matias'").get().id;
  const token = crearSesion(db, 'admin', id);
  await cargarSociosDesdeEntorno(db, { CLAVE_MATIAS: 'clave-matias-2' }, silencio);
  assert.ok(await verificarSecreto('clave-matias-2', hashDe(db, 'matias')));
  assert.equal(leerSesion(db, token), null);
});

test('una clave de menos de 8 caracteres se ignora con aviso', async () => {
  const db = abrirDb(':memory:');
  const avisos = [];
  await cargarSociosDesdeEntorno(db, { CLAVE_LUCAS: 'corta' }, { info() {}, warn: (m) => avisos.push(m) });
  assert.equal(hashDe(db, 'lucas'), undefined);
  assert.ok(avisos.some((m) => m.includes('CLAVE_LUCAS')));
});
