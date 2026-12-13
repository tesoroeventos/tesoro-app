import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba } from './ayuda.js';
import { definirPinEquipo, crearAdmin, crearSesion } from '../src/auth.js';

test('después de 10 PIN incorrectos desde la misma IP, hasta el PIN correcto da 429', async () => {
  const { app, db } = appDePrueba();
  await definirPinEquipo(db, '1234');
  for (let i = 0; i < 10; i++) await request(app).post('/api/ingreso/equipo').set('X-Forwarded-For', '1.1.1.1').send({ pin: '0000' }).expect(401);
  const res = await request(app).post('/api/ingreso/equipo').set('X-Forwarded-For', '1.1.1.1').send({ pin: '1234' }).expect(429);
  assert.match(res.body.error, /Demasiados intentos/);
  await request(app).post('/api/ingreso/equipo').set('X-Forwarded-For', '2.2.2.2').send({ pin: '1234' }).expect(200);
});

test('la clave de socio también se bloquea tras 10 intentos fallidos', async () => {
  const { app, db } = appDePrueba();
  await crearAdmin(db, 'matias', 'Matias', 'clave-matias');
  for (let i = 0; i < 10; i++) await request(app).post('/api/ingreso/admin').set('X-Forwarded-For', '3.3.3.3').send({ usuario: 'matias', clave: 'mal' }).expect(401);
  await request(app).post('/api/ingreso/admin').set('X-Forwarded-For', '3.3.3.3').send({ usuario: 'matias', clave: 'clave-matias' }).expect(429);
});

test('cambiar la clave de un socio cierra sus sesiones abiertas', async () => {
  const { app, db } = appDePrueba();
  await crearAdmin(db, 'lucas', 'Lucas', 'clave-vieja-1');
  const { body } = await request(app).post('/api/ingreso/admin').send({ usuario: 'lucas', clave: 'clave-vieja-1' }).expect(200);
  await crearAdmin(db, 'lucas', 'Lucas', 'clave-nueva-2');
  await request(app).get('/api/personas').set('Authorization', `Bearer ${body.token}`).expect(401);
});

test('una sesión de socio de más de 90 días vence', async () => {
  const { app, db } = appDePrueba();
  await crearAdmin(db, 'lucas', 'Lucas', 'clave-lucas-1');
  const id = db.prepare("SELECT id FROM admins WHERE usuario = 'lucas'").get().id;
  const token = crearSesion(db, 'admin', id);
  db.prepare('UPDATE sesiones SET creada = ? WHERE token = ?').run(new Date(Date.now() - 91 * 86400000).toISOString(), token);
  await request(app).get('/api/personas').set('Authorization', `Bearer ${token}`).expect(401);
});
