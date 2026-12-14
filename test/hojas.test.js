// Hoja de ruta: borrador, publicar, cambios, catálogos y permisos.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';
import { construirResumenes } from '../src/avisos.js';
import { hojaVacia } from '../public/hoja/comun.js';

async function preparar() {
  const ctx = appDePrueba();
  const tAd = await tokenAdmin(ctx.app);
  const tEq = await tokenEquipo(ctx.app);
  ctx.adm = (m, url, body) => request(ctx.app)[m](url).set({ Authorization: `Bearer ${tAd}` }).send(body);
  ctx.eq = (m, url, body) => request(ctx.app)[m](url).set({ Authorization: `Bearer ${tEq}` }).send(body);
  ctx.nico = (await ctx.adm('post', '/api/personas', { nombre: 'Nico', telefono: '5491100000001' }).expect(201)).body.id;
  ctx.evento = async (body = {}) => (await ctx.adm('post', '/api/eventos', {
    fecha: '2027-03-20', estado: 'Confirmado', tipo: 'Corporativo', lugar: 'Tecmaco', personal: [{ persona_id: ctx.nico }], ...body,
  }).expect(201)).body.id;
  ctx.conHoja = async () => { const id = await ctx.evento(); await ctx.adm('post', `/api/eventos/${id}/hoja`).expect(201); return id; };
  ctx.guardar = async (id, cambios) => {
    const g = (await ctx.adm('get', `/api/eventos/${id}/hoja`).expect(200)).body;
    return ctx.adm('put', `/api/eventos/${id}/hoja`, { version: g.version, contenido: { ...g.borrador, ...cambios } });
  };
  return ctx;
}

test('crear, editar con versión y conflicto', async () => {
  const { adm, evento } = await preparar();
  const id = await evento();
  assert.equal((await adm('post', `/api/eventos/${id}/hoja`).expect(201)).body.version, 1);
  await adm('post', `/api/eventos/${id}/hoja`).expect(409);
  const r = await adm('put', `/api/eventos/${id}/hoja`, { version: 1, contenido: { ...hojaVacia(), direccion: 'Ruta 9 km 80' } }).expect(200);
  assert.equal(r.body.version, 2);
  const c = await adm('put', `/api/eventos/${id}/hoja`, { version: 1, contenido: { ...hojaVacia(), direccion: 'otra' } }).expect(409);
  assert.equal(c.body.contenido.direccion, 'Ruta 9 km 80');
  assert.equal(c.body.version, 2);
});

test('el equipo no ve el borrador', async () => {
  const { adm, eq, conHoja, guardar } = await preparar();
  const id = await conHoja();
  await eq('get', `/api/eventos/${id}/hoja`).expect(404);
  await guardar(id, { direccion: 'publicada' });
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  await guardar(id, { direccion: 'nueva' });
  const r = (await eq('get', `/api/eventos/${id}/hoja`).expect(200)).body;
  assert.equal(r.hoja.direccion, 'publicada');
  assert.equal('borrador' in r, false);
  assert.equal(r.evento.monto, undefined);
});

test('publicar anota cambios', async () => {
  const { adm, conHoja, guardar } = await preparar();
  const id = await conHoja();
  assert.deepEqual((await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200)).body.cambios, ['Hoja de ruta publicada']);
  await guardar(id, { direccion: 'Ruta 9' });
  assert.equal((await adm('get', `/api/eventos/${id}/hoja`)).body.hayCambios, true);
  const r = (await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200)).body;
  assert.ok(r.cambios.includes('Dirección: sin definir → Ruta 9'));
  assert.deepEqual((await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200)).body.cambios, []);
  const g = (await adm('get', `/api/eventos/${id}/hoja`)).body;
  assert.equal(g.cambios.length, 2);
  assert.equal(g.cambios[0].texto, 'Dirección: sin definir → Ruta 9');
  assert.equal(g.versionPub, 2);
});

test('despublicar y borrar', async () => {
  const { adm, eq, conHoja } = await preparar();
  const id = await conHoja();
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  await adm('post', `/api/eventos/${id}/hoja/despublicar`).expect(204);
  await eq('get', `/api/eventos/${id}/hoja`).expect(404);
  assert.equal((await adm('get', `/api/eventos/${id}/hoja`)).body.publicada, false);
  await adm('delete', `/api/eventos/${id}/hoja`).expect(204);
  await adm('get', `/api/eventos/${id}/hoja`).expect(404);
});

