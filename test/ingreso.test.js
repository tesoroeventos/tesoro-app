import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';
import { definirPinEquipo, crearAdmin } from '../src/auth.js';

test('PIN correcto da token de equipo; PIN incorrecto da 401', async () => {
  const { app, db } = appDePrueba();
  await definirPinEquipo(db, '1234');
  const ok = await request(app).post('/api/ingreso/equipo').send({ pin: '1234' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.rol, 'equipo');
  assert.match(ok.body.token, /^[0-9a-f]{64}$/);
  const mal = await request(app).post('/api/ingreso/equipo').send({ pin: '9999' });
  assert.equal(mal.status, 401);
  assert.equal(mal.body.error, 'PIN incorrecto');
});

test('sin PIN definido nadie del equipo entra', async () => {
  const { app } = appDePrueba();
  await request(app).post('/api/ingreso/equipo').send({ pin: '' }).expect(401);
});

test('admin con clave correcta entra; con clave mala 401', async () => {
  const { app, db } = appDePrueba();
  await crearAdmin(db, 'lucas', 'Lucas', 'secreto-lucas');
  const ok = await request(app).post('/api/ingreso/admin').send({ usuario: 'lucas', clave: 'secreto-lucas' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.rol, 'admin');
  assert.equal(ok.body.nombre, 'Lucas');
  await request(app).post('/api/ingreso/admin').send({ usuario: 'lucas', clave: 'otra' }).expect(401);
  await request(app).post('/api/ingreso/admin').send({ usuario: 'nadie', clave: 'otra' }).expect(401);
});

test('sin token o con token inventado da 401', async () => {
  const { app } = appDePrueba();
  await request(app).get('/api/eventos').expect(401);
  await request(app).get('/api/eventos').set('Authorization', 'Bearer abc').expect(401);
});

test('cambiar el PIN deja afuera a las sesiones de equipo viejas', async () => {
  const { app } = appDePrueba();
  const tEq = await tokenEquipo(app);
  const tAd = await tokenAdmin(app);
  await request(app).get('/api/eventos').set('Authorization', `Bearer ${tEq}`).expect(200);
  await request(app).put('/api/ajustes/pin').set('Authorization', `Bearer ${tAd}`).send({ pin: '5678' }).expect(204);
  await request(app).get('/api/eventos').set('Authorization', `Bearer ${tEq}`).expect(401);
  await request(app).get('/api/eventos').set('Authorization', `Bearer ${tAd}`).expect(200);
  await request(app).post('/api/ingreso/equipo').send({ pin: '5678' }).expect(200);
});

test('equipo no puede cambiar el PIN', async () => {
  const { app } = appDePrueba();
  const tEq = await tokenEquipo(app);
  await request(app).put('/api/ajustes/pin').set('Authorization', `Bearer ${tEq}`).send({ pin: '5678' }).expect(403);
});

test('PIN "12a4" o de 3 dígitos da 400', async () => {
  const { app } = appDePrueba();
  const tAd = await tokenAdmin(app);
  for (const pin of ['12a4', '123', '123456789']) {
    await request(app).put('/api/ajustes/pin').set('Authorization', `Bearer ${tAd}`).send({ pin }).expect(400);
  }
});

test('salir invalida el token', async () => {
  const { app } = appDePrueba();
  const tEq = await tokenEquipo(app);
  await request(app).post('/api/salir').set('Authorization', `Bearer ${tEq}`).expect(204);
  await request(app).get('/api/eventos').set('Authorization', `Bearer ${tEq}`).expect(401);
});
