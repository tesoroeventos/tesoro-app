import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function preparar() {
  const ctx = appDePrueba();
  ctx.tAd = await tokenAdmin(ctx.app);
  ctx.tEq = await tokenEquipo(ctx.app);
  return ctx;
}

test('equipo ve solo nombres de personas activas, sin teléfono ni tarifa', async () => {
  const { app, tAd, tEq } = await preparar();
  const nico = await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Nico', telefono: '+54 9 3487 00-0000', tarifa: 30000 }).expect(201);
  const valen = await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Valen' }).expect(201);
  await request(app).put(`/api/personas/${valen.body.id}`).set(auth(tAd)).send({ activo: 0 }).expect(204);
  const res = await request(app).get('/api/personas').set(auth(tEq)).expect(200);
  assert.deepEqual(res.body, [{ id: nico.body.id, nombre: 'Nico', es_socio: 0 }]);
});

test('admin ve teléfono normalizado, tarifa y a los dados de baja', async () => {
  const { app, tAd } = await preparar();
  await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Nico', telefono: '+54 9 3487 00-0000', tarifa: 30000 }).expect(201);
  const v = await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Valen' }).expect(201);
  await request(app).put(`/api/personas/${v.body.id}`).set(auth(tAd)).send({ activo: 0 }).expect(204);
  const res = await request(app).get('/api/personas').set(auth(tAd)).expect(200);
  const nico = res.body.find((p) => p.nombre === 'Nico');
  assert.equal(nico.telefono, '5493487000000');
  assert.equal(nico.tarifa, 30000);
  assert.equal(res.body.find((p) => p.nombre === 'Valen').activo, 0);
});

test('nombre repetido da 409', async () => {
  const { app, tAd } = await preparar();
  await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Nico' }).expect(201);
  const res = await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: ' nico ' }).expect(409);
  assert.equal(res.body.error, 'Ya existe una persona con ese nombre');
});

test('renombrar a un nombre que ya existe da 409', async () => {
  const { app, tAd } = await preparar();
  await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Nico' }).expect(201);
  const l = await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Lean' }).expect(201);
  await request(app).put(`/api/personas/${l.body.id}`).set(auth(tAd)).send({ nombre: 'NICO' }).expect(409);
});

test('nombre vacío o tarifa negativa da 400', async () => {
  const { app, tAd } = await preparar();
  await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: '  ' }).expect(400);
  await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Facu', tarifa: -5 }).expect(400);
});

test('editar una persona que no existe da 404', async () => {
  const { app, tAd } = await preparar();
  await request(app).put('/api/personas/999').set(auth(tAd)).send({ tarifa: 1 }).expect(404);
});

test('equipo no puede crear ni editar personas', async () => {
  const { app, tAd, tEq } = await preparar();
  const n = await request(app).post('/api/personas').set(auth(tAd)).send({ nombre: 'Nico' }).expect(201);
  await request(app).post('/api/personas').set(auth(tEq)).send({ nombre: 'Facu' }).expect(403);
  await request(app).put(`/api/personas/${n.body.id}`).set(auth(tEq)).send({ tarifa: 1 }).expect(403);
});
