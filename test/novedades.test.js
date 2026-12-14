import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { prepararNovedades } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

test('equipo ve novedades con asignados y sin teléfonos', async () => {
  const { app, tEq, crear, idNico, idEvento } = await prepararNovedades();
  await crear({ asignados: [idNico], para: '2027-01-10', donde: 'Depósito', evento_id: idEvento }).expect(201);
  const res = await request(app).get('/api/novedades').set(auth(tEq)).expect(200);
  const n = res.body[0];
  assert.equal(n.que, 'Cambiar conector del sub 2');
  assert.equal(n.estado, 'Pendiente');
  assert.equal(n.urgente, false);
  assert.deepEqual(n.asignados, [{ id: idNico, nombre: 'Nico' }]);
  assert.deepEqual(n.evento, { id: idEvento, tipo: 'Casamiento', fecha: '2027-01-15' });
  assert.equal(n.tieneFoto, false);
  assert.equal(n.hechaPor, null);
  assert.ok(!JSON.stringify(res.body).includes('549'));
});

test('orden: urgente, pendiente antes que hecha, por fecha', async () => {
  const { app, tAd, crear, db } = await preparar();
  const a = (await crear({ que: 'A sin fecha' })).body.id;
  const b = (await crear({ que: 'B 20/01', para: '2027-01-20' })).body.id;
  const c = (await crear({ que: 'C 10/01', para: '2027-01-10' })).body.id;
  const d = (await crear({ que: 'D urgente', urgente: true })).body.id;
  const e = (await crear({ que: 'E hecha', para: '2027-01-01' })).body.id;
  db.prepare("UPDATE novedades SET estado = 'Hecha' WHERE id = ?").run(e);
  const res = await request(app).get('/api/novedades').set(auth(tAd));
  assert.deepEqual(res.body.map((n) => n.id), [d, c, b, a, e]);
});

test('cerradas solo con ?cerradas=1 y para socios', async () => {
  const { app, tAd, tEq, crear, db } = await preparar();
  const id = (await crear({})).body.id;
  db.prepare("UPDATE novedades SET estado = 'Cerrada', actualizada = ? WHERE id = ?").run(new Date().toISOString(), id);
  assert.equal((await request(app).get('/api/novedades').set(auth(tAd))).body.length, 0);
  assert.equal((await request(app).get('/api/novedades?cerradas=1').set(auth(tAd))).body.length, 1);
  assert.equal((await request(app).get('/api/novedades?cerradas=1').set(auth(tEq))).body.length, 0);
});

test('validaciones dan 400', async () => {
  const { crear, idLean, app, tAd } = await preparar();
  await request(app).put(`/api/personas/${idLean}`).set(auth(tAd)).send({ activo: 0 }).expect(204);
  for (const extra of [{ que: ' ' }, { tipo: 'Pintar' }, { para: '18/12/2026' }, { evento_id: 999 }, { asignados: [999] }]) {
    await crear(extra).expect(400);
  }
  const res = await crear({ asignados: [idLean] }).expect(400);
  assert.equal(res.body.error, 'Lean está dada de baja');
});

test('persona dada de baja: se mantiene si ya estaba, no se suma nueva', async () => {
  const { app, tAd, crear, idLean, idNico } = await preparar();
  const id = (await crear({ asignados: [idLean] })).body.id;
  await request(app).put(`/api/personas/${idLean}`).set(auth(tAd)).send({ activo: 0 }).expect(204);
  await request(app).put(`/api/novedades/${id}`).set(auth(tAd))
    .send({ que: 'Otra cosa', tipo: 'Armar', asignados: [idLean, idNico] }).expect(200);
  const n = (await request(app).get(`/api/novedades/${id}`).set(auth(tAd))).body;
  assert.deepEqual(n.asignados.map((p) => p.nombre), ['Lean', 'Nico']);
  assert.equal(n.que, 'Otra cosa');
});

test('borrar el evento deja la novedad sin evento', async () => {
  const { app, tAd, crear, idEvento } = await preparar();
  const id = (await crear({ evento_id: idEvento })).body.id;
  await request(app).delete(`/api/eventos/${idEvento}`).set(auth(tAd)).expect(204);
  const n = (await request(app).get(`/api/novedades/${id}`).set(auth(tAd)).expect(200)).body;
  assert.equal(n.evento, null);
});

test('borrar una novedad', async () => {
  const { app, tAd, crear } = await preparar();
  const id = (await crear({})).body.id;
  await request(app).delete(`/api/novedades/${id}`).set(auth(tAd)).expect(204);
  await request(app).get(`/api/novedades/${id}`).set(auth(tAd)).expect(404);
});

test('equipo no puede crear, editar ni borrar', async () => {
  const { app, tEq, crear } = await preparar();
  const id = (await crear({})).body.id;
  await request(app).post('/api/novedades').set(auth(tEq)).send({ que: 'x', tipo: 'Otro', asignados: [] }).expect(403);
  await request(app).put(`/api/novedades/${id}`).set(auth(tEq)).send({ que: 'x', tipo: 'Otro', asignados: [] }).expect(403);
  await request(app).delete(`/api/novedades/${id}`).set(auth(tEq)).expect(403);
});

const preparar = prepararNovedades;
