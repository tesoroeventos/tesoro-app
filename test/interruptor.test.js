// Interruptor del resumen de WhatsApp de lunes y miércoles.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo, whatsappFalso } from './ayuda.js';
import { enviarResumenes } from '../src/avisos.js';

test('apagado no manda nada', async () => {
  const { app, db } = appDePrueba();
  const t = await tokenAdmin(app);
  const adm = (m, u, b) => request(app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  const nico = (await adm('post', '/api/personas', { nombre: 'Nico', telefono: '5491100000001' }).expect(201)).body.id;
  await adm('post', '/api/eventos', { fecha: '2027-03-20', estado: 'Confirmado', tipo: 'Corporativo', personal: [{ persona_id: nico }] }).expect(201);
  assert.equal((await adm('get', '/api/ajustes/resumen').expect(200)).body.encendido, true);
  await adm('put', '/api/ajustes/resumen', { encendido: false }).expect(204);
  assert.equal((await adm('get', '/api/ajustes/resumen')).body.encendido, false);
  const w = whatsappFalso();
  const log = { info: (m) => log.msj.push(m), error: () => {}, msj: [] };
  const r = await enviarResumenes(db, w, '2027-03-15', { pausaMs: 0, log });
  assert.equal(r.apagado, true);
  assert.equal(w.enviados.length, 0);
  assert.ok(log.msj.includes('Resumen de WhatsApp apagado desde Ajustes: no se mandó nada'));
  await adm('put', '/api/ajustes/resumen', { encendido: true }).expect(204);
  assert.equal((await enviarResumenes(db, w, '2027-03-15', { pausaMs: 0, log })).enviados, 1);
});

test('el equipo no lo puede cambiar', async () => {
  const { app } = appDePrueba();
  const t = await tokenEquipo(app);
  await request(app).put('/api/ajustes/resumen').set({ Authorization: `Bearer ${t}` }).send({ encendido: false }).expect(403);
});
