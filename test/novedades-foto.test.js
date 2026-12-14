import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { prepararNovedades } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const binario = (r, cb) => { const d = []; r.on('data', (c) => d.push(c)); r.on('end', () => cb(null, Buffer.concat(d))); };

async function preparar() {
  const ctx = await prepararNovedades();
  ctx.id = (await ctx.crear({})).body.id;
  ctx.archivo = () => ctx.db.prepare('SELECT foto_archivo FROM novedades WHERE id = ?').get(ctx.id)?.foto_archivo;
  ctx.subir = (token, buf, opts) => request(ctx.app).put(`/api/novedades/${ctx.id}/foto`).set(auth(token)).attach('archivo', buf, opts);
  return ctx;
}

test('socio sube foto y el equipo la ve', async () => {
  const { app, tAd, tEq, id, subir } = await preparar();
  await subir(tAd, JPG, { filename: 'sub.jpg', contentType: 'image/jpeg' }).expect(204);
  assert.equal((await request(app).get(`/api/novedades/${id}`).set(auth(tEq))).body.tieneFoto, true);
  const res = await request(app).get(`/api/novedades/${id}/foto`).set(auth(tEq)).buffer(true).parse(binario).expect(200);
  assert.deepEqual(res.body, JPG);
  assert.match(res.headers['content-type'], /image\/jpeg/);
});

test('una foto HEIC se rechaza con 400', async () => {
  const { tAd, subir } = await preparar();
  const res = await subir(tAd, Buffer.from('heic'), { filename: 'IMG_0001.HEIC', contentType: 'image/heic' }).expect(400);
  assert.equal(res.body.error, 'La foto tiene que ser JPG, PNG o WebP');
});

test('más de 10 MB da 413', async () => {
  const { tAd, subir, archivo } = await preparar();
  const res = await subir(tAd, Buffer.alloc(11 * 1024 * 1024), { filename: 'g.jpg', contentType: 'image/jpeg' }).expect(413);
  assert.equal(res.body.error, 'La foto pesa más de 10 MB');
  assert.equal(archivo(), null);
});

test('reemplazar, quitar y borrar la novedad borran el archivo', async () => {
  const { app, tAd, id, subir, archivo, archivosDir } = await preparar();
  await subir(tAd, JPG, { filename: 'a.jpg', contentType: 'image/jpeg' }).expect(204);
  const viejo = join(archivosDir, archivo());
  await subir(tAd, JPG, { filename: 'b.png', contentType: 'image/png' }).expect(204);
  assert.equal(existsSync(viejo), false);
  const segundo = join(archivosDir, archivo());
  await request(app).delete(`/api/novedades/${id}/foto`).set(auth(tAd)).expect(204);
  assert.equal(existsSync(segundo), false);
  await subir(tAd, JPG, { filename: 'c.jpg', contentType: 'image/jpeg' }).expect(204);
  const tercero = join(archivosDir, archivo());
  await request(app).delete(`/api/novedades/${id}`).set(auth(tAd)).expect(204);
  assert.equal(existsSync(tercero), false);
});

test('equipo no puede subir; sin foto da 404', async () => {
  const { app, tEq, id, subir } = await preparar();
  await subir(tEq, JPG, { filename: 'a.jpg', contentType: 'image/jpeg' }).expect(403);
  await request(app).get(`/api/novedades/${id}/foto`).set(auth(tEq)).expect(404);
});
