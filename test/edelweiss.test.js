// Eventos del salón Edelweiss: van en la agenda pero no tocan la plata de Tesoro.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';
import { abrirDb } from '../src/db.js';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.nico = (await ctx.adm('post', '/api/personas', { nombre: 'Nico' }).expect(201)).body.id;
  await ctx.adm('post', '/api/personas', { nombre: 'Matias', es_socio: 1 }).expect(201);
  await ctx.adm('post', '/api/personas', { nombre: 'Lucas', es_socio: 1 }).expect(201);
  ctx.evento = async (extra) => (await ctx.adm('post', '/api/eventos', { fecha: '2026-11-07', estado: 'Confirmado', tipo: 'Cumple de 15', personal: [{ persona_id: ctx.nico, monto: 50000 }], ...extra }).expect(201)).body.id;
  return ctx;
}

test('se marca solo por el lugar y se puede desmarcar', async () => {
  const { adm, evento } = await preparar();
  const a = await evento({ lugar: 'Salón EDELWEISS' });
  assert.equal((await adm('get', `/api/eventos/${a}`)).body.edelweiss, true);
  const b = await evento({ lugar: 'Edelweiss', edelweiss: false });
  assert.equal((await adm('get', `/api/eventos/${b}`)).body.edelweiss, false);
  const c = await evento({ lugar: 'Club', edelweiss: true, monto: 90000 });
  const ev = (await adm('get', `/api/eventos/${c}`)).body;
  assert.equal(ev.edelweiss, true);
  assert.equal(ev.monto, null);
});

test('no entra en finanzas', async () => {
  const { adm, evento } = await preparar();
  await evento({ lugar: 'Edelweiss' });
  await evento({ lugar: 'Club', tipo: 'Casamiento', monto: 500000, personal: [] });
  const r = (await adm('get', '/api/finanzas/resumen?mes=2026-11')).body;
  assert.equal(r.facturado, 500000);
  assert.equal(r.eventosSinMonto, 0);
  assert.equal(r.eventos, 1);
  assert.deepEqual((await adm('get', '/api/finanzas/deudas')).body, []);
  assert.deepEqual((await adm('get', '/api/finanzas/para-cargar')).body.map((x) => x.tipo), []);
  assert.deepEqual((await adm('get', '/api/finanzas/falta-cobrar')).body.map((x) => x.tipo), ['Casamiento']);
});

test('sin gastos ni presupuestos de Tesoro', async () => {
  const { app, adm, evento } = await preparar();
  const id = await evento({ lugar: 'Edelweiss' });
  const t = await tokenEquipo(app);
  const r = await request(app).post(`/api/eventos/${id}/gastos`).set({ Authorization: `Bearer ${t}` }).send({ concepto: 'Nafta', monto: 1000 }).expect(409);
  assert.equal(r.body.error, 'Edelweiss no es de Tesoro: los gastos de ese salón no van acá');
  const p = (await adm('post', '/api/presupuestos', { tipo: 'Cumple', servicios: [{ descripcion: 'DJ', monto: 1 }] }).expect(201)).body;
  const r2 = await adm('post', `/api/presupuestos/${p.id}/confirmar`, { evento_id: id }).expect(409);
  assert.equal(r2.body.error, 'Ese evento es del salón Edelweiss, no de Tesoro');
});

test('un evento con presupuesto no se puede pasar a Edelweiss', async () => {
  const { adm } = await preparar();
  const p = (await adm('post', '/api/presupuestos', { tipo: 'Cumple', fecha_evento: '2027-02-06', servicios: [{ descripcion: 'DJ', monto: 1 }] }).expect(201)).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
  const r = await adm('put', `/api/eventos/${eventoId}`, { fecha: '2027-02-06', estado: 'Confirmado', tipo: 'Cumple', edelweiss: true, personal: [] }).expect(409);
  assert.equal(r.body.error, 'Este evento tiene un presupuesto de Tesoro: no puede ser de Edelweiss');
});

test('el equipo ve la marca', async () => {
  const { app, evento } = await preparar();
  const id = await evento({ lugar: 'Edelweiss' });
  const t = await tokenEquipo(app);
  const ev = (await request(app).get(`/api/eventos/${id}`).set({ Authorization: `Bearer ${t}` }).expect(200)).body;
  assert.equal(ev.edelweiss, true);
});

test('la migración marca los eventos viejos', () => {
  const dir = mkdtempSync(join(tmpdir(), 'edel-'));
  const archivo = join(dir, 'base.db');
  let db = abrirDb(archivo);
  db.exec('ALTER TABLE eventos DROP COLUMN edelweiss');
  db.prepare("INSERT INTO eventos (fecha, estado, tipo, lugar, creado, actualizado) VALUES ('2026-12-19', 'Confirmado', 'Cumple 15', 'Salón Edelweiss', 'x', 'x'), ('2026-12-20', 'Confirmado', 'Boda', 'Club', 'x', 'x')").run();
  db.pragma('user_version = 5');
  db.close();
  db = abrirDb(archivo);
  assert.deepEqual(db.prepare('SELECT edelweiss FROM eventos ORDER BY fecha').all().map((e) => e.edelweiss), [1, 0]);
  db.close();
});

test('la carga de la agenda marca Edelweiss por el lugar', async () => {
  const { adm, db } = await preparar();
  await adm('post', '/api/importar', { paquete: { version: 1, origen: 'agenda-2026', gastosGenerales: [],
    eventos: [{ fecha: '2026-12-19', estado: 'Confirmado', tipo: 'Cumple 15', lugar: 'Edelweiss', personal: [], cobros: [], gastos: [] }] } }).expect(200);
  assert.equal(db.prepare("SELECT edelweiss FROM eventos WHERE tipo = 'Cumple 15'").get().edelweiss, 1);
});
