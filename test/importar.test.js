// Carga de paquetes preparados desde las planillas.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo } from './ayuda.js';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.nico = (await ctx.adm('post', '/api/personas', { nombre: 'Nico' }).expect(201)).body.id;
  await ctx.adm('post', '/api/personas', { nombre: 'Matías', es_socio: 1 }).expect(201);
  await ctx.adm('post', '/api/personas', { nombre: 'Lucas', es_socio: 1 }).expect(201);
  ctx.cuenta = (sql = 'SELECT count(*) n FROM eventos') => ctx.db.prepare(sql).get().n;
  return ctx;
}

const agenda = () => ({
  version: 1, origen: 'agenda-2026', gastosGenerales: [],
  eventos: [
    { fecha: '2026-12-26', estado: 'Confirmado', tipo: 'Los Garfios', cliente: 'Dani', lugar: 'Iriart', servicio: 'Sonido + Iluminación', observaciones: 'Iriart 571', personal: [{ nombre: 'nico' }, { nombre: 'Kevin' }], cobros: [], gastos: [] },
    { fecha: '2026-12-20', estado: 'Cancelado', tipo: 'Bandas Lunar', personal: [{ nombre: 'Matias' }], cobros: [], gastos: [] },
  ],
});

const finanzas = () => ({
  version: 1, origen: 'finanzas-2026', finanzasDesde: '2026-01-01',
  eventos: [
    { fecha: '2026-03-10', estado: 'Confirmado', tipo: 'Tabula Bon Jovi', monto: 1000000, personal: [{ nombre: 'Nico', monto: 150000, pagadoEn: '2026-03-12' }, { nombre: 'Nicolas Viejo', monto: 80000 }], cobros: [{ fecha: '2026-03-10', monto: 1000000, nota: 'De la planilla' }], gastos: [{ concepto: 'Comida', monto: 20000 }] },
    { fecha: '2026-03-20', estado: 'Confirmado', tipo: 'Madison', monto: 480000, personal: [], cobros: [], gastos: [] },
  ],
  gastosGenerales: [{ fecha: '2026-03-18', concepto: 'Monotributo', categoria: 'Impuestos', monto: 100000, pagadoPor: null }],
});

test('agenda: carga eventos con personal y anota los que faltan', async () => {
  const { adm, db } = await preparar();
  const p = (await adm('post', '/api/importar/previa', { paquete: agenda() }).expect(200)).body;
  assert.equal(p.eventos, 2);
  assert.deepEqual(p.nombresFaltantes, ['Kevin']);
  const r = (await adm('post', '/api/importar', { paquete: agenda() }).expect(200)).body;
  assert.equal(r.eventos, 2);
  const ev = db.prepare("SELECT * FROM eventos WHERE tipo = 'Los Garfios'").get();
  assert.equal(ev.origen, 'agenda-2026');
  assert.ok(ev.observaciones.endsWith('Personal sin cargar en la app: Kevin'));
  assert.ok(ev.observaciones.startsWith('Iriart 571'));
  const gente = db.prepare('SELECT p.nombre FROM asignaciones a JOIN personas p ON p.id = a.persona_id WHERE a.evento_id = ?').all(ev.id).map((x) => x.nombre);
  assert.deepEqual(gente, ['Nico']);
  assert.equal(db.prepare("SELECT count(*) n FROM personas WHERE nombre = 'Kevin'").get().n, 0);
  // "Matias" sin tilde encuentra a "Matías"
  const lunar = db.prepare("SELECT id FROM eventos WHERE tipo = 'Bandas Lunar'").get();
  assert.equal(db.prepare('SELECT count(*) n FROM asignaciones WHERE evento_id = ?').get(lunar.id).n, 1);
});

test('volver a cargar no duplica', async () => {
  const { adm, cuenta } = await preparar();
  await adm('post', '/api/importar', { paquete: agenda() }).expect(200);
  const p = (await adm('post', '/api/importar/previa', { paquete: agenda() })).body;
  assert.equal(p.reemplaza.eventos, 2);
  await adm('post', '/api/importar', { paquete: agenda() }).expect(200);
  assert.equal(cuenta(), 2);
});

test('avisa lo que se pierde', async () => {
  const { adm, db } = await preparar();
  await adm('post', '/api/importar', { paquete: agenda() }).expect(200);
  const id = db.prepare("SELECT id FROM eventos WHERE tipo = 'Los Garfios'").get().id;
  await adm('post', `/api/eventos/${id}/hoja`).expect(201);
  const p = (await adm('post', '/api/importar/previa', { paquete: agenda() })).body;
  assert.deepEqual(p.reemplaza.conCosasDeLaApp.map((x) => x.tipo), ['Los Garfios']);
  assert.ok(p.reemplaza.conCosasDeLaApp[0].que.includes('hoja de ruta'));
});

