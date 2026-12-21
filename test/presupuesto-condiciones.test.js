// Condiciones para la municipalidad: un segundo juego en Ajustes y cada presupuesto elige cuál usa.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin } from './ayuda.js';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.crear = async (extra) => {
    const { id } = (await ctx.adm('post', '/api/presupuestos', { tipo: 'Fiesta', servicios: [{ descripcion: 'Sonido', monto: 1 }], ...extra }).expect(201)).body;
    return (await ctx.adm('get', `/api/presupuestos/${id}`)).body;
  };
  return ctx;
}

test('cliente municipalidad elige las de la muni', async () => {
  const { crear } = await preparar();
  assert.equal((await crear({ cliente: 'Municipalidad de Zárate' })).condiciones, 'municipalidad');
  assert.equal((await crear({ cliente: 'MUNICIPALIDAD' })).condiciones, 'municipalidad');
  assert.equal((await crear({ cliente: 'Club Náutico' })).condiciones, 'generales');
});

test('se puede elegir a mano', async () => {
  const { crear } = await preparar();
  assert.equal((await crear({ cliente: 'Municipalidad', condiciones: 'generales' })).condiciones, 'generales');
  assert.equal((await crear({ cliente: 'Escuela 5', condiciones: 'municipalidad' })).condiciones, 'municipalidad');
});

test('ajustes guardan las de la muni sin tocar las generales', async () => {
  const { adm } = await preparar();
  await adm('put', '/api/ajustes/presupuestos', { condiciones: { formasPago: 'Efectivo o transferencia' } }).expect(204);
  await adm('put', '/api/ajustes/presupuestos', { condicionesMuni: { formasPago: 'Pago a 30 días' } }).expect(204);
  const a = (await adm('get', '/api/ajustes/presupuestos')).body;
  assert.equal(a.condiciones.formasPago, 'Efectivo o transferencia');
  assert.deepEqual(a.condicionesMuni, { vigencia: '', reserva: '', cancelacion: '', formasPago: 'Pago a 30 días' });
});

test('duplicar copia la elección', async () => {
  const { adm, crear } = await preparar();
  const p = await crear({ cliente: 'Escuela 5', condiciones: 'municipalidad' });
  const { id } = (await adm('post', `/api/presupuestos/${p.id}/duplicar`).expect(201)).body;
  assert.equal((await adm('get', `/api/presupuestos/${id}`)).body.condiciones, 'municipalidad');
});

test('valor raro da 400', async () => {
  const { adm } = await preparar();
  const r = await adm('post', '/api/presupuestos', { tipo: 'Fiesta', condiciones: 'otras', servicios: [] }).expect(400);
  assert.equal(r.body.error, 'Las condiciones no son válidas');
});
