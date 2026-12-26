import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';
import { totalPresupuesto, llevaLamina } from '../src/rutas/presupuestos.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function preparar() {
  const ctx = appDePrueba();
  ctx.tAd = await tokenAdmin(ctx.app);
  ctx.tEq = await tokenEquipo(ctx.app);
  ctx.crear = (extra = {}) => request(ctx.app).post('/api/presupuestos').set(auth(ctx.tAd)).send({
    tipo: 'Casamiento', cliente: 'Lucía y Martín', lugar: 'Salón Los Pinos', fecha_evento: '2027-03-20', fecha_emision: '2026-12-14',
    servicios: [{ descripcion: 'Sonido y DJ', monto: 600000 }, { descripcion: 'Iluminación', monto: 300000 }], descuento: 50000, ...extra,
  });
  return ctx;
}

test('crea con número correlativo desde proximoNumero', async () => {
  const { app, tAd, crear } = await preparar();
  await request(app).put('/api/ajustes/presupuestos').set(auth(tAd)).send({ proximoNumero: 160 }).expect(204);
  assert.equal((await crear().expect(201)).body.numero, 160);
  assert.equal((await crear().expect(201)).body.numero, 161);
  const aj = (await request(app).get('/api/ajustes/presupuestos').set(auth(tAd))).body;
  assert.equal(aj.proximoNumero, 162);
});

test('dos creaciones seguidas no repiten número', async () => {
  const { crear } = await preparar();
  const res = await Promise.all([crear(), crear(), crear(), crear(), crear()]);
  const numeros = res.map((r) => r.body.numero);
  assert.equal(new Set(numeros).size, 5);
});

test('total = suma de servicios menos descuento', async () => {
  const { app, tAd, crear } = await preparar();
  const { id } = (await crear()).body;
  const p = (await request(app).get(`/api/presupuestos/${id}`).set(auth(tAd)).expect(200)).body;
  assert.equal(p.total, 850000);
  assert.equal(totalPresupuesto([{ monto: 100 }, { monto: 50 }], 30), 120);
  assert.deepEqual(p.servicios.map((s) => s.descripcion), ['Sonido y DJ', 'Iluminación']);
  assert.equal(p.estado, 'Presupuestado');
  assert.equal(p.cliente, 'Lucía y Martín');
});

test('llevaLamina: auto con "Pantalla LED", auto sin pantalla, si, no', () => {
  const con = [{ descripcion: 'PANTALLA led 3x2' }];
  const sin = [{ descripcion: 'Sonido' }];
  assert.equal(llevaLamina({ lamina: 'auto', servicios: con }), true);
  assert.equal(llevaLamina({ lamina: 'auto', servicios: [{ descripcion: 'Pantállas' }] }), true);
  assert.equal(llevaLamina({ lamina: 'auto', servicios: sin }), false);
  assert.equal(llevaLamina({ lamina: 'si', servicios: sin }), true);
  assert.equal(llevaLamina({ lamina: 'no', servicios: con }), false);
});

test('duplicar da número nuevo y copia servicios', async () => {
  const { app, tAd, crear } = await preparar();
  const a = (await crear()).body;
  const b = (await request(app).post(`/api/presupuestos/${a.id}/duplicar`).set(auth(tAd)).expect(201)).body;
  assert.equal(b.numero, a.numero + 1);
  const p = (await request(app).get(`/api/presupuestos/${b.id}`).set(auth(tAd))).body;
  assert.equal(p.total, 850000);
  assert.equal(p.estado, 'Presupuestado');
});

test('editar conserva el número; borrar; no se borra uno confirmado', async () => {
  const { app, tAd, crear, db } = await preparar();
  const a = (await crear()).body;
  await request(app).put(`/api/presupuestos/${a.id}`).set(auth(tAd)).send({ tipo: 'Cumple', fecha_emision: '2026-12-14', servicios: [{ descripcion: 'DJ', monto: 100 }] }).expect(204);
  const p = (await request(app).get(`/api/presupuestos/${a.id}`).set(auth(tAd))).body;
  assert.equal(p.numero, a.numero);
  assert.equal(p.total, 100);
  const b = (await crear()).body;
  db.prepare("UPDATE presupuestos SET estado = 'Confirmado' WHERE id = ?").run(b.id);
  await request(app).delete(`/api/presupuestos/${b.id}`).set(auth(tAd)).expect(409);
  await request(app).delete(`/api/presupuestos/${a.id}`).set(auth(tAd)).expect(204);
});

test('lista con búsqueda', async () => {
  const { app, tAd, crear } = await preparar();
  await crear();
  await crear({ cliente: 'Empresa Acme', tipo: 'Fiesta de empresa' });
  const todos = (await request(app).get('/api/presupuestos').set(auth(tAd))).body;
  assert.equal(todos.length, 2);
  assert.ok(todos[0].numero > todos[1].numero);
  const acme = (await request(app).get('/api/presupuestos?q=acme').set(auth(tAd))).body;
  assert.deepEqual(acme.map((p) => p.cliente), ['Empresa Acme']);
  assert.equal(acme[0].total, 850000);
});

test('ajustes se guardan y vuelven', async () => {
  const { app, tAd } = await preparar();
  const datos = { proximoNumero: 200, contacto: { matias: '549 3489 111111', lucas: '549 3489 222222', instagram: '@tesoro_eventos' },
    condiciones: { vigencia: '15 días', reserva: '30% de seña', cancelacion: 'La seña no se devuelve', formasPago: 'Efectivo o transferencia' },
    condicionesMuni: { vigencia: '30 días', reserva: '', cancelacion: '', formasPago: 'Pago a 30 días' },
    lamina: { titulo: 'Material para la pantalla', items: ['Video MP4 1920x1080', 'Entregar 48 h antes'] } };
  await request(app).put('/api/ajustes/presupuestos').set(auth(tAd)).send(datos).expect(204);
  assert.deepEqual((await request(app).get('/api/ajustes/presupuestos').set(auth(tAd))).body, datos);
  await request(app).put('/api/ajustes/presupuestos').set(auth(tAd)).send({ proximoNumero: 0 }).expect(400);
});

test('equipo recibe 403 en todas las rutas', async () => {
  const { app, tEq, crear } = await preparar();
  const { id } = (await crear()).body;
  for (const [m, url] of [['get', '/api/presupuestos'], ['get', `/api/presupuestos/${id}`], ['post', '/api/presupuestos'], ['put', `/api/presupuestos/${id}`],
    ['delete', `/api/presupuestos/${id}`], ['post', `/api/presupuestos/${id}/duplicar`], ['get', '/api/ajustes/presupuestos'], ['put', '/api/ajustes/presupuestos']]) {
    await request(app)[m](url).set(auth(tEq)).send({}).expect(403);
  }
});

test('validaciones: tipo vacío, servicio sin descripción, montos negativos dan 400', async () => {
  const { crear } = await preparar();
  await crear({ tipo: ' ' }).expect(400);
  await crear({ servicios: [{ descripcion: '', monto: 10 }] }).expect(400);
  await crear({ servicios: [{ descripcion: 'DJ', monto: -10 }] }).expect(400);
  await crear({ descuento: -1 }).expect(400);
  await crear({ fecha_evento: '20/03/2027' }).expect(400);
});
