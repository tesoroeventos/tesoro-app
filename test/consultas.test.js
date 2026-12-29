// Consultas del bot de WhatsApp: entran con la clave del bot y avisan por push a los socios.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';

function pushFalso({ falla = null } = {}) {
  return { clavePublica: 'BClavePublica', enviados: [], async enviar(sus, datos) { if (falla) { const e = new Error('x'); e.statusCode = falla; throw e; } this.enviados.push({ endpoint: sus.endpoint, datos }); } };
}
const CONSULTA = { fecha: '2027-02-13', numero: '+54 9 3489 123456', mensaje: 'Hola, ¿tienen libre el sábado 13 para un cumple de 15?', disponibilidad: 'disponible', timestamp: '2026-12-29T11:00:00Z' };
const espera = () => new Promise((r) => setTimeout(r, 20));

async function preparar(opciones = {}) {
  const push = opciones.push ?? pushFalso();
  const ctx = appDePrueba({ push, claveBot: 'clave-del-bot-123', ...opciones });
  ctx.push = push;
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.bot = (b, clave = 'clave-del-bot-123') => request(ctx.app).post('/api/consultas').set(clave ? { 'X-Clave-Bot': clave } : {}).send(b);
  ctx.suscribir = (endpoint = 'https://push.ejemplo/abc') => ctx.adm('post', '/api/push/suscripciones', { endpoint, keys: { p256dh: 'p', auth: 'a' } });
  return ctx;
}

test('la consulta entra, se guarda y avisa a los socios', async () => {
  const { bot, suscribir, push, adm } = await preparar();
  await suscribir().expect(204);
  await suscribir().expect(204); // repetir no duplica
  const { id } = (await bot(CONSULTA).expect(201)).body;
  await espera();
  assert.equal(push.enviados.length, 1);
  assert.equal(push.enviados[0].datos.titulo, 'Consulta por el sábado 13/02');
  assert.match(push.enviados[0].datos.cuerpo, /^Disponible\. Hola, ¿tienen libre/);
  assert.equal(push.enviados[0].datos.url, '/#/consultas');
  const lista = (await adm('get', '/api/consultas').expect(200)).body;
  assert.deepEqual(lista.map((c) => [c.id, c.fecha, c.numero, c.disponibilidad, c.atendida]), [[id, '2027-02-13', '+54 9 3489 123456', 'disponible', false]]);
});

test('sin la clave del bot no entra', async () => {
  const { bot, db } = await preparar();
  assert.equal((await bot(CONSULTA, null).expect(401)).body.error, 'Falta la clave del bot o no es la correcta');
  await bot(CONSULTA, 'otra').expect(401);
  assert.equal(db.prepare('SELECT count(*) n FROM consultas_whatsapp').get().n, 0);
  const sinConfigurar = await preparar({ claveBot: null });
  await sinConfigurar.bot(CONSULTA).expect(503);
});

test('fechas en otros formatos y datos raros', async () => {
  const { bot, adm } = await preparar();
  await bot({ ...CONSULTA, fecha: '13/02/2027' }).expect(201);
  await bot({ ...CONSULTA, fecha: 'el finde largo de carnaval', timestamp: 'cualquiera' }).expect(201);
  await bot({ ...CONSULTA, numero: '' }).expect(400);
  await bot({ ...CONSULTA, mensaje: 'x'.repeat(5000) }).expect(201);
  const lista = (await adm('get', '/api/consultas')).body;
  assert.deepEqual(lista.map((c) => [c.fecha, c.fechaTexto]).slice(0, 2).sort(), [['2027-02-13', null], [null, 'el finde largo de carnaval']].sort());
  assert.ok(lista.every((c) => c.mensaje.length <= 2000));
});

test('una suscripción vencida se borra y el pedido no falla', async () => {
  const { bot, suscribir, db } = await preparar({ push: pushFalso({ falla: 410 }) });
  await suscribir();
  await bot(CONSULTA).expect(201);
  await espera();
  assert.equal(db.prepare('SELECT count(*) n FROM suscripciones_push').get().n, 0);
});

test('sin push configurado igual guarda', async () => {
  const { bot, adm } = await preparar({ push: null });
  await bot(CONSULTA).expect(201);
  assert.equal((await adm('get', '/api/push/clave')).body.publica, null);
  assert.equal((await adm('get', '/api/consultas')).body.length, 1);
});

test('marcar atendida', async () => {
  const { bot, adm } = await preparar();
  const { id } = (await bot(CONSULTA)).body;
  await adm('post', `/api/consultas/${id}/atendida`).expect(204);
  assert.equal((await adm('get', '/api/consultas')).body[0].atendida, true);
  await adm('post', '/api/consultas/999/atendida').expect(404);
});

test('dejar de recibir borra la suscripción', async () => {
  const { adm, suscribir, db } = await preparar();
  await suscribir();
  await adm('delete', '/api/push/suscripciones', { endpoint: 'https://push.ejemplo/abc' }).expect(204);
  assert.equal(db.prepare('SELECT count(*) n FROM suscripciones_push').get().n, 0);
  await adm('post', '/api/push/suscripciones', { endpoint: 'http://no-https', keys: { p256dh: 'p', auth: 'a' } }).expect(400);
});

test('el equipo no ve consultas ni se suscribe', async () => {
  const { app } = await preparar();
  const t = await tokenEquipo(app);
  const eq = (m, u) => request(app)[m](u).set({ Authorization: `Bearer ${t}` });
  await eq('get', '/api/consultas').expect(403);
  await eq('post', '/api/push/suscripciones').expect(403);
  await eq('get', '/api/push/clave').expect(403);
});
