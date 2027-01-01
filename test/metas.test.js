// Metas del año: solo socios, avance por pasos o a mano, concluidas, pasar de año.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';
import { crearAdmin } from '../src/auth.js';
import { hoyAR } from '../src/fechas.js';

const ANIO = Number(hoyAR().slice(0, 4));

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  await crearAdmin(ctx.db, 'lucas', 'Lucas', 'clave-lucas');
  ctx.idMatias = ctx.db.prepare("SELECT id FROM admins WHERE usuario = 'matias'").get().id;
  ctx.idLucas = ctx.db.prepare("SELECT id FROM admins WHERE usuario = 'lucas'").get().id;
  ctx.idNico = Number(ctx.db.prepare("INSERT INTO personas (nombre) VALUES ('Nico')").run().lastInsertRowid);
  ctx.adm = (m, u, b) => request(ctx.app)[m](`/api${u}`).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.nueva = async (b) => (await ctx.adm('post', '/metas', { titulo: 'Terminar la app de iluminación', categoria: 'Empresa', ...b }).expect(201)).body.id;
  ctx.lista = async (anio = ANIO) => (await ctx.adm('get', `/metas?anio=${anio}`).expect(200)).body;
  ctx.meta = async (id) => (await ctx.adm('get', `/metas/${id}`).expect(200)).body;
  return ctx;
}

test('una meta nueva queda en el año actual con sus datos', async () => {
  const { nueva, meta, idLucas, idNico } = await preparar();
  const id = await nueva({ titulo: 'Capacitar a Nico en consola', categoria: 'Personal', responsableId: idLucas, personaId: idNico, fechaLimite: `${ANIO}-06-30` });
  const m = await meta(id);
  assert.equal(m.anio, ANIO);
  assert.equal(m.titulo, 'Capacitar a Nico en consola');
  assert.equal(m.categoria, 'Personal');
  assert.deepEqual(m.responsable, { id: idLucas, nombre: 'Lucas' });
  assert.deepEqual(m.persona, { id: idNico, nombre: 'Nico' });
  assert.equal(m.fechaLimite, `${ANIO}-06-30`);
  assert.equal(m.avance, 0);
  assert.equal(m.porPasos, false);
  assert.equal(m.concluida, false);
  assert.deepEqual(m.pasos, []);
  assert.deepEqual(m.notas, []);
});

test('con pasos, el avance sale de los pasos hechos; sin pasos, va a mano', async () => {
  const { nueva, meta, adm } = await preparar();
  const id = await nueva();
  await adm('put', `/metas/${id}/avance`, { avance: 40 }).expect(204);
  assert.equal((await meta(id)).avance, 40);
  const pasos = [];
  for (const texto of ['Editor de escenas', 'Probar en un evento', 'Pasarle la app a Nico']) pasos.push((await adm('post', `/metas/${id}/pasos`, { texto }).expect(201)).body.id);
  let m = await meta(id);
  assert.equal(m.porPasos, true);
  assert.equal(m.avance, 0);
  assert.deepEqual(m.pasos.map((p) => p.texto), ['Editor de escenas', 'Probar en un evento', 'Pasarle la app a Nico']);
  await adm('patch', `/metas/${id}/pasos/${pasos[0]}`, { hecho: true }).expect(204);
  m = await meta(id);
  assert.equal(m.avance, 33);
  assert.deepEqual(m.pasosResumen, { hechos: 1, total: 3 });
  assert.equal((await adm('put', `/metas/${id}/avance`, { avance: 80 }).expect(409)).body.error, 'Esta meta tiene pasos: el avance sale de los pasos hechos');
  await adm('delete', `/metas/${id}/pasos/${pasos[1]}`).expect(204);
  await adm('delete', `/metas/${id}/pasos/${pasos[2]}`).expect(204);
  assert.equal((await meta(id)).avance, 100);
  await adm('delete', `/metas/${id}/pasos/${pasos[0]}`).expect(204);
  m = await meta(id);
  assert.equal(m.porPasos, false);
  assert.equal(m.avance, 40, 'sin pasos vuelve al avance a mano');
});

