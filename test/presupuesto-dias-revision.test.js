// Revisión final de presupuestos de varios días.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin } from './ayuda.js';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.cuerpo = (fechas) => ({ tipo: 'Festival del Río', cliente: 'Club', fechas, servicios: [{ descripcion: 'Sonido', monto: 900000 }] });
  ctx.confirmado = async (fechas = ['2027-01-09', '2027-01-10', '2027-01-11']) => {
    const p = (await ctx.adm('post', '/api/presupuestos', ctx.cuerpo(fechas)).expect(201)).body;
    const { eventoId } = (await ctx.adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
    return { p, eventoId };
  };
  ctx.eventos = () => ctx.db.prepare('SELECT * FROM eventos ORDER BY fecha, id').all();
  return ctx;
}

test('agregar un día al presupuesto confirmado lo suma a la agenda', async () => {
  const { adm, cuerpo, confirmado, eventos } = await preparar();
  const { p, eventoId } = await confirmado();
  await adm('put', `/api/presupuestos/${p.id}`, cuerpo(['2027-01-09', '2027-01-10', '2027-01-11', '2027-01-12'])).expect(204);
  const ev = eventos();
  assert.deepEqual(ev.map((e) => e.fecha), ['2027-01-09', '2027-01-10', '2027-01-11', '2027-01-12']);
  assert.equal(ev[3].parte_de, eventoId);
});

test('un día de otro evento no se puede usar para confirmar ni lleva monto', async () => {
  const { adm, cuerpo, confirmado, eventos, db } = await preparar();
  const { eventoId } = await confirmado();
  const dia2 = eventos()[1].id;
  const otro = (await adm('post', '/api/presupuestos', cuerpo(['2027-01-10'])).expect(201)).body;
  const r = await adm('post', `/api/presupuestos/${otro.id}/confirmar`, { evento_id: dia2 }).expect(409);
  assert.equal(r.body.error, 'Ese evento es un día de otro evento: elegí el día principal o creá uno nuevo');
  const r2 = await adm('put', `/api/eventos/${dia2}`, { fecha: '2027-01-10', estado: 'Confirmado', tipo: 'Festival del Río', monto: 200000, personal: [] }).expect(400);
  assert.equal(r2.body.error, 'El monto de un evento de varios días va en el día principal');
  await adm('put', `/api/eventos/${dia2}`, { fecha: '2027-01-10', estado: 'Confirmado', tipo: 'Festival del Río', personal: [] }).expect(204);
  await adm('put', `/api/finanzas/eventos/${dia2}/monto`, { monto: 1 }).expect(400);
  assert.equal(db.prepare('SELECT monto FROM eventos WHERE id = ?').get(dia2).monto, null);
  assert.ok(eventoId);
});

test('cancelar el principal desde la agenda cancela los otros días', async () => {
  const { adm, confirmado, eventos } = await preparar();
  const { eventoId } = await confirmado();
  await adm('put', `/api/eventos/${eventoId}`, { fecha: '2027-01-09', estado: 'Cancelado', tipo: 'Festival del Río', personal: [] }).expect(204);
  assert.deepEqual(eventos().map((e) => e.estado), ['Cancelado', 'Cancelado', 'Cancelado']);
});

test('confirmar usa los días que ya estaban en la agenda', async () => {
  const { adm, cuerpo, eventos } = await preparar();
  const ids = [];
  for (const f of ['2027-01-09', '2027-01-10', '2027-01-11']) {
    ids.push((await adm('post', '/api/eventos', { fecha: f, estado: 'Pendiente', tipo: 'festival del rio', personal: [] }).expect(201)).body.id);
  }
  await adm('post', '/api/eventos', { fecha: '2027-01-10', estado: 'Confirmado', tipo: 'Casamiento', personal: [] }).expect(201);
  const p = (await adm('post', '/api/presupuestos', cuerpo(['2027-01-09', '2027-01-10', '2027-01-11'])).expect(201)).body;
  await adm('post', `/api/presupuestos/${p.id}/confirmar`, { evento_id: ids[0] }).expect(200);
  const fest = eventos().filter((e) => e.tipo !== 'Casamiento');
  assert.deepEqual(fest.map((e) => [e.id, e.estado, e.parte_de]), [[ids[0], 'Confirmado', null], [ids[1], 'Confirmado', ids[0]], [ids[2], 'Confirmado', ids[0]]]);
});
