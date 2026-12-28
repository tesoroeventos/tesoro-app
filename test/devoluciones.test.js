// A devolver a socios: lo que un socio pone de su bolsillo queda anotado hasta que se le devuelve.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  const persona = async (nombre, es_socio = 0) => (await ctx.adm('post', '/api/personas', { nombre, es_socio }).expect(201)).body.id;
  ctx.ids = { nico: await persona('Nico'), matias: await persona('Matias', 1), lucas: await persona('Lucas', 1) };
  ctx.general = (extra) => ctx.adm('post', '/api/finanzas/gastos-generales', { fecha: '2026-11-15', concepto: 'Monotributo', categoria: 'Impuestos', monto: 62400, pagado_por: ctx.ids.lucas, ...extra }).expect(201);
  return ctx;
}

test('un mes sin eventos: el reparto no se mezcla con la devolución', async () => {
  const { adm, general } = await preparar();
  await general();
  const r = (await adm('get', '/api/finanzas/resumen?mes=2026-11')).body;
  assert.equal(r.ganancia, -62400);
  assert.deepEqual(r.porSocio.map((s) => s.monto), [-31200, -31200]);
  const d = (await adm('get', '/api/finanzas/devoluciones').expect(200)).body;
  assert.deepEqual(d.map((x) => [x.nombre, x.total]), [['Lucas', 62400]]);
  assert.deepEqual(d[0].items.map((i) => [i.tipo, i.concepto, i.monto]), [['general', 'Monotributo', 62400]]);
});

test('un gasto de evento aprobado a nombre de un socio también se devuelve', async () => {
  const { adm, ids } = await preparar();
  const ev = (await adm('post', '/api/eventos', { fecha: '2026-11-07', estado: 'Confirmado', tipo: 'Casamiento', monto: 100000, personal: [] }).expect(201)).body.id;
  await adm('post', `/api/eventos/${ev}/gastos`, { persona_id: ids.matias, concepto: 'Nafta', monto: 10000 }).expect(201);
  const c = (await adm('get', `/api/finanzas/eventos/${ev}`)).body;
  assert.deepEqual(c.porSocio.map((s) => s.monto), [45000, 45000]);
  const d = (await adm('get', '/api/finanzas/devoluciones')).body;
  assert.deepEqual(d.map((x) => [x.nombre, x.total, x.items[0].evento]), [['Matias', 10000, 'Casamiento']]);
});

test('devuelto sale de la lista y no vuelve', async () => {
  const { adm, general, ids, db } = await preparar();
  await general();
  const otro = (await general({ concepto: 'Seguro', categoria: 'Seguros', monto: 1000, pagado_por: ids.matias })).body.id;
  assert.equal((await adm('post', `/api/finanzas/devoluciones/${ids.lucas}/devolver`).expect(200)).body.total, 62400);
  assert.deepEqual((await adm('get', '/api/finanzas/devoluciones')).body.map((x) => x.nombre), ['Matias']);
  // Editarlo sin cambiar quién pagó conserva la marca; cambiar quién pagó la saca
  const g = db.prepare("SELECT id FROM gastos_generales WHERE concepto = 'Monotributo'").get().id;
  const cuerpo = { fecha: '2026-11-15', concepto: 'Monotributo', categoria: 'Impuestos', monto: 62400, pagado_por: ids.lucas };
  await adm('put', `/api/finanzas/gastos-generales/${g}`, cuerpo).expect(204);
  assert.deepEqual((await adm('get', '/api/finanzas/devoluciones')).body.map((x) => x.nombre), ['Matias']);
  await adm('put', `/api/finanzas/gastos-generales/${g}`, { ...cuerpo, pagado_por: ids.matias }).expect(204);
  assert.deepEqual((await adm('get', '/api/finanzas/devoluciones')).body.map((x) => [x.nombre, x.total]), [['Matias', 63400]]);
  assert.ok(otro);
});

test('lo pagado por la caja no se devuelve', async () => {
  const { adm, general } = await preparar();
  await general({ pagado_por: null });
  assert.deepEqual((await adm('get', '/api/finanzas/devoluciones')).body, []);
});

test('antes de Finanzas desde no se devuelve', async () => {
  const { adm, general } = await preparar();
  await adm('put', '/api/ajustes/finanzas', { desde: '2026-12-01' }).expect(204);
  await general();
  assert.deepEqual((await adm('get', '/api/finanzas/devoluciones')).body, []);
});

test('la carga de finanzas 2026 entra como devuelta', async () => {
  const { adm } = await preparar();
  await adm('post', '/api/importar', { paquete: { version: 1, origen: 'finanzas-2026', finanzasDesde: '2026-01-01', eventos: [],
    gastosGenerales: [{ fecha: '2026-06-01', concepto: 'Cochera', categoria: 'Cochera', monto: 5000, pagadoPor: 'Lucas' }] } }).expect(200);
  assert.deepEqual((await adm('get', '/api/finanzas/devoluciones')).body, []);
});

test('solo socios', async () => {
  const { app, ids } = await preparar();
  const t = await tokenEquipo(app);
  await request(app).get('/api/finanzas/devoluciones').set({ Authorization: `Bearer ${t}` }).expect(403);
  await request(app).post(`/api/finanzas/devoluciones/${ids.lucas}/devolver`).set({ Authorization: `Bearer ${t}` }).expect(403);
});

test('si el socio deja de serlo, lo que puso sigue a devolver', async () => {
  const { adm, general, db, ids } = await preparar();
  await general();
  db.prepare('UPDATE personas SET es_socio = 0, activo = 0 WHERE id = ?').run(ids.lucas);
  assert.deepEqual((await adm('get', '/api/finanzas/devoluciones')).body.map((x) => [x.nombre, x.total]), [['Lucas', 62400]]);
});
