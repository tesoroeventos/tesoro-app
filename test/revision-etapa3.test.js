// Arreglos de la revisión final de la etapa 3.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';
import { abrirDb } from '../src/db.js';

async function preparar() {
  const ctx = appDePrueba();
  const tAd = await tokenAdmin(ctx.app);
  const tEq = await tokenEquipo(ctx.app);
  ctx.adm = (m, url, body) => request(ctx.app)[m](url).set({ Authorization: `Bearer ${tAd}` }).send(body);
  ctx.eq = (m, url, body) => request(ctx.app)[m](url).set({ Authorization: `Bearer ${tEq}` }).send(body);
  const persona = async (body) => (await ctx.adm('post', '/api/personas', body).expect(201)).body.id;
  ctx.nico = await persona({ nombre: 'Nico' });
  ctx.matias = await persona({ nombre: 'Matias', es_socio: 1 });
  ctx.evento = async (body = {}) => (await ctx.adm('post', '/api/eventos', {
    fecha: '2026-12-01', estado: 'Confirmado', tipo: 'Casamiento', monto: 500000,
    personal: [{ persona_id: ctx.nico }, { persona_id: ctx.matias }], ...body,
  }).expect(201)).body.id;
  return ctx;
}

test('el equipo no puede ver ni cargar gastos a nombre de un socio', async () => {
  const { adm, eq, evento, matias } = await preparar();
  const ev = await evento();
  const g = (await adm('post', `/api/eventos/${ev}/gastos`, { persona_id: matias, concepto: 'Nafta', monto: 12345 }).expect(201)).body.id;
  await eq('get', `/api/eventos/${ev}/gastos?persona_id=${matias}`).expect(403);
  await eq('post', `/api/eventos/${ev}/gastos`, { persona_id: matias, concepto: 'Comida', monto: 1000 }).expect(403);
  await eq('get', `/api/gastos/${g}/foto?persona_id=${matias}`).expect(403);
  await eq('delete', `/api/gastos/${g}?persona_id=${matias}`).expect(403);
});

test('si el evento vuelve de Cancelado, su presupuesto vuelve a Confirmado', async () => {
  const { adm } = await preparar();
  const p = (await adm('post', '/api/presupuestos', { tipo: 'Casamiento', fecha_evento: '2027-03-20', servicios: [{ descripcion: 'Sonido', monto: 50000 }] }).expect(201)).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
  await adm('post', `/api/presupuestos/${p.id}/cancelar`).expect(200);
  const ev = (await adm('get', `/api/eventos/${eventoId}`)).body;
  await adm('put', `/api/eventos/${eventoId}`, { ...ev, estado: 'Confirmado', personal: [] }).expect(204);
  assert.equal((await adm('get', `/api/presupuestos/${p.id}`)).body.estado, 'Confirmado');
});

test('no se borra un evento con presupuesto, cobros o gastos', async () => {
  const { adm, evento, nico } = await preparar();
  const conCobro = await evento();
  await adm('post', `/api/finanzas/eventos/${conCobro}/cobros`, { fecha: '2026-12-01', monto: 1000 }).expect(201);
  assert.match((await adm('delete', `/api/eventos/${conCobro}`).expect(409)).body.error, /cancel/i);
  const conGasto = await evento();
  await adm('post', `/api/eventos/${conGasto}/gastos`, { persona_id: nico, concepto: 'Comida', monto: 1000 }).expect(201);
  await adm('delete', `/api/eventos/${conGasto}`).expect(409);
  const p = (await adm('post', '/api/presupuestos', { tipo: 'Casamiento', fecha_evento: '2027-03-20', servicios: [{ descripcion: 'Sonido', monto: 50000 }] }).expect(201)).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
  await adm('delete', `/api/eventos/${eventoId}`).expect(409);
  await adm('delete', `/api/eventos/${await evento()}`).expect(204);
});

test('no se puede sacar del evento a alguien que ya cobró', async () => {
  const { adm, evento, nico, matias } = await preparar();
  const ev = await evento();
  await adm('put', `/api/finanzas/eventos/${ev}/montos`, { montos: [{ persona_id: nico, monto: 40000 }] }).expect(204);
  await adm('post', `/api/finanzas/deudas/${nico}/pagar`).expect(200);
  const e = (await adm('get', `/api/eventos/${ev}`)).body;
  const res = await adm('put', `/api/eventos/${ev}`, { ...e, personal: [{ persona_id: matias }] }).expect(409);
  assert.match(res.body.error, /Nico/);
});

test('finanzas cuenta desde la fecha de Ajustes', async () => {
  const { adm, evento } = await preparar();
  await evento({ fecha: '2026-12-01' });
  assert.equal((await adm('get', '/api/finanzas/eventos?mes=2026-12')).body.length, 1);
  await adm('put', '/api/ajustes/finanzas', { desde: '2027-01-01' }).expect(204);
  assert.equal((await adm('get', '/api/ajustes/finanzas')).body.desde, '2027-01-01');
  assert.equal((await adm('get', '/api/finanzas/eventos?mes=2026-12')).body.length, 0);
  assert.equal((await adm('get', '/api/finanzas/para-cargar')).body.length, 0);
  await adm('put', '/api/ajustes/finanzas', { desde: 'mañana' }).expect(400);
  await adm('put', '/api/ajustes/finanzas', { desde: null }).expect(204);
  assert.equal((await adm('get', '/api/finanzas/eventos?mes=2026-12')).body.length, 1);
});

test('una base que ya tenía eventos arranca finanzas el 01/01/2027; una nueva cuenta todo', () => {
  const ruta = join(mkdtempSync(join(tmpdir(), 'tesoro-mig-')), 't.db');
  const vieja = abrirDb(ruta);
  vieja.prepare("INSERT INTO eventos (fecha, estado, tipo, creado, actualizado) VALUES ('2026-12-01', 'Confirmado', 'X', 'a', 'a')").run();
  vieja.pragma('user_version = 1');
  vieja.prepare("DELETE FROM ajustes WHERE clave = 'finanzas_desde'").run();
  vieja.close();
  const db = abrirDb(ruta);
  assert.equal(db.prepare("SELECT valor FROM ajustes WHERE clave = 'finanzas_desde'").get()?.valor, '2027-01-01');
  assert.equal(abrirDb(':memory:').prepare("SELECT valor FROM ajustes WHERE clave = 'finanzas_desde'").get(), undefined);
});
