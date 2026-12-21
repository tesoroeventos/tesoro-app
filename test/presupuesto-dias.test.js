// Presupuestos de varios días: un evento por día al confirmar.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const DIAS = ['2027-01-11', '2027-01-09', '2027-01-10', '2027-01-09'];

async function preparar() {
  const ctx = appDePrueba();
  ctx.tAd = await tokenAdmin(ctx.app);
  ctx.tEq = await tokenEquipo(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set(auth(ctx.tAd)).send(b);
  ctx.cuerpo = (extra = {}) => ({ tipo: 'Festival del Río', cliente: 'Club Náutico', lugar: 'Costanera', fechas: DIAS, fecha_emision: '2026-12-21',
    servicios: [{ descripcion: 'Sonido', monto: 900000 }], ...extra });
  ctx.crear = (extra) => ctx.adm('post', '/api/presupuestos', ctx.cuerpo(extra));
  ctx.leer = async (r) => (await ctx.adm('get', `/api/presupuestos/${(await r.expect(201)).body.id}`).expect(200)).body;
  ctx.eventos = () => ctx.db.prepare('SELECT * FROM eventos ORDER BY fecha, id').all();
  return ctx;
}

test('guarda las fechas ordenadas y sin repetir', async () => {
  const { crear, leer } = await preparar();
  const p = await leer(crear());
  assert.deepEqual(p.fechas, ['2027-01-09', '2027-01-10', '2027-01-11']);
  assert.equal(p.fechaEvento, '2027-01-09');
  const r = await crear({ fechas: ['2027-01-09', '2027-02-30'] }).expect(400);
  assert.equal(r.body.error, 'Hay una fecha que no es válida');
});

test('sin fechas usa fecha_evento', async () => {
  const { crear, leer } = await preparar();
  assert.deepEqual((await leer(crear({ fechas: undefined, fecha_evento: '2027-03-20' }))).fechas, ['2027-03-20']);
  assert.deepEqual((await leer(crear({ fechas: undefined }))).fechas, []);
});

test('confirmar crea un evento por día', async () => {
  const { app, tEq, adm, crear, eventos } = await preparar();
  const p = (await crear()).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
  const ev = eventos();
  assert.deepEqual(ev.map((e) => [e.fecha, e.estado, e.monto, e.parte_de]), [
    ['2027-01-09', 'Confirmado', 900000, null], ['2027-01-10', 'Confirmado', null, eventoId], ['2027-01-11', 'Confirmado', null, eventoId]]);
  assert.equal(ev[0].id, eventoId);
  const dia2 = (await request(app).get(`/api/eventos/${ev[1].id}`).set(auth(tEq)).expect(200)).body;
  assert.deepEqual(dia2.dias, { numero: 2, total: 3, principalId: eventoId });
  assert.equal(dia2.monto, undefined);
  assert.equal(dia2.tipo, 'Festival del Río');
});

test('volver a confirmar agrega solo el día nuevo', async () => {
  const { adm, crear, eventos } = await preparar();
  const p = (await crear()).body;
  await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200);
  await adm('put', `/api/presupuestos/${p.id}`, { ...(await preparar()).cuerpo({ fechas: [...DIAS, '2027-01-12'] }) }).expect(204);
  await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200);
  assert.deepEqual(eventos().map((e) => e.fecha), ['2027-01-09', '2027-01-10', '2027-01-11', '2027-01-12']);
});

test('enganchar a un evento existente', async () => {
  const { adm, crear, eventos } = await preparar();
  const existente = (await adm('post', '/api/eventos', { fecha: '2027-01-10', estado: 'Pendiente', tipo: 'Festival', personal: [] }).expect(201)).body.id;
  const p = (await crear()).body;
  await adm('post', `/api/presupuestos/${p.id}/confirmar`, { evento_id: existente }).expect(200);
  const ev = eventos();
  assert.deepEqual(ev.map((e) => [e.fecha, e.monto, e.parte_de]), [['2027-01-09', null, existente], ['2027-01-10', 900000, null], ['2027-01-11', null, existente]]);
  const d1 = (await adm('get', `/api/eventos/${ev[0].id}`)).body.dias;
  assert.deepEqual(d1, { numero: 1, total: 3, principalId: existente });
});

test('cancelar cancela todos los días', async () => {
  const { adm, crear, eventos } = await preparar();
  const p = (await crear()).body;
  await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200);
  await adm('post', `/api/presupuestos/${p.id}/cancelar`).expect(200);
  assert.deepEqual(eventos().map((e) => e.estado), ['Cancelado', 'Cancelado', 'Cancelado']);
});

test('si desaparece el principal los días quedan sueltos', async () => {
  const { adm, crear, eventos, db } = await preparar();
  const p = (await crear()).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {})).body;
  db.prepare('DELETE FROM eventos WHERE id = ?').run(eventoId);
  const ev = eventos();
  assert.deepEqual(ev.map((e) => e.parte_de), [null, null]);
  assert.equal((await adm('get', `/api/eventos/${ev[0].id}`)).body.dias, null);
});

test('un evento de un solo día no tiene dias', async () => {
  const { adm, crear } = await preparar();
  const p = (await crear({ fechas: ['2027-05-01'] })).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {})).body;
  assert.equal((await adm('get', `/api/eventos/${eventoId}`)).body.dias, null);
});

test('duplicar copia las fechas', async () => {
  const { adm, crear, leer } = await preparar();
  const p = (await crear()).body;
  assert.deepEqual((await leer(adm('post', `/api/presupuestos/${p.id}/duplicar`))).fechas, ['2027-01-09', '2027-01-10', '2027-01-11']);
});