test('cambiar la fecha del evento no anota cambios', async () => {
  const { adm, conHoja } = await preparar();
  const id = await conHoja();
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  const ev = (await adm('get', `/api/eventos/${id}`)).body;
  await adm('put', `/api/eventos/${id}`, { ...ev, fecha: '2027-04-02', personal: ev.personal.map((p) => ({ persona_id: p.id })) }).expect(204);
  const g = (await adm('get', `/api/eventos/${id}/hoja`)).body;
  assert.equal(g.hayCambios, false);
  assert.equal(g.evento.fecha, '2027-04-02');
});

test('duplicar copia el borrador sin publicar', async () => {
  const { adm, eq, conHoja, evento, guardar } = await preparar();
  const id = await conHoja();
  await guardar(id, { direccion: 'Salón X' });
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  const destino = await evento({ fecha: '2027-05-01' });
  await adm('post', `/api/eventos/${id}/hoja/duplicar`, { destino }).expect(201);
  const g = (await adm('get', `/api/eventos/${destino}/hoja`)).body;
  assert.equal(g.borrador.direccion, 'Salón X');
  assert.equal(g.publicada, false);
  await eq('get', `/api/eventos/${destino}/hoja`).expect(404);
  await adm('post', `/api/eventos/${id}/hoja/duplicar`, { destino }).expect(409);
  await adm('post', `/api/eventos/${id}/hoja/duplicar`, { destino: 9999 }).expect(404);
});

test('catálogo con baja lógica', async () => {
  const { adm, eq, conHoja, guardar } = await preparar();
  const luz = (await adm('post', '/api/catalogos/luces', { nombre: 'Beam', sigla: 'B', color: '#7F77DD' }).expect(201)).body.id;
  const id = await conHoja();
  await guardar(id, { estructuras: [{ id: 'e1', nombre: 'Truss', tipo: 'truss', largo: 6, aparejos: 2, fx: [{ id: 'f1', lib: luz, u: 1, a: 1 }] }] });
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  await adm('delete', `/api/catalogos/luces/${luz}`).expect(204);
  assert.deepEqual((await adm('get', '/api/catalogos/luces')).body, []);
  const r = (await eq('get', `/api/eventos/${id}/hoja`)).body;
  assert.equal(r.catalogos.luces[0].nombre, 'Beam');
  const g = (await adm('get', `/api/eventos/${id}/hoja`)).body;
  assert.equal(g.catalogos.luces.find((l) => l.id === luz).nombre, 'Beam');
  await adm('put', `/api/catalogos/luces/${luz}`, { nombre: 'Beam 9R', sigla: 'B', color: 'rojo' }).expect(400);
});

test('catálogos de equipos y vehículos', async () => {
  const { adm } = await preparar();
  await adm('post', '/api/catalogos/equipos', { categoria: 'Soportes', nombre: 'Pie de micrófono' }).expect(201);
  await adm('post', '/api/catalogos/equipos', { categoria: 'Inventada', nombre: 'x' }).expect(400);
  const v = (await adm('post', '/api/catalogos/vehiculos', { nombre: 'Sprinter blanca', patente: 'ab123cd', notas: '' }).expect(201)).body.id;
  await adm('put', `/api/catalogos/vehiculos/${v}`, { nombre: 'Sprinter', patente: 'AB123CD', notas: 'Cabe la pantalla' }).expect(204);
  assert.equal((await adm('get', '/api/catalogos/vehiculos')).body[0].notas, 'Cabe la pantalla');
  await adm('get', '/api/catalogos/otros').expect(404);
});

test('normaliza lo que llega', async () => {
  const { adm, conHoja } = await preparar();
  const id = await conHoja();
  await adm('put', `/api/eventos/${id}/hoja`, { version: 1, contenido: { ...hojaVacia(), monto: 9, plano: { ancho: 10, largo: 10, fondo: 'javascript:x', items: [] } } }).expect(200);
  const g = (await adm('get', `/api/eventos/${id}/hoja`)).body;
  assert.equal('monto' in g.borrador, false);
  assert.equal(g.borrador.plano.fondo, null);
  await adm('put', `/api/eventos/${id}/hoja`, { version: 2 }).expect(400);
});