test('duplicado de agenda', async () => {
  const { adm, cuenta } = await preparar();
  await adm('post', '/api/eventos', { fecha: '2026-12-26', estado: 'Confirmado', tipo: 'los garfíos', personal: [] }).expect(201);
  const p = (await adm('post', '/api/importar/previa', { paquete: agenda() })).body;
  assert.deepEqual(p.duplicados, [{ fecha: '2026-12-26', tipo: 'Los Garfios' }]);
  await adm('post', '/api/importar', { paquete: agenda() }).expect(200);
  assert.equal(cuenta(), 2);
});

test('finanzas: cobros, pagos y personas', async () => {
  const { adm, db, cuenta } = await preparar();
  await adm('post', '/api/importar', { paquete: agenda() }).expect(200);
  const p = (await adm('post', '/api/importar/previa', { paquete: finanzas() })).body;
  assert.equal(p.reemplaza.eventos, 2); // los de agenda-2026
  const r = (await adm('post', '/api/importar', { paquete: finanzas() }).expect(200)).body;
  assert.deepEqual(r.personasCreadas, ['Nicolas Viejo']);
  assert.equal(db.prepare("SELECT activo FROM personas WHERE nombre = 'Nicolas Viejo'").get().activo, 0);
  assert.equal(cuenta("SELECT count(*) n FROM eventos WHERE origen = 'agenda-2026'"), 0);
  assert.equal(cuenta(), 2);
  assert.equal(db.prepare("SELECT valor FROM ajustes WHERE clave = 'finanzas_desde'").get().valor, '2026-01-01');
  const deudas = (await adm('get', '/api/finanzas/deudas')).body;
  assert.deepEqual(deudas.map((d) => [d.nombre, d.total]), [['Nicolas Viejo', 80000]]);
  assert.equal(cuenta('SELECT sum(monto) n FROM cobros'), 1000000);
  assert.equal(cuenta("SELECT count(*) n FROM gastos WHERE estado = 'Aprobado' AND persona_id IS NULL"), 1);
  assert.equal(cuenta("SELECT count(*) n FROM gastos_generales WHERE origen = 'finanzas-2026'"), 1);
  await adm('post', '/api/importar', { paquete: finanzas() }).expect(200);
  assert.equal(cuenta("SELECT count(*) n FROM gastos_generales"), 1);
  assert.equal(cuenta("SELECT count(*) n FROM personas WHERE nombre = 'Nicolas Viejo'"), 1);
});

test('sueltos de 2026', async () => {
  const { adm, cuenta } = await preparar();
  await adm('post', '/api/eventos', { fecha: '2026-12-10', estado: 'Confirmado', tipo: 'Prueba', personal: [] }).expect(201);
  await adm('post', '/api/eventos', { fecha: '2027-01-10', estado: 'Confirmado', tipo: 'De 2027', personal: [] }).expect(201);
  const p = (await adm('post', '/api/importar/previa', { paquete: finanzas() })).body;
  assert.deepEqual(p.sueltos2026.map((x) => x.tipo), ['Prueba']);
  await adm('post', '/api/importar', { paquete: finanzas(), borrarSueltos: false }).expect(200);
  assert.equal(cuenta("SELECT count(*) n FROM eventos WHERE tipo = 'Prueba'"), 1);
  await adm('post', '/api/importar', { paquete: finanzas(), borrarSueltos: true }).expect(200);
  assert.equal(cuenta("SELECT count(*) n FROM eventos WHERE tipo = 'Prueba'"), 0);
  assert.equal(cuenta("SELECT count(*) n FROM eventos WHERE tipo = 'De 2027'"), 1);
});

test('un renglón roto no carga nada', async () => {
  const { adm, cuenta } = await preparar();
  const paq = agenda();
  paq.eventos.push({ fecha: '2026-13-01', estado: 'Confirmado', tipo: 'Roto', personal: [], cobros: [], gastos: [] });
  const r = await adm('post', '/api/importar', { paquete: paq }).expect(400);
  assert.match(r.body.error, /Evento 3 \(Roto\)/);
  assert.equal(cuenta(), 0);
  await adm('post', '/api/importar', { paquete: { ...finanzas(), gastosGenerales: [{ fecha: '2026-03-01', concepto: 'x', categoria: 'Viajes', monto: 1 }] } }).expect(400);
  await adm('post', '/api/importar', { paquete: { ...agenda(), origen: 'otra-cosa' } }).expect(400);
});

test('porMes coincide con la cuenta', async () => {
  const { adm } = await preparar();
  const p = (await adm('post', '/api/importar/previa', { paquete: finanzas() })).body;
  assert.deepEqual(p.porMes, [{ mes: '2026-03', facturado: 1480000, cobrado: 1000000, personal: 230000, gastos: 20000, gastosGenerales: 100000, ganancia: 1130000 }]);
});

test('solo socios', async () => {
  const { app } = await preparar();
  const t = await tokenEquipo(app);
  await request(app).post('/api/importar/previa').set({ Authorization: `Bearer ${t}` }).send({ paquete: agenda() }).expect(403);
  await request(app).post('/api/importar').set({ Authorization: `Bearer ${t}` }).send({ paquete: agenda() }).expect(403);
});
