import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { prepararNovedades as preparar } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

test('el asignado la marca hecha', async () => {
  const { app, tEq, crear, idNico } = await preparar();
  const id = (await crear({ asignados: [idNico] })).body.id;
  const res = await request(app).post(`/api/novedades/${id}/hecha`).set(auth(tEq)).send({ persona_id: idNico }).expect(200);
  assert.equal(res.body.estado, 'Hecha');
  assert.deepEqual(res.body.hechaPor, { id: idNico, nombre: 'Nico' });
});

test('alguien no asignado no puede', async () => {
  const { app, tEq, crear, idNico, idLean } = await preparar();
  const id = (await crear({ asignados: [idNico] })).body.id;
  const res = await request(app).post(`/api/novedades/${id}/hecha`).set(auth(tEq)).send({ persona_id: idLean }).expect(403);
  assert.equal(res.body.error, 'Esta novedad no es tuya');
  await request(app).post(`/api/novedades/${id}/hecha`).set(auth(tEq)).send({}).expect(403);
});

test('socio la marca hecha sin persona', async () => {
  const { app, tAd, crear } = await preparar();
  const id = (await crear({})).body.id;
  const res = await request(app).post(`/api/novedades/${id}/hecha`).set(auth(tAd)).send({}).expect(200);
  assert.equal(res.body.estado, 'Hecha');
  assert.equal(res.body.hechaPor, null);
});

test('cerrar y reabrir', async () => {
  const { app, tAd, tEq, crear, idNico } = await preparar();
  const id = (await crear({ asignados: [idNico] })).body.id;
  await request(app).post(`/api/novedades/${id}/hecha`).set(auth(tEq)).send({ persona_id: idNico }).expect(200);
  assert.equal((await request(app).post(`/api/novedades/${id}/cerrar`).set(auth(tAd)).expect(200)).body.estado, 'Cerrada');
  const r = (await request(app).post(`/api/novedades/${id}/reabrir`).set(auth(tAd)).expect(200)).body;
  assert.equal(r.estado, 'Pendiente');
  assert.equal(r.hechaPor, null);
});

test('no se marca hecha una cerrada', async () => {
  const { app, tAd, crear } = await preparar();
  const id = (await crear({})).body.id;
  await request(app).post(`/api/novedades/${id}/cerrar`).set(auth(tAd)).expect(200);
  const res = await request(app).post(`/api/novedades/${id}/hecha`).set(auth(tAd)).send({}).expect(409);
  assert.equal(res.body.error, 'Ya está cerrada');
});

test('equipo no puede cerrar ni reabrir; inexistente da 404', async () => {
  const { app, tEq, tAd, crear } = await preparar();
  const id = (await crear({})).body.id;
  await request(app).post(`/api/novedades/${id}/cerrar`).set(auth(tEq)).expect(403);
  await request(app).post(`/api/novedades/${id}/reabrir`).set(auth(tEq)).expect(403);
  await request(app).post('/api/novedades/999/cerrar').set(auth(tAd)).expect(404);
});
