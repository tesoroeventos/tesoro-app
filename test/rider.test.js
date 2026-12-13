import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const PDF = Buffer.from('%PDF-1.4 rider de prueba');

async function preparar() {
  const ctx = appDePrueba();
  ctx.tAd = await tokenAdmin(ctx.app);
  ctx.tEq = await tokenEquipo(ctx.app);
  ctx.id = (await request(ctx.app).post('/api/eventos').set(auth(ctx.tAd))
    .send({ fecha: '2027-01-15', estado: 'Confirmado', tipo: 'Casamiento', personal: [] })).body.id;
  ctx.archivoActual = () => ctx.db.prepare('SELECT rider_archivo FROM eventos WHERE id = ?').get(ctx.id).rider_archivo;
  return ctx;
}

test('admin sube un PDF y el equipo lo descarga', async () => {
  const { app, tAd, tEq, id } = await preparar();
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', PDF, { filename: 'rider casamiento.pdf', contentType: 'application/pdf' }).expect(204);
  const ev = (await request(app).get(`/api/eventos/${id}`).set(auth(tEq))).body;
  assert.equal(ev.tieneRider, true);
  const res = await request(app).get(`/api/eventos/${id}/rider`).set(auth(tEq))
    .buffer(true).parse((r, cb) => { const d = []; r.on('data', (c) => d.push(c)); r.on('end', () => cb(null, Buffer.concat(d))); })
    .expect(200);
  assert.deepEqual(res.body, PDF);
  assert.match(res.headers['content-disposition'], /attachment/);
  assert.match(res.headers['content-disposition'], /rider casamiento\.pdf/);
});

test('una imagen también sirve como rider', async () => {
  const { app, tAd, id } = await preparar();
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', Buffer.from('jpg'), { filename: 'plano.jpg', contentType: 'image/jpeg' }).expect(204);
});

test('reemplazar el rider borra el archivo anterior', async () => {
  const { app, tAd, id, archivosDir, archivoActual } = await preparar();
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', PDF, { filename: 'a.pdf', contentType: 'application/pdf' }).expect(204);
  const viejo = join(archivosDir, archivoActual());
  assert.ok(existsSync(viejo));
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', PDF, { filename: 'b.pdf', contentType: 'application/pdf' }).expect(204);
  assert.equal(existsSync(viejo), false);
  assert.ok(existsSync(join(archivosDir, archivoActual())));
});

test('un .exe se rechaza con 400', async () => {
  const { app, tAd, id } = await preparar();
  const res = await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', Buffer.from('MZ'), { filename: 'virus.exe', contentType: 'application/x-msdownload' }).expect(400);
  assert.equal(res.body.error, 'El rider tiene que ser PDF o imagen');
});

test('un archivo de 16 MB se rechaza con 413', async () => {
  const { app, tAd, id, archivoActual } = await preparar();
  const res = await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', Buffer.alloc(16 * 1024 * 1024), { filename: 'grande.pdf', contentType: 'application/pdf' }).expect(413);
  assert.equal(res.body.error, 'El archivo pesa más de 15 MB');
  assert.equal(archivoActual(), null);
});

test('sin archivo da 400; evento inexistente da 404; sin rider la descarga da 404', async () => {
  const { app, tAd, id } = await preparar();
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd)).expect(400);
  await request(app).put('/api/eventos/999/rider').set(auth(tAd))
    .attach('archivo', PDF, { filename: 'a.pdf', contentType: 'application/pdf' }).expect(404);
  await request(app).get(`/api/eventos/${id}/rider`).set(auth(tAd)).expect(404);
});

test('quitar el rider borra el archivo', async () => {
  const { app, tAd, id, archivosDir, archivoActual } = await preparar();
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', PDF, { filename: 'a.pdf', contentType: 'application/pdf' }).expect(204);
  const ruta = join(archivosDir, archivoActual());
  await request(app).delete(`/api/eventos/${id}/rider`).set(auth(tAd)).expect(204);
  assert.equal(existsSync(ruta), false);
  assert.equal(archivoActual(), null);
});

test('equipo no puede subir ni quitar riders', async () => {
  const { app, tEq, id } = await preparar();
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tEq))
    .attach('archivo', PDF, { filename: 'a.pdf', contentType: 'application/pdf' }).expect(403);
  await request(app).delete(`/api/eventos/${id}/rider`).set(auth(tEq)).expect(403);
});

test('un nombre con ñ y tildes se guarda bien', async () => {
  const { app, tAd, id, db } = await preparar();
  await request(app).put(`/api/eventos/${id}/rider`).set(auth(tAd))
    .attach('archivo', PDF, { filename: 'rider año nuevo canción.pdf', contentType: 'application/pdf' }).expect(204);
  assert.equal(db.prepare('SELECT rider_nombre FROM eventos WHERE id = ?').get(id).rider_nombre, 'rider año nuevo canción.pdf');
});
