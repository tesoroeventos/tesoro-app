import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin } from './ayuda.js';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.auth = { Authorization: `Bearer ${t}` };
  ctx.req = (m, url, body) => request(ctx.app)[m](url).set(ctx.auth).send(body);
  ctx.crear = async (extra = {}) => (await ctx.req('post', '/api/presupuestos', {
    tipo: 'Casamiento', cliente: 'Lucía', lugar: 'Salón Edelweiss', fecha_evento: '2027-03-20',
    servicios: [{ descripcion: 'Sonido', monto: 600000 }, { descripcion: 'Pantalla LED', monto: 300000 }], descuento: 50000, ...extra,
  }).expect(201)).body;
  ctx.evento = (body = {}) => ctx.req('post', '/api/eventos', { fecha: '2027-03-20', estado: 'Pendiente', tipo: 'Casamiento', personal: [], ...body });
  return ctx;
}

test('confirmar sin evento crea uno con los datos y el monto', async () => {
  const { req, crear } = await preparar();
  const p = await crear();
  const { eventoId } = (await req('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
  const ev = (await req('get', `/api/eventos/${eventoId}`).expect(200)).body;
  assert.deepEqual([ev.fecha, ev.estado, ev.tipo, ev.cliente, ev.lugar, ev.servicio, ev.monto], ['2027-03-20', 'Confirmado', 'Casamiento', 'Lucía', 'Salón Edelweiss', 'Sonido, Pantalla LED', 850000]);
  assert.deepEqual(ev.presupuesto, { id: p.id, numero: p.numero });
  const pr = (await req('get', `/api/presupuestos/${p.id}`)).body;
  assert.equal(pr.estado, 'Confirmado');
  assert.equal(pr.eventoId, eventoId);
});

test('confirmar a un evento existente le pone el monto y lo confirma', async () => {
  const { req, crear, evento } = await preparar();
  const ev = (await evento({ monto: 1 })).body.id;
  const p = await crear();
  await req('post', `/api/presupuestos/${p.id}/confirmar`, { evento_id: ev }).expect(200);
  const e = (await req('get', `/api/eventos/${ev}`)).body;
  assert.equal(e.monto, 850000);
  assert.equal(e.estado, 'Confirmado');
});

test('no se enganchan dos presupuestos al mismo evento; sin fecha da 400', async () => {
  const { req, crear, evento } = await preparar();
  const ev = (await evento()).body.id;
  const a = await crear(); const b = await crear();
  await req('post', `/api/presupuestos/${a.id}/confirmar`, { evento_id: ev }).expect(200);
  await req('post', `/api/presupuestos/${b.id}/confirmar`, { evento_id: ev }).expect(409);
  const c = await crear({ fecha_evento: null });
  await req('post', `/api/presupuestos/${c.id}/confirmar`, {}).expect(400);
});

test('editar el presupuesto cambia el monto del evento', async () => {
  const { req, crear } = await preparar();
  const p = await crear();
  const { eventoId } = (await req('post', `/api/presupuestos/${p.id}/confirmar`, {})).body;
  await req('put', `/api/presupuestos/${p.id}`, { tipo: 'Casamiento', fecha_evento: '2027-03-20', servicios: [{ descripcion: 'Sonido', monto: 700000 }] }).expect(204);
  assert.equal((await req('get', `/api/eventos/${eventoId}`)).body.monto, 700000);
});

test('cancelar el presupuesto cancela el evento y al revés', async () => {
  const { req, crear } = await preparar();
  const p = await crear();
  const { eventoId } = (await req('post', `/api/presupuestos/${p.id}/confirmar`, {})).body;
  await req('post', `/api/presupuestos/${p.id}/cancelar`).expect(200);
  assert.equal((await req('get', `/api/eventos/${eventoId}`)).body.estado, 'Cancelado');
  const q = await crear();
  const { eventoId: e2 } = (await req('post', `/api/presupuestos/${q.id}/confirmar`, {})).body;
  await req('put', `/api/eventos/${e2}`, { fecha: '2027-03-20', estado: 'Cancelado', tipo: 'Casamiento', personal: [] }).expect(204);
  assert.equal((await req('get', `/api/presupuestos/${q.id}`)).body.estado, 'Cancelado');
});

test('Señado y Cobrado según cobros', async () => {
  const { req, crear } = await preparar();
  const p = await crear();
  const { eventoId } = (await req('post', `/api/presupuestos/${p.id}/confirmar`, {})).body;
  await req('post', `/api/finanzas/eventos/${eventoId}/cobros`, { fecha: '2026-12-20', monto: 250000 }).expect(201);
  assert.equal((await req('get', `/api/presupuestos/${p.id}`)).body.estado, 'Señado');
  await req('post', `/api/finanzas/eventos/${eventoId}/cobros`, { fecha: '2027-03-20', monto: 600000 }).expect(201);
  assert.equal((await req('get', '/api/presupuestos')).body[0].estado, 'Cobrado');
});

test('el monto a mano se rechaza si hay presupuesto; editar el evento no lo pisa', async () => {
  const { req, crear } = await preparar();
  const p = await crear();
  const { eventoId } = (await req('post', `/api/presupuestos/${p.id}/confirmar`, {})).body;
  const r = await req('put', `/api/finanzas/eventos/${eventoId}/monto`, { monto: 5 }).expect(409);
  assert.equal(r.body.error, 'El monto lo pone el presupuesto');
  await req('put', `/api/eventos/${eventoId}`, { fecha: '2027-03-20', estado: 'Confirmado', tipo: 'Casamiento', monto: 5, personal: [] }).expect(204);
  assert.equal((await req('get', `/api/eventos/${eventoId}`)).body.monto, 850000);
  assert.equal((await req('get', `/api/finanzas/eventos/${eventoId}`)).body.presupuesto.numero, p.numero);
});