test('el resumen del año cuenta las concluidas como 100% y separa por año', async () => {
  const { nueva, lista, adm } = await preparar();
  const a = await nueva();
  const b = await nueva({ titulo: 'Ordenar el depósito' });
  await adm('put', `/metas/${a}/avance`, { avance: 50 }).expect(204);
  await adm('post', `/metas/${b}/concluir`).expect(204);
  const l = await lista();
  assert.deepEqual(l.resumen, { avance: 75, concluidas: 1, total: 2 });
  assert.equal(l.anio, ANIO);
  assert.ok(l.anios.includes(ANIO));
  const mb = l.metas.find((m) => m.id === b);
  assert.equal(mb.concluida, true);
  assert.match(mb.concluidaEn, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual((await lista(ANIO + 1)).metas, []);
  assert.deepEqual((await lista(ANIO + 1)).resumen, { avance: 0, concluidas: 0, total: 0 });
  await adm('post', `/metas/${b}/reabrir`).expect(204);
  assert.equal((await lista()).metas.find((m) => m.id === b).concluida, false);
});

test('fecha límite pasada y abierta queda vencida; concluida no', async () => {
  const { nueva, lista, adm } = await preparar();
  const id = await nueva({ fechaLimite: '2020-01-10' });
  assert.equal((await lista()).metas[0].vencida, true);
  await adm('post', `/metas/${id}/concluir`).expect(204);
  assert.equal((await lista()).metas[0].vencida, false);
});

test('notas de avance con fecha, de la más nueva a la más vieja', async () => {
  const { nueva, meta, adm } = await preparar();
  const id = await nueva();
  await adm('post', `/metas/${id}/notas`, { texto: 'Arrancamos', fecha: `${ANIO - 1}-01-05` }).expect(201);
  const n2 = (await adm('post', `/metas/${id}/notas`, { texto: 'Hizo el curso de M32', fecha: `${ANIO - 1}-03-15` }).expect(201)).body.id;
  const sinFecha = (await adm('post', `/metas/${id}/notas`, { texto: 'Hoy' }).expect(201)).body.id;
  let m = await meta(id);
  assert.deepEqual(m.notas.map((n) => n.texto), ['Hoy', 'Hizo el curso de M32', 'Arrancamos']);
  assert.equal(m.notas[0].fecha, hoyAR());
  assert.equal(m.notas[0].autor, 'Matias');
  await adm('delete', `/metas/${id}/notas/${n2}`).expect(204);
  m = await meta(id);
  assert.deepEqual(m.notas.map((n) => n.id), [sinFecha, m.notas[1].id]);
  assert.equal(m.notas.length, 2);
});

test('pasar al año siguiente conserva pasos y notas; una concluida no se pasa', async () => {
  const { nueva, meta, adm, lista } = await preparar();
  const id = await nueva();
  await adm('post', `/metas/${id}/pasos`, { texto: 'Editor' }).expect(201);
  await adm('post', `/metas/${id}/notas`, { texto: 'Quedó a medias' }).expect(201);
  await adm('post', `/metas/${id}/pasar`).expect(204);
  const m = await meta(id);
  assert.equal(m.anio, ANIO + 1);
  assert.equal(m.pasos.length, 1);
  assert.equal(m.notas.length, 1);
  assert.deepEqual((await lista()).metas, []);
  assert.ok((await lista()).anios.includes(ANIO + 1));
  await adm('post', `/metas/${id}/concluir`).expect(204);
  assert.equal((await adm('post', `/metas/${id}/pasar`).expect(409)).body.error, 'La meta ya está concluida');
});

test('editar y borrar una meta', async () => {
  const { nueva, meta, adm, idMatias } = await preparar();
  const id = await nueva();
  await adm('post', `/metas/${id}/pasos`, { texto: 'Editor' }).expect(201);
  await adm('put', `/metas/${id}`, { titulo: 'App de luces terminada', categoria: 'Empresa', responsableId: idMatias, personaId: null, fechaLimite: '' }).expect(204);
  const m = await meta(id);
  assert.equal(m.titulo, 'App de luces terminada');
  assert.deepEqual(m.responsable, { id: idMatias, nombre: 'Matias' });
  assert.equal(m.fechaLimite, null);
  await adm('delete', `/metas/${id}`).expect(204);
  await adm('get', `/metas/${id}`).expect(404);
});

test('si se borra la persona del equipo, la meta queda sin persona', async () => {
  const { nueva, meta, db, idNico } = await preparar();
  const id = await nueva({ categoria: 'Personal', personaId: idNico });
  db.prepare('DELETE FROM personas WHERE id = ?').run(idNico);
  assert.equal((await meta(id)).persona, null);
});

test('datos mal cargados se rechazan con un mensaje claro', async () => {
  const { adm, nueva } = await preparar();
  const mal = async (b, error) => assert.equal((await adm('post', '/metas', { titulo: 'X', categoria: 'Empresa', ...b }).expect(400)).body.error, error);
  await mal({ titulo: '  ' }, 'Falta el título de la meta');
  await mal({ categoria: 'Otra' }, 'La meta tiene que ser de Empresa o de Personal');
  await mal({ fechaLimite: '2027-02-31' }, 'La fecha límite no es válida');
  await mal({ responsableId: 999 }, 'Ese socio no existe');
  await mal({ personaId: 999 }, 'Esa persona no existe');
  const id = await nueva();
  for (const avance of [-5, 101, 'mucho', 33.5]) {
    assert.equal((await adm('put', `/metas/${id}/avance`, { avance }).expect(400)).body.error, 'El avance va de 0 a 100');
  }
  assert.equal((await adm('post', `/metas/${id}/pasos`, { texto: '' }).expect(400)).body.error, 'Falta el texto del paso');
  assert.equal((await adm('post', `/metas/${id}/notas`, { texto: '' }).expect(400)).body.error, 'Falta el texto de la nota');
  assert.equal((await adm('post', `/metas/${id}/notas`, { texto: 'x', fecha: 'ayer' }).expect(400)).body.error, 'La fecha no es válida');
  await adm('patch', `/metas/${id}/pasos/999`, { hecho: true }).expect(404);
  await adm('post', '/metas/999/concluir').expect(404);
});

test('el equipo no ve ni toca las metas', async () => {
  const { app, nueva } = await preparar();
  const id = await nueva();
  const t = await tokenEquipo(app);
  const eq = (m, u) => request(app)[m](`/api${u}`).set({ Authorization: `Bearer ${t}` });
  await eq('get', '/metas').expect(403);
  await eq('get', `/metas/${id}`).expect(403);
  await eq('post', '/metas').expect(403);
});

test('una meta nueva puede ir al año que viene; a un año pasado no', async () => {
  const { adm, meta, nueva } = await preparar();
  const id = await nueva({ anio: ANIO + 1 });
  assert.equal((await meta(id)).anio, ANIO + 1);
  assert.equal((await adm('post', '/metas', { titulo: 'X', categoria: 'Empresa', anio: ANIO - 1 }).expect(400)).body.error, 'La meta tiene que ser de este año o de uno que viene');
});

test('pasar una meta de un año viejo la trae al año actual', async () => {
  const { nueva, meta, adm, db } = await preparar();
  const id = await nueva();
  db.prepare('UPDATE metas SET anio = ? WHERE id = ?').run(ANIO - 2, id);
  await adm('post', `/metas/${id}/pasar`).expect(204);
  assert.equal((await meta(id)).anio, ANIO);
});

test('ids y tildes con tipos raros se rechazan', async () => {
  const { adm, nueva } = await preparar();
  for (const responsableId of [true, [1], 1.5, 'uno']) {
    assert.equal((await adm('post', '/metas', { titulo: 'X', categoria: 'Empresa', responsableId }).expect(400)).body.error, 'Ese socio no existe');
  }
  assert.equal((await adm('post', '/metas', { titulo: 'X', categoria: 'Empresa', personaId: true }).expect(400)).body.error, 'Esa persona no existe');
  const id = await nueva();
  const paso = (await adm('post', `/metas/${id}/pasos`, { texto: 'A' }).expect(201)).body.id;
  assert.equal((await adm('patch', `/metas/${id}/pasos/${paso}`, { hecho: 'false' }).expect(400)).body.error, 'Hecho tiene que ser sí o no');
});
