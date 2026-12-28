import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';
import { deudas, cuentaEvento } from '../src/finanzas.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function preparar() {
  const ctx = appDePrueba();
  ctx.tAd = await tokenAdmin(ctx.app);
  ctx.tEq = await tokenEquipo(ctx.app);
  const persona = (nombre, socio = 0) => Number(ctx.db.prepare('INSERT INTO personas (nombre, es_socio) VALUES (?, ?)').run(nombre, socio).lastInsertRowid);
  ctx.nico = persona('Nico'); ctx.lean = persona('Lean'); ctx.matias = persona('Matias', 1); persona('Lucas', 1);
  ctx.ev = Number(ctx.db.prepare("INSERT INTO eventos (fecha, estado, tipo, monto, creado, actualizado) VALUES ('2020-01-10', 'Confirmado', 'Casamiento', 100000, 'x', 'x')").run().lastInsertRowid);
  ctx.db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto) VALUES (?, ?, 20000), (?, ?, NULL)').run(ctx.ev, ctx.nico, ctx.ev, ctx.matias);
  ctx.cargar = (token, body) => request(ctx.app).post(`/api/eventos/${ctx.ev}/gastos`).set(auth(token)).send(body);
  return ctx;
}

test('el asignado carga un gasto y queda pendiente', async () => {
  const { app, tEq, nico, ev, cargar } = await preparar();
  const { id } = (await cargar(tEq, { persona_id: nico, concepto: 'Combustible', monto: 15000 }).expect(201)).body;
  const lista = (await request(app).get(`/api/eventos/${ev}/gastos?persona_id=${nico}`).set(auth(tEq)).expect(200)).body;
  assert.deepEqual(lista, [{ id, personaId: nico, nombre: 'Nico', concepto: 'Combustible', monto: 15000, estado: 'Pendiente', tieneFoto: false }]);
});

test('alguien no asignado no puede', async () => {
  const { tEq, lean, cargar } = await preparar();
  const res = await cargar(tEq, { persona_id: lean, concepto: 'Comida', monto: 5000 }).expect(403);
  assert.equal(res.body.error, 'Ese evento no es tuyo');
  await cargar(tEq, { concepto: 'Comida', monto: 5000 }).expect(403);
});

test('socio carga gasto propio y queda aprobado; extra sin persona también', async () => {
  const { tAd, matias, cargar, db, ev } = await preparar();
  await cargar(tAd, { persona_id: matias, concepto: 'Nafta', monto: 10000 }).expect(201);
  await cargar(tAd, { persona_id: null, concepto: 'Flete', monto: 25000 }).expect(201);
  const c = cuentaEvento(db, ev);
  assert.deepEqual(c.gastos.map((g) => [g.concepto, g.estado]), [['Nafta', 'Aprobado'], ['Flete', 'Aprobado']]);
  assert.equal(c.totalGastos, 35000);
});

test('aprobado suma en deudas; rechazado no', async () => {
  const { app, tAd, tEq, nico, cargar, db } = await preparar();
  const a = (await cargar(tEq, { persona_id: nico, concepto: 'Comida', monto: 8000 })).body.id;
  const b = (await cargar(tEq, { persona_id: nico, concepto: 'Combustible', monto: 9000 })).body.id;
  await request(app).post(`/api/gastos/${a}/aprobar`).set(auth(tAd)).expect(200);
  await request(app).post(`/api/gastos/${b}/rechazar`).set(auth(tAd)).expect(200);
  assert.equal(deudas(db, '2020-02-01')[0].total, 28000);
  const pend = (await request(app).get('/api/finanzas/gastos-pendientes').set(auth(tAd)).expect(200)).body;
  assert.equal(pend.length, 0);
});

test('gasto aprobado del socio no suma a su parte: queda a devolver', async () => {
  const { tAd, matias, cargar, db, ev } = await preparar();
  await cargar(tAd, { persona_id: matias, concepto: 'Nafta', monto: 10000 }).expect(201);
  const c = cuentaEvento(db, ev);
  assert.equal(c.ganancia, 70000);
  assert.deepEqual(c.porSocio.map((s) => [s.nombre, s.monto]), [['Lucas', 35000], ['Matias', 35000]]);
});

test('el equipo solo ve los gastos de la persona pedida y sin persona da 400', async () => {
  const { app, tAd, tEq, nico, matias, ev, cargar } = await preparar();
  await cargar(tAd, { persona_id: matias, concepto: 'Nafta', monto: 10000 });
  await cargar(tEq, { persona_id: nico, concepto: 'Comida', monto: 5000 });
  const delNico = (await request(app).get(`/api/eventos/${ev}/gastos?persona_id=${nico}`).set(auth(tEq))).body;
  assert.deepEqual(delNico.map((g) => g.concepto), ['Comida']);
  await request(app).get(`/api/eventos/${ev}/gastos`).set(auth(tEq)).expect(400);
  assert.equal((await request(app).get(`/api/eventos/${ev}/gastos`).set(auth(tAd))).body.length, 2);
  const pend = (await request(app).get('/api/finanzas/gastos-pendientes').set(auth(tAd))).body;
  assert.deepEqual(pend.map((g) => [g.nombre, g.concepto, g.evento]), [['Nico', 'Comida', 'Casamiento']]);
});

test('equipo borra su pendiente, no uno aprobado', async () => {
  const { app, tAd, tEq, nico, cargar } = await preparar();
  const a = (await cargar(tEq, { persona_id: nico, concepto: 'Comida', monto: 5000 })).body.id;
  const b = (await cargar(tEq, { persona_id: nico, concepto: 'Combustible', monto: 6000 })).body.id;
  await request(app).post(`/api/gastos/${b}/aprobar`).set(auth(tAd));
  await request(app).delete(`/api/gastos/${b}?persona_id=${nico}`).set(auth(tEq)).expect(409);
  await request(app).delete(`/api/gastos/${a}?persona_id=999`).set(auth(tEq)).expect(403);
  await request(app).delete(`/api/gastos/${a}?persona_id=${nico}`).set(auth(tEq)).expect(204);
});

test('evento cancelado no acepta gastos', async () => {
  const { tEq, nico, cargar, db, ev } = await preparar();
  db.prepare("UPDATE eventos SET estado = 'Cancelado' WHERE id = ?").run(ev);
  await cargar(tEq, { persona_id: nico, concepto: 'Comida', monto: 5000 }).expect(409);
});

test('validaciones: concepto vacío y monto inválido dan 400', async () => {
  const { tEq, nico, cargar } = await preparar();
  await cargar(tEq, { persona_id: nico, concepto: ' ', monto: 5000 }).expect(400);
  await cargar(tEq, { persona_id: nico, concepto: 'Comida', monto: 0 }).expect(400);
});

test('foto: el dueño la sube; HEIC 400', async () => {
  const { app, tEq, nico, cargar } = await preparar();
  const id = (await cargar(tEq, { persona_id: nico, concepto: 'Comida', monto: 5000 })).body.id;
  await request(app).put(`/api/gastos/${id}/foto?persona_id=${nico}`).set(auth(tEq))
    .attach('archivo', Buffer.from('heic'), { filename: 'a.heic', contentType: 'image/heic' }).expect(400);
  await request(app).put(`/api/gastos/${id}/foto?persona_id=${nico}`).set(auth(tEq))
    .attach('archivo', Buffer.from([0xff, 0xd8, 0xff]), { filename: 'ticket.jpg', contentType: 'image/jpeg' }).expect(204);
  await request(app).get(`/api/gastos/${id}/foto?persona_id=${nico}`).set(auth(tEq)).expect(200);
});
