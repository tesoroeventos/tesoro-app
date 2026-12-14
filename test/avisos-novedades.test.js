import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { abrirDb } from '../src/db.js';
import { mensajeNovedad, avisarAsignados } from '../src/avisos-novedades.js';
import { prepararNovedades, whatsappFalso } from './ayuda.js';

const auth = (t) => ({ Authorization: `Bearer ${t}` });
const silencio = { error() {}, info() {} };

test('mensaje con fecha, urgente y link', () => {
  assert.equal(mensajeNovedad({ tipo: 'Reparar', que: 'cambiar el conector del sub 2', para: '2026-12-18', urgente: true }, 'https://tesoro.app'), [
    'Tesoro Eventos: tenés una novedad nueva.',
    'Reparar: cambiar el conector del sub 2.',
    'Para el Viernes 18/12.',
    'Es urgente.',
    'Entrá a la app para verla: https://tesoro.app',
  ].join('\n'));
});

test('mensaje sin fecha ni link', () => {
  assert.equal(mensajeNovedad({ tipo: 'Retirar', que: 'Buscar las barras LED', para: null, urgente: false }),
    'Tesoro Eventos: tenés una novedad nueva.\nRetirar: Buscar las barras LED.\nEntrá a la app para verla.');
});

function base() {
  const db = abrirDb(':memory:');
  const p = (nombre, telefono, activo = 1) => Number(db.prepare('INSERT INTO personas (nombre, telefono, activo) VALUES (?, ?, ?)').run(nombre, telefono, activo).lastInsertRowid);
  const ids = { nico: p('Nico', '5491100000001'), lean: p('Lean', null), facu: p('Facu', '5491100000003'), valen: p('Valen', '5491100000004', 0) };
  const nov = Number(db.prepare(`INSERT INTO novedades (que, tipo, creada, actualizada) VALUES ('Armar planta', 'Armar', 'x', 'x')`).run().lastInsertRowid);
  return { db, ids, nov };
}

test('avisa a cada asignado y cuenta los que no tienen WhatsApp', async () => {
  const { db, ids, nov } = base();
  const wa = whatsappFalso();
  const r = await avisarAsignados(db, wa, nov, [ids.nico, ids.lean, ids.valen], { log: silencio });
  assert.deepEqual(r, { enviados: ['Nico'], sinAviso: [{ nombre: 'Lean', motivo: 'sin WhatsApp' }, { nombre: 'Valen', motivo: 'dada de baja' }] });
  assert.equal(wa.enviados[0].telefono, '5491100000001');
  assert.match(wa.enviados[0].texto, /^Tesoro Eventos: tenés una novedad nueva\.\nArmar: Armar planta\./);
});

test('si falla uno, el resto sale', async () => {
  const { db, ids, nov } = base();
  const wa = { enviados: [], async enviar(tel) { if (tel === '5491100000001') throw new Error('UltraMsg caído'); this.enviados.push(tel); } };
  const r = await avisarAsignados(db, wa, nov, [ids.nico, ids.facu], { log: silencio });
  assert.deepEqual(r, { enviados: ['Facu'], sinAviso: [{ nombre: 'Nico', motivo: 'UltraMsg caído' }] });
});

test('sin cliente de WhatsApp todos quedan como WhatsApp no configurado', async () => {
  const { db, ids, nov } = base();
  const r = await avisarAsignados(db, null, nov, [ids.nico], { log: silencio });
  assert.deepEqual(r, { enviados: [], sinAviso: [{ nombre: 'Nico', motivo: 'WhatsApp no configurado' }] });
});

test('crear avisa a los asignados', async () => {
  const { crear, idNico, idFacu, whatsapp } = await prepararNovedades({ appUrl: 'https://tesoro.app' });
  const res = await crear({ asignados: [idNico, idFacu] }).expect(201);
  assert.deepEqual(res.body.avisos.enviados.sort(), ['Facu', 'Nico']);
  assert.equal(whatsapp.enviados.length, 2);
  assert.ok(whatsapp.enviados[0].texto.endsWith('https://tesoro.app'));
});

test('editar sin cambiar asignados no reenvía; sumar uno avisa solo a ese', async () => {
  const { app, tAd, crear, idNico, idFacu, whatsapp } = await prepararNovedades();
  const id = (await crear({ asignados: [idNico] })).body.id;
  assert.equal(whatsapp.enviados.length, 1);
  const cuerpo = { que: 'Cambiar conector del sub 2', tipo: 'Reparar' };
  const r1 = await request(app).put(`/api/novedades/${id}`).set(auth(tAd)).send({ ...cuerpo, asignados: [idNico] }).expect(200);
  assert.deepEqual(r1.body.avisos, { enviados: [], sinAviso: [] });
  assert.equal(whatsapp.enviados.length, 1);
  const r2 = await request(app).put(`/api/novedades/${id}`).set(auth(tAd)).send({ ...cuerpo, asignados: [idNico, idFacu] }).expect(200);
  assert.deepEqual(r2.body.avisos.enviados, ['Facu']);
  assert.equal(whatsapp.enviados.length, 2);
  assert.equal(whatsapp.enviados[1].telefono, '5491100000003');
});

test('la persona dada de baja no recibe aviso', async () => {
  const { app, tAd, crear, idNico, whatsapp } = await prepararNovedades();
  const id = (await crear({ asignados: [] })).body.id;
  await request(app).put(`/api/novedades/${id}`).set(auth(tAd)).send({ que: 'x', tipo: 'Otro', asignados: [idNico] }).expect(200);
  assert.equal(whatsapp.enviados.length, 1);
  await request(app).put(`/api/personas/${idNico}`).set(auth(tAd)).send({ activo: 0 }).expect(204);
  const id2 = (await crear({ asignados: [] })).body.id;
  {
    const r = await request(app).put(`/api/novedades/${id2}`).set(auth(tAd)).send({ que: 'x', tipo: 'Otro', asignados: [idNico] });
    assert.equal(r.status, 400);
  }
  assert.equal(whatsapp.enviados.length, 1);
});

test('los avisos salen en paralelo: con UltraMsg lento no se suma la espera de cada uno', async () => {
  const { db, ids, nov } = base();
  const lento = { async enviar() { await new Promise((r) => setTimeout(r, 150)); } };
  const p3 = Number(db.prepare("INSERT INTO personas (nombre, telefono) VALUES ('Teso', '5491100000009')").run().lastInsertRowid);
  const desde2 = Date.now();
  const r2 = await avisarAsignados(db, lento, nov, [ids.nico, ids.facu, p3], { log: silencio });
  assert.equal(r2.enviados.length, 3);
  assert.ok(Date.now() - desde2 < 350, `tardó ${Date.now() - desde2} ms`);
  assert.deepEqual(r2.enviados, ['Nico', 'Facu', 'Teso']);
});
