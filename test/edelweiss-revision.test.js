// Revisión final de Edelweiss: pasar a Edelweiss no puede dejar plata de Tesoro colgada.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';
import { abrirDb } from '../src/db.js';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.nico = (await ctx.adm('post', '/api/personas', { nombre: 'Nico' }).expect(201)).body.id;
  await ctx.adm('post', '/api/personas', { nombre: 'Matias', es_socio: 1 }).expect(201);
  await ctx.adm('post', '/api/personas', { nombre: 'Lucas', es_socio: 1 }).expect(201);
  ctx.base = { fecha: '2026-11-07', estado: 'Confirmado', tipo: 'Cumple de 15', lugar: 'Club', personal: [] };
  ctx.evento = async (extra) => (await ctx.adm('post', '/api/eventos', { ...ctx.base, ...extra }).expect(201)).body.id;
  ctx.aEdel = (id, extra) => ctx.adm('put', `/api/eventos/${id}`, { ...ctx.base, edelweiss: true, ...extra });
  return ctx;
}
const NO_PLATA = 'Este evento ya tiene plata de Tesoro (cobros, gastos o pagos): no puede pasar a Edelweiss';

test('con cobros, gastos o pagos no pasa a Edelweiss', async () => {
  const { app, adm, evento, aEdel, nico } = await preparar();
  const conCobro = await evento({ monto: 800000 });
  await adm('post', `/api/finanzas/eventos/${conCobro}/cobros`, { fecha: '2026-11-07', monto: 300000 }).expect(201);
  assert.equal((await aEdel(conCobro).expect(409)).body.error, NO_PLATA);
  const conGasto = await evento({ personal: [{ persona_id: nico }] });
  const t = await tokenEquipo(app);
  await request(app).post(`/api/eventos/${conGasto}/gastos`).set({ Authorization: `Bearer ${t}` }).send({ persona_id: nico, concepto: 'Nafta', monto: 1000 }).expect(201);
  await aEdel(conGasto, { personal: [{ persona_id: nico }] }).expect(409);
  const pagado = await evento({ personal: [{ persona_id: nico, monto: 50000 }] });
  await adm('post', `/api/finanzas/deudas/${nico}/pagar`).expect(200);
  await aEdel(pagado, { personal: [{ persona_id: nico }] }).expect(409);
  const limpio = await evento({ monto: 1000 });
  await aEdel(limpio).expect(204);
});

test('un día de un evento largo no pasa a Edelweiss', async () => {
  const { adm, aEdel, db } = await preparar();
  const p = (await adm('post', '/api/presupuestos', { tipo: 'Festival', fechas: ['2026-11-07', '2026-11-08'], servicios: [{ descripcion: 'Sonido', monto: 1 }] }).expect(201)).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
  const dia2 = db.prepare('SELECT id FROM eventos WHERE parte_de = ?').get(eventoId).id;
  assert.equal((await aEdel(dia2, { fecha: '2026-11-08' }).expect(409)).body.error, 'Este evento es parte de un evento de Tesoro de varios días: no puede ser de Edelweiss');
});

test('confirmar varios días no adopta un evento de Edelweiss', async () => {
  const { adm, evento, db } = await preparar();
  const edel = await evento({ fecha: '2026-11-08', tipo: 'Festival', lugar: 'Edelweiss' });
  const p = (await adm('post', '/api/presupuestos', { tipo: 'Festival', fechas: ['2026-11-07', '2026-11-08'], servicios: [{ descripcion: 'Sonido', monto: 1 }] }).expect(201)).body;
  await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200);
  assert.equal(db.prepare('SELECT parte_de FROM eventos WHERE id = ?').get(edel).parte_de, null);
  assert.equal(db.prepare("SELECT count(*) n FROM eventos WHERE fecha = '2026-11-08'").get().n, 2);
});

test('sin la casilla en el pedido se conserva lo guardado', async () => {
  const { adm, evento, db } = await preparar();
  const a = await evento({ lugar: 'Salón Edelweiss', edelweiss: false, monto: 800000 });
  await adm('put', `/api/eventos/${a}`, { ...(await preparar()).base, lugar: 'Salón Edelweiss', monto: 800000 }).expect(204);
  assert.deepEqual(db.prepare('SELECT edelweiss, monto FROM eventos WHERE id = ?').get(a), { edelweiss: 0, monto: 800000 });
  const b = await evento({ lugar: 'Salon Edelweis', edelweiss: true });
  await adm('put', `/api/eventos/${b}`, { fecha: '2026-11-07', estado: 'Confirmado', tipo: 'Cumple de 15', lugar: 'Salon Edelweis', personal: [] }).expect(204);
  assert.equal(db.prepare('SELECT edelweiss FROM eventos WHERE id = ?').get(b).edelweiss, 1);
});

test('en un evento de Edelweiss no se carga monto ni cobro, ni aparecen gastos para aprobar', async () => {
  const { adm, evento } = await preparar();
  const id = await evento({ lugar: 'Edelweiss' });
  const msg = 'Ese evento es del salón Edelweiss, no de Tesoro';
  assert.equal((await adm('put', `/api/finanzas/eventos/${id}/monto`, { monto: 123 }).expect(409)).body.error, msg);
  await adm('post', `/api/finanzas/eventos/${id}/cobros`, { fecha: '2026-11-07', monto: 1 }).expect(409);
  assert.equal((await adm('get', `/api/finanzas/eventos/${id}`).expect(200)).body.edelweiss, true);
  assert.deepEqual((await adm('get', '/api/finanzas/gastos-pendientes')).body, []);
});

test('la migración no marca eventos con presupuesto, de la historia ni de varios días', async () => {
  const archivo = join(mkdtempSync(join(tmpdir(), 'edel-')), 'base.db');
  let db = abrirDb(archivo);
  db.exec('ALTER TABLE eventos DROP COLUMN edelweiss');
  const ins = db.prepare("INSERT INTO eventos (fecha, estado, tipo, lugar, origen, parte_de, creado, actualizado) VALUES (?, 'Confirmado', ?, 'Salón Edelweiss', ?, ?, 'x', 'x')");
  const conPres = Number(ins.run('2026-10-01', 'Con presupuesto', null, null).lastInsertRowid);
  db.prepare("INSERT INTO presupuestos (numero, tipo, fecha_emision, estado, evento_id, creado, actualizado) VALUES (1, 'x', '2026-10-01', 'Confirmado', ?, 'x', 'x')").run(conPres);
  ins.run('2026-10-02', 'Historia', 'finanzas-2026', null);
  const principal = Number(ins.run('2026-10-03', 'Festival', null, null).lastInsertRowid);
  ins.run('2026-10-04', 'Festival día 2', null, principal);
  ins.run('2026-10-05', 'Cumple', null, null);
  db.pragma('user_version = 5');
  db.close();
  db = abrirDb(archivo);
  assert.deepEqual(db.prepare('SELECT tipo FROM eventos WHERE edelweiss = 1').all().map((e) => e.tipo), ['Cumple']);
  db.close();
});
