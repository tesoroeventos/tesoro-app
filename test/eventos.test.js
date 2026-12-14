import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });

async function preparar() {
  const ctx = appDePrueba();
  ctx.tAd = await tokenAdmin(ctx.app);
  ctx.tEq = await tokenEquipo(ctx.app);
  const crear = async (body) => (await request(ctx.app).post('/api/personas').set(auth(ctx.tAd)).send(body).expect(201)).body.id;
  ctx.idNico = await crear({ nombre: 'Nico', tarifa: 30000, telefono: '5493487000001' });
  ctx.idLean = await crear({ nombre: 'Lean', tarifa: 30000 });
  ctx.idMatias = await crear({ nombre: 'Matias', tarifa: 50000, es_socio: 1 });
  return ctx;
}

const base = (extra = {}) => ({ fecha: '2027-01-15', estado: 'Confirmado', tipo: 'Casamiento', lugar: 'Salón Edelweiss', monto: 900000, ...extra });

test('equipo ve eventos desde hoy, con personal, sin montos', async () => {
  const { app, tAd, tEq, idNico } = await preparar();
  await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: idNico }] })).expect(201);
  const res = await request(app).get('/api/eventos').set(auth(tEq)).expect(200);
  assert.equal(res.body.length, 1);
  const ev = res.body[0];
  assert.equal(ev.monto, undefined);
  assert.equal(ev.tipo, 'Casamiento');
  assert.equal(ev.tieneRider, false);
  assert.deepEqual(ev.personal, [{ id: idNico, nombre: 'Nico' }]);
  assert.ok(!JSON.stringify(res.body).includes('900000'));
});

test('eventos pasados no aparecen por defecto, sí con desde', async () => {
  const { app, tAd, tEq } = await preparar();
  await request(app).post('/api/eventos').set(auth(tAd)).send(base({ fecha: '2020-03-01', personal: [] })).expect(201);
  await request(app).post('/api/eventos').set(auth(tAd)).send(base({ fecha: '2099-03-01', personal: [] })).expect(201);
  assert.equal((await request(app).get('/api/eventos').set(auth(tEq))).body.length, 1);
  const todos = await request(app).get('/api/eventos?desde=2020-01-01&hasta=2099-12-31').set(auth(tEq));
  assert.deepEqual(todos.body.map((e) => e.fecha), ['2020-03-01', '2099-03-01']);
});

test('admin ve monto del evento; asignar sin monto deja la persona sin cargar', async () => {
  const { app, tAd, idNico } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: idNico }] })).expect(201);
  const ev = (await request(app).get(`/api/eventos/${body.id}`).set(auth(tAd)).expect(200)).body;
  assert.equal(ev.monto, 900000);
  assert.equal(ev.personal[0].monto, null);
});

test('monto por persona editable en un evento puntual', async () => {
  const { app, tAd, idNico, idLean } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd))
    .send(base({ personal: [{ persona_id: idNico, monto: 45000 }, { persona_id: idLean }] })).expect(201);
  const ev = (await request(app).get(`/api/eventos/${body.id}`).set(auth(tAd))).body;
  assert.deepEqual(ev.personal.map((p) => [p.nombre, p.monto]), [['Lean', null], ['Nico', 45000]]);
});

test('socio asignado queda con monto NULL', async () => {
  const { app, tAd, idMatias } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: idMatias, monto: 20000 }] })).expect(201);
  const ev = (await request(app).get(`/api/eventos/${body.id}`).set(auth(tAd))).body;
  assert.equal(ev.personal[0].monto, null);
});

test('no se puede asignar una persona dada de baja', async () => {
  const { app, tAd, idLean } = await preparar();
  await request(app).put(`/api/personas/${idLean}`).set(auth(tAd)).send({ activo: 0 }).expect(204);
  const res = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: idLean }] })).expect(400);
  assert.equal(res.body.error, 'Lean está dada de baja');
});

test('persona dada de baja sigue figurando en un evento viejo y se puede mantener al editarlo', async () => {
  const { app, tAd, tEq, idLean, idNico } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: idLean }] })).expect(201);
  await request(app).put(`/api/personas/${idLean}`).set(auth(tAd)).send({ activo: 0 }).expect(204);
  const ev = (await request(app).get(`/api/eventos/${body.id}`).set(auth(tEq))).body;
  assert.deepEqual(ev.personal, [{ id: idLean, nombre: 'Lean' }]);
  await request(app).put(`/api/eventos/${body.id}`).set(auth(tAd))
    .send(base({ personal: [{ persona_id: idLean }, { persona_id: idNico }] })).expect(204);
});

test('editar reemplaza datos y personal', async () => {
  const { app, tAd, idNico, idLean } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: idNico }] })).expect(201);
  await request(app).put(`/api/eventos/${body.id}`).set(auth(tAd)).send(base({ lugar: 'Quinta', personal: [{ persona_id: idLean }] })).expect(204);
  const ev = (await request(app).get(`/api/eventos/${body.id}`).set(auth(tAd))).body;
  assert.equal(ev.lugar, 'Quinta');
  assert.deepEqual(ev.personal.map((p) => p.nombre), ['Lean']);
});

test('estado inválido, fecha "15/01/2027", fecha inexistente o tipo vacío dan 400', async () => {
  const { app, tAd } = await preparar();
  for (const extra of [{ estado: 'Raro' }, { fecha: '15/01/2027' }, { fecha: '2027-02-30' }, { tipo: ' ' }, { monto: -1 }]) {
    await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [], ...extra })).expect(400);
  }
});

test('persona inexistente da 400', async () => {
  const { app, tAd } = await preparar();
  await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: 999 }] })).expect(400);
});

test('borrar evento', async () => {
  const { app, tAd } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [] })).expect(201);
  await request(app).delete(`/api/eventos/${body.id}`).set(auth(tAd)).expect(204);
  await request(app).get(`/api/eventos/${body.id}`).set(auth(tAd)).expect(404);
});

test('equipo no puede crear, editar ni borrar eventos', async () => {
  const { app, tAd, tEq } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [] })).expect(201);
  await request(app).post('/api/eventos').set(auth(tEq)).send(base({ personal: [] })).expect(403);
  await request(app).put(`/api/eventos/${body.id}`).set(auth(tEq)).send(base({ personal: [] })).expect(403);
  await request(app).delete(`/api/eventos/${body.id}`).set(auth(tEq)).expect(403);
});

test('editar el evento en la agenda no borra montos ni pagos ya cargados', async () => {
  const { app, tAd, idNico, idLean, db } = await preparar();
  const { body } = await request(app).post('/api/eventos').set(auth(tAd)).send(base({ personal: [{ persona_id: idNico }] })).expect(201);
  db.prepare("UPDATE asignaciones SET monto = 40000, pagado_en = '2027-01-18' WHERE evento_id = ? AND persona_id = ?").run(body.id, idNico);
  await request(app).put(`/api/eventos/${body.id}`).set(auth(tAd)).send(base({ lugar: 'Otro', personal: [{ persona_id: idNico }, { persona_id: idLean }] })).expect(204);
  const filas = db.prepare('SELECT persona_id, monto, pagado_en FROM asignaciones WHERE evento_id = ? ORDER BY persona_id').all(body.id);
  assert.deepEqual(filas.find((f) => f.persona_id === idNico), { persona_id: idNico, monto: 40000, pagado_en: '2027-01-18' });
  assert.equal(filas.find((f) => f.persona_id === idLean).monto, null);
});