test('una hoja muy pesada da un error claro', async () => {
  const { adm, conHoja } = await preparar();
  const id = await conHoja();
  const r = await adm('put', `/api/eventos/${id}/hoja`, { version: 1, contenido: { ...hojaVacia(), direccion: 'x'.repeat(3_200_000) } }).expect(413);
  assert.match(r.body.error, /pesada/);
});

test('el equipo no puede escribir', async () => {
  const { eq, evento, conHoja } = await preparar();
  const id = await evento();
  await eq('post', `/api/eventos/${id}/hoja`).expect(403);
  const h = await conHoja();
  await eq('put', `/api/eventos/${h}/hoja`, { version: 1, contenido: hojaVacia() }).expect(403);
  await eq('post', `/api/eventos/${h}/hoja/publicar`).expect(403);
  await eq('delete', `/api/eventos/${h}/hoja`).expect(403);
  await eq('get', '/api/catalogos/luces').expect(403);
  await eq('post', '/api/catalogos/luces', { nombre: 'x', sigla: 'x', color: '#000000' }).expect(403);
});

test('borrar el evento borra la hoja', async () => {
  const { adm, db, conHoja } = await preparar();
  const id = await conHoja();
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  await adm('delete', `/api/eventos/${id}`).expect(204);
  assert.equal(db.prepare('SELECT count(*) n FROM hojas_ruta').get().n, 0);
  assert.equal(db.prepare('SELECT count(*) n FROM hoja_cambios').get().n, 0);
});

test('el resumen de WhatsApp avisa la hoja publicada', async () => {
  const { adm, db, conHoja, evento } = await preparar();
  const con = await conHoja();
  await evento({ tipo: 'Casamiento', fecha: '2027-03-21' });
  const sinPublicar = construirResumenes(db, '2027-03-15')[0].mensaje;
  assert.equal(sinPublicar.includes('hoja de ruta'), false);
  await adm('post', `/api/eventos/${con}/hoja/publicar`).expect(200);
  const msg = construirResumenes(db, '2027-03-15')[0].mensaje;
  assert.equal(msg.split('🗺️ Tiene hoja de ruta: mirala en la app').length - 1, 1);
  assert.ok(msg.indexOf('Tiene hoja de ruta') < msg.indexOf('Casamiento'));
});

test('flags del evento', async () => {
  const { adm, eq, conHoja } = await preparar();
  const id = await conHoja();
  assert.equal((await adm('get', `/api/eventos/${id}`)).body.hoja, 'borrador');
  assert.equal((await eq('get', `/api/eventos/${id}`)).body.tieneHoja, false);
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  assert.equal((await adm('get', `/api/eventos/${id}`)).body.hoja, 'publicada');
  const e = (await eq('get', `/api/eventos/${id}`)).body;
  assert.equal(e.tieneHoja, true);
  assert.equal('hoja' in e, false);
  assert.equal((await eq('get', '/api/eventos')).body.find((x) => x.id === id).tieneHoja, true);
});

test('el socio puede ver la hoja como la ve el equipo', async () => {
  const { adm, conHoja, guardar } = await preparar();
  const id = await conHoja();
  await adm('get', `/api/eventos/${id}/hoja?como=equipo`).expect(404);
  await guardar(id, { direccion: 'publicada' });
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  await guardar(id, { direccion: 'borrador nuevo' });
  const r = (await adm('get', `/api/eventos/${id}/hoja?como=equipo`).expect(200)).body;
  assert.equal(r.hoja.direccion, 'publicada');
  assert.equal('borrador' in r, false);
});

test('cambios que no figuran en el resumen igual se publican', async () => {
  const { adm, eq, conHoja, guardar } = await preparar();
  const id = await conHoja();
  await guardar(id, { estructuras: [{ id: 'e1', nombre: 'Truss', tipo: 'truss', largo: 6, aparejos: 2, fx: [] }] });
  await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200);
  await guardar(id, { estructuras: [{ id: 'e1', nombre: 'Truss', tipo: 'truss', largo: 12, aparejos: 4, fx: [] }] });
  assert.equal((await adm('get', `/api/eventos/${id}/hoja`)).body.hayCambios, true);
  const r = (await adm('post', `/api/eventos/${id}/hoja/publicar`).expect(200)).body;
  assert.deepEqual(r.cambios, ['Otros cambios en la hoja']);
  assert.equal((await eq('get', `/api/eventos/${id}/hoja`)).body.hoja.estructuras[0].largo, 12);
});
