// La charla de WhatsApp queda pegada a la consulta: historial previo + mensajes que siguen (48 h).
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';

const CLAVE = 'clave-del-bot-123';
const push = { clavePublica: 'B', enviados: [], async enviar(s, d) { this.enviados.push(d); } };
const ahora = () => new Date().toISOString();
const CONSULTA = () => ({ fecha: '2027-02-13', numero: '+5493489123456', mensaje: '¿tienen libre el 13/02/2027?', disponibilidad: 'disponible', timestamp: ahora(),
  historial: [{ rol: 'cliente', texto: 'Hola', hora: '2026-12-29T13:58:00Z' }, { rol: 'bot', texto: '¡Hola! ¿Qué evento estás organizando?', hora: '2026-12-29T13:58:05Z' }] });

async function preparar() {
  push.enviados = [];
  const ctx = appDePrueba({ push, claveBot: CLAVE });
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` });
  ctx.bot = (u, b, clave = CLAVE) => request(ctx.app).post(u).set(clave ? { 'X-Clave-Bot': clave } : {}).send(b);
  ctx.conversacion = async (id) => (await ctx.adm('get', '/api/consultas').expect(200)).body.find((c) => c.id === id).conversacion;
  return ctx;
}

test('la consulta guarda la charla previa y suma los mensajes que siguen, en orden', async () => {
  const { bot, conversacion } = await preparar();
  const { id } = (await bot('/api/consultas', CONSULTA()).expect(201)).body;
  assert.deepEqual((await bot('/api/consultas/mensajes', { numero: '+54 9 3489 12-3456', rol: 'bot', texto: 'Ese día está disponible 🎉' }).expect(200)).body, { guardado: true });
  await bot('/api/consultas/mensajes', { numero: '+5493489123456', rol: 'cliente', texto: 'Es un cumple de 15 en Campana, 150 personas' }).expect(200);
  const conv = await conversacion(id);
  assert.deepEqual(conv.map((m) => [m.rol, m.texto]), [
    ['cliente', 'Hola'], ['bot', '¡Hola! ¿Qué evento estás organizando?'],
    ['bot', 'Ese día está disponible 🎉'], ['cliente', 'Es un cumple de 15 en Campana, 150 personas']]);
  assert.ok(conv.every((m) => typeof m.hora === 'string'));
  assert.equal(push.enviados.length <= 1, true, 'los mensajes siguientes no avisan');
});

test('sigue sumando aunque la consulta ya esté atendida', async () => {
  const { bot, adm, conversacion } = await preparar();
  const { id } = (await bot('/api/consultas', { ...CONSULTA(), historial: [] }).expect(201)).body;
  await adm('post', `/api/consultas/${id}/atendida`).expect(204);
  await bot('/api/consultas/mensajes', { numero: '+5493489123456', rol: 'cliente', texto: 'Gracias, espero el presupuesto' }).expect(200);
  assert.deepEqual((await conversacion(id)).map((m) => m.texto), ['Gracias, espero el presupuesto']);
});

test('pasadas las 48 horas, o de un número sin consulta, el mensaje no se guarda', async () => {
  const { bot, db, conversacion } = await preparar();
  const { id } = (await bot('/api/consultas', { ...CONSULTA(), historial: [] }).expect(201)).body;
  assert.deepEqual((await bot('/api/consultas/mensajes', { numero: '+5491100000000', rol: 'cliente', texto: 'hola' }).expect(200)).body, { guardado: false });
  db.prepare('UPDATE consultas_whatsapp SET recibida = ?').run(new Date(Date.now() - 49 * 3600e3).toISOString());
  assert.deepEqual((await bot('/api/consultas/mensajes', { numero: '+5493489123456', rol: 'cliente', texto: 'tarde' }).expect(200)).body, { guardado: false });
  assert.deepEqual(await conversacion(id), []);
});

test('si un mensaje trajo dos fechas, la charla sigue en las dos consultas', async () => {
  const { bot, conversacion } = await preparar();
  const a = (await bot('/api/consultas', { ...CONSULTA(), historial: [] }).expect(201)).body.id;
  const b = (await bot('/api/consultas', { ...CONSULTA(), fecha: '2027-02-20', historial: [] }).expect(201)).body.id;
  await bot('/api/consultas/mensajes', { numero: '+5493489123456', rol: 'cliente', texto: 'Mejor el 20' }).expect(200);
  assert.deepEqual((await conversacion(a)).map((m) => m.texto), ['Mejor el 20']);
  assert.deepEqual((await conversacion(b)).map((m) => m.texto), ['Mejor el 20']);
});

test('mensajes mal armados o sin clave se rechazan, y el historial descarta lo que no sirve', async () => {
  const { bot, conversacion } = await preparar();
  const { id } = (await bot('/api/consultas', { ...CONSULTA(), historial: [{ rol: 'x', texto: 'raro' }, { rol: 'cliente', texto: '   ' }, 'nada', { rol: 'cliente', texto: 'ok' }] }).expect(201)).body;
  assert.deepEqual((await conversacion(id)).map((m) => m.texto), ['ok']);
  await bot('/api/consultas/mensajes', { numero: '+5493489123456', rol: 'cliente', texto: 'x' }, null).expect(401);
  assert.equal((await bot('/api/consultas/mensajes', { numero: '+5493489123456', rol: 'otro', texto: 'x' }).expect(400)).body.error, 'El mensaje llegó mal armado');
  assert.equal((await bot('/api/consultas/mensajes', { numero: '+5493489123456', rol: 'cliente', texto: '' }).expect(400)).body.error, 'El mensaje llegó mal armado');
});

test('el equipo no ve las consultas ni sus charlas', async () => {
  const { app } = await preparar();
  const t = await tokenEquipo(app);
  await request(app).get('/api/consultas').set({ Authorization: `Bearer ${t}` }).expect(403);
});

test('una consulta con una charla larga (más de 100 kb) igual entra', async () => {
  const { bot, conversacion } = await preparar();
  const largo = 'ñandú 🎉 '.repeat(800);
  const historial = Array.from({ length: 20 }, (_, i) => ({ rol: i % 2 ? 'bot' : 'cliente', texto: largo }));
  const { id } = (await bot('/api/consultas', { ...CONSULTA(), historial }).expect(201)).body;
  assert.equal((await conversacion(id)).length, 20);
});
