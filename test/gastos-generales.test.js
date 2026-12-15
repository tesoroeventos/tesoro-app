// Gastos generales del mes: monotributo, seguros, cocheras. No cuelgan de un evento.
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
  await ctx.adm('post', '/api/eventos', { fecha: '2026-11-10', estado: 'Confirmado', tipo: 'Casamiento', monto: 1000000, personal: [] }).expect(201);
  return ctx;
}

const gasto = (ids, cambio = {}) => ({ fecha: '2026-11-15', concepto: 'Monotributo', categoria: 'Impuestos', monto: 100000, pagado_por: ids.lucas, nota: null, ...cambio });

test('resta de la ganancia y del reparto', async () => {
  const { adm, ids } = await preparar();
  const { id } = (await adm('post', '/api/finanzas/gastos-generales', gasto(ids)).expect(201)).body;
  const r = (await adm('get', '/api/finanzas/resumen?mes=2026-11').expect(200)).body;
  assert.equal(r.gastosGenerales, 100000);
  assert.equal(r.ganancia, 900000);
  const por = Object.fromEntries(r.porSocio.map((s) => [s.nombre, s.monto]));
  assert.deepEqual(por, { Lucas: 550000, Matias: 450000 });
  const lista = (await adm('get', '/api/finanzas/gastos-generales?mes=2026-11').expect(200)).body;
  assert.deepEqual(lista, [{ id, fecha: '2026-11-15', concepto: 'Monotributo', categoria: 'Impuestos', monto: 100000, pagadoPor: { personaId: ids.lucas, nombre: 'Lucas' }, nota: null, deLaPlanilla: false }]);
  await adm('put', `/api/finanzas/gastos-generales/${id}`, gasto(ids, { monto: 50000, pagado_por: null })).expect(204);
  const r2 = (await adm('get', '/api/finanzas/resumen?mes=2026-11')).body;
  assert.equal(r2.ganancia, 950000);
  assert.deepEqual(r2.porSocio.map((s) => s.monto), [475000, 475000]);
  await adm('delete', `/api/finanzas/gastos-generales/${id}`).expect(204);
  assert.equal((await adm('get', '/api/finanzas/resumen?mes=2026-11')).body.gastosGenerales, 0);
  await adm('delete', `/api/finanzas/gastos-generales/${id}`).expect(404);
});

test('mes con gastos generales y sin eventos', async () => {
  const { adm, ids } = await preparar();
  await adm('post', '/api/finanzas/gastos-generales', gasto(ids, { fecha: '2026-10-05', pagado_por: null })).expect(201);
  const r = (await adm('get', '/api/finanzas/resumen?mes=2026-10')).body;
  assert.equal(r.ganancia, -100000);
  assert.deepEqual(r.porSocio.map((s) => s.monto), [-50000, -50000]);
});

test('fuera de finanzas desde no cuenta', async () => {
  const { adm, ids } = await preparar();
  await adm('put', '/api/ajustes/finanzas', { desde: '2026-11-20' }).expect(204);
  await adm('post', '/api/finanzas/gastos-generales', gasto(ids)).expect(201);
  const r = (await adm('get', '/api/finanzas/resumen?mes=2026-11')).body;
  assert.equal(r.gastosGenerales, 0);
  assert.deepEqual(r.porSocio.map((s) => s.monto), [0, 0]);
});

test('valida', async () => {
  const { adm, ids } = await preparar();
  await adm('post', '/api/finanzas/gastos-generales', gasto(ids, { categoria: 'Viajes' })).expect(400);
  await adm('post', '/api/finanzas/gastos-generales', gasto(ids, { pagado_por: ids.nico })).expect(400);
  await adm('post', '/api/finanzas/gastos-generales', gasto(ids, { monto: -5 })).expect(400);
  await adm('post', '/api/finanzas/gastos-generales', gasto(ids, { concepto: '  ' })).expect(400);
  await adm('post', '/api/finanzas/gastos-generales', gasto(ids, { fecha: '2026-02-30' })).expect(400);
  await adm('get', '/api/finanzas/gastos-generales?mes=nada').expect(400);
});

test('solo socios', async () => {
  const { app, ids } = await preparar();
  const t = await tokenEquipo(app);
  await request(app).get('/api/finanzas/gastos-generales?mes=2026-11').set({ Authorization: `Bearer ${t}` }).expect(403);
  await request(app).post('/api/finanzas/gastos-generales').set({ Authorization: `Bearer ${t}` }).send(gasto(ids)).expect(403);
});
