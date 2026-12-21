// Servicios con detalle: los renglones sin precio van debajo del título.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin } from './ayuda.js';

const SERVICIO = { descripcion: 'Sonido e iluminación', monto: 3000000, detalle: ['Line Array 4 x lado + Subs', 'Par leds'] };

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.crear = async (servicios = [SERVICIO], extra = {}) => (await ctx.adm('post', '/api/presupuestos', { tipo: 'Fiesta', fecha_evento: '2027-02-06', servicios, ...extra }).expect(201)).body.id;
  ctx.leer = async (id) => (await ctx.adm('get', `/api/presupuestos/${id}`).expect(200)).body;
  return ctx;
}

test('guarda y devuelve el detalle', async () => {
  const { crear, leer } = await preparar();
  const p = await leer(await crear());
  assert.deepEqual(p.servicios, [SERVICIO]);
  assert.equal(p.total, 3000000);
});

test('sin detalle devuelve lista vacía', async () => {
  const { crear, leer } = await preparar();
  assert.deepEqual((await leer(await crear([{ descripcion: 'DJ', monto: 100 }]))).servicios, [{ descripcion: 'DJ', monto: 100, detalle: [] }]);
});

test('detalle mal formado da 400', async () => {
  const { adm, crear, leer } = await preparar();
  const r = await adm('post', '/api/presupuestos', { tipo: 'Fiesta', servicios: [{ descripcion: 'Sonido', monto: 1, detalle: 'no es lista' }] }).expect(400);
  assert.equal(r.body.error, 'El detalle de "Sonido" no es válido');
  await adm('post', '/api/presupuestos', { tipo: 'Fiesta', servicios: [{ descripcion: 'Sonido', monto: 1, detalle: [3] }] }).expect(400);
  const p = await leer(await crear([{ descripcion: 'Sonido', monto: 1, detalle: ['  Consola ', '', '   '] }]));
  assert.deepEqual(p.servicios[0].detalle, ['Consola']);
});

test('duplicar copia el detalle', async () => {
  const { adm, crear, leer } = await preparar();
  const id = await crear();
  const nuevo = (await adm('post', `/api/presupuestos/${id}/duplicar`).expect(201)).body.id;
  assert.deepEqual((await leer(nuevo)).servicios, [SERVICIO]);
});

test('confirmar usa solo los títulos', async () => {
  const { adm, crear, db } = await preparar();
  const id = await crear([SERVICIO, { descripcion: 'DJ', monto: 1 }]);
  const { eventoId } = (await adm('post', `/api/presupuestos/${id}/confirmar`, {}).expect(200)).body;
  assert.equal(db.prepare('SELECT servicio FROM eventos WHERE id = ?').get(eventoId).servicio, 'Sonido e iluminación, DJ');
});

test('la lámina mira solo los títulos', async () => {
  const { crear, leer } = await preparar();
  const p = await leer(await crear([{ descripcion: 'Sonido', monto: 1, detalle: ['Pantalla de monitoreo'] }]));
  assert.equal(p.llevaLamina, false);
});

test('un cliente viejo que no manda detalle no lo borra', async () => {
  const { adm, crear, leer } = await preparar();
  const id = await crear([SERVICIO, { descripcion: 'DJ', monto: 1, detalle: ['Cabina'] }]);
  await adm('put', `/api/presupuestos/${id}`, { tipo: 'Fiesta', fecha_evento: '2027-02-06', servicios: [{ descripcion: 'Sonido e iluminación', monto: 3000000 }, { descripcion: 'DJ', monto: 2 }] }).expect(204);
  assert.deepEqual((await leer(id)).servicios.map((s) => s.detalle), [SERVICIO.detalle, ['Cabina']]);
  await adm('put', `/api/presupuestos/${id}`, { tipo: 'Fiesta', fecha_evento: '2027-02-06', servicios: [{ descripcion: 'Sonido e iluminación', monto: 3000000, detalle: [] }] }).expect(204);
  assert.deepEqual((await leer(id)).servicios.map((s) => s.detalle), [[]]);
});
