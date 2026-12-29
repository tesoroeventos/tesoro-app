// Revisión final de consultas y push.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { generateVAPIDKeys } from 'web-push';
import { appDePrueba, tokenAdmin } from './ayuda.js';
import { crearPush } from '../src/push.js';
import { crearAdmin } from '../src/auth.js';

test('una configuración de push mal cargada no tumba el servidor', () => {
  const k = generateVAPIDKeys();
  assert.equal(crearPush({ publica: 'basura', privada: k.privateKey, asunto: 'https://tesoro.ejemplo' }), null);
  assert.equal(crearPush({ publica: k.publicKey, privada: k.privateKey, asunto: 'http://sin-https' }), null);
  assert.ok(crearPush({ publica: `${k.publicKey}\n`, privada: ` ${k.privateKey} `, asunto: 'tesoro-app.up.railway.app' }));
  assert.equal(crearPush({ publica: k.publicKey, privada: k.privateKey, asunto: undefined }), null);
});

function pushFalso() {
  return { clavePublica: 'B', enviados: [], async enviar(sus, datos) { this.enviados.push({ endpoint: sus.endpoint, datos }); } };
}
async function preparar() {
  const push = pushFalso();
  const ctx = appDePrueba({ push, claveBot: 'clave-del-bot-123' });
  ctx.push = push;
  ctx.token = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${ctx.token}` }).send(b);
  ctx.bot = (b) => request(ctx.app).post('/api/consultas').set({ 'X-Clave-Bot': 'clave-del-bot-123' }).send(b);
  return ctx;
}
const espera = () => new Promise((r) => setTimeout(r, 20));

test('la suscripción queda a nombre del socio y cambiar su clave la borra', async () => {
  const { adm, db } = await preparar();
  await adm('post', '/api/push/suscripciones', { endpoint: 'https://push.ejemplo/1', keys: { p256dh: 'p', auth: 'a' } }).expect(204);
  const fila = db.prepare('SELECT admin_id FROM suscripciones_push').get();
  assert.ok(fila.admin_id);
  const usuario = db.prepare('SELECT usuario FROM admins WHERE id = ?').get(fila.admin_id).usuario;
  await crearAdmin(db, usuario, 'Matias', 'clave-nueva-larga');
  assert.equal(db.prepare('SELECT count(*) n FROM suscripciones_push').get().n, 0);
});

test('salir borra la suscripción de ese celular', async () => {
  const { adm, db } = await preparar();
  await adm('post', '/api/push/suscripciones', { endpoint: 'https://push.ejemplo/1', keys: { p256dh: 'p', auth: 'a' } }).expect(204);
  await adm('post', '/api/salir', { endpointPush: 'https://push.ejemplo/1' }).expect(204);
  assert.equal(db.prepare('SELECT count(*) n FROM suscripciones_push').get().n, 0);
});

test('solo avisa a suscripciones de socios que existen', async () => {
  const { bot, push, db } = await preparar();
  db.prepare("INSERT INTO suscripciones_push (endpoint, p256dh, auth, admin_id, creado) VALUES ('https://push.ejemplo/huerfana', 'p', 'a', 9999, 'x')").run();
  await bot({ numero: '123', fecha: '2027-02-13', mensaje: 'hola' }).expect(201);
  await espera();
  assert.equal(push.enviados.length, 0);
});

test('título cuando la fecha no se entiende', async () => {
  const { adm, bot, push } = await preparar();
  await adm('post', '/api/push/suscripciones', { endpoint: 'https://push.ejemplo/1', keys: { p256dh: 'p', auth: 'a' } });
  await bot({ numero: '123', fecha: 'el finde largo', mensaje: 'hola' }).expect(201);
  await bot({ numero: '123', mensaje: 'hola' }).expect(201);
  await espera();
  assert.deepEqual(push.enviados.map((e) => e.datos.titulo), ['Consulta de WhatsApp: el finde largo', 'Consulta de WhatsApp']);
});
