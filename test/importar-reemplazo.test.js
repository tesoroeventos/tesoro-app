// Volver a cargar no pierde en silencio lo hecho en la app (revisión final de la etapa 5).
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin } from './ayuda.js';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.nico = (await ctx.adm('post', '/api/personas', { nombre: 'Nico' }).expect(201)).body.id;
  await ctx.adm('post', '/api/personas', { nombre: 'Matias', es_socio: 1 }).expect(201);
  await ctx.adm('post', '/api/personas', { nombre: 'Lucas', es_socio: 1 }).expect(201);
  return ctx;
}
const agenda = () => ({ version: 1, origen: 'agenda-2026', gastosGenerales: [],
  eventos: [{ fecha: '2026-12-26', estado: 'Confirmado', tipo: 'Los Garfios', personal: [{ nombre: 'Nico' }], cobros: [], gastos: [] }] });
const finanzas = () => ({ version: 1, origen: 'finanzas-2026', finanzasDesde: '2026-01-01',
  eventos: [
    { fecha: '2026-03-10', estado: 'Confirmado', tipo: 'Tabula', monto: 500000, personal: [{ nombre: 'Atilio', monto: 180000 }], cobros: [], gastos: [] },
    { fecha: '2026-03-28', estado: 'Confirmado', tipo: 'Bandas Ferro', monto: 300000, personal: [], cobros: [{ fecha: '2026-03-28', monto: 100000, nota: 'De la planilla (parcial)' }], gastos: [] },
  ],
  gastosGenerales: [{ fecha: '2026-03-18', concepto: 'Monotributo', categoria: 'Impuestos', monto: 100000, pagadoPor: null }] });

test('un pago hecho en la app sobrevive a volver a cargar finanzas', async () => {
  const { adm, db } = await preparar();
  await adm('post', '/api/importar', { paquete: finanzas() }).expect(200);
  const atilio = db.prepare("SELECT id FROM personas WHERE nombre = 'Atilio'").get().id;
  await adm('post', `/api/finanzas/deudas/${atilio}/pagar`).expect(200);
  const p = (await adm('post', '/api/importar/previa', { paquete: finanzas() })).body;
  assert.deepEqual(p.pagosQueSeMantienen, [{ fecha: '2026-03-10', tipo: 'Tabula', nombre: 'Atilio' }]);
  await adm('post', '/api/importar', { paquete: finanzas() }).expect(200);
  assert.deepEqual((await adm('get', '/api/finanzas/deudas')).body, []);
});

test('avisa cambios, novedades y presupuestos de un evento cargado', async () => {
  const { adm, db, nico } = await preparar();
  await adm('post', '/api/importar', { paquete: agenda() }).expect(200);
  const id = db.prepare("SELECT id FROM eventos WHERE tipo = 'Los Garfios'").get().id;
  await adm('put', `/api/eventos/${id}`, { fecha: '2026-12-26', estado: 'Cancelado', tipo: 'Los Garfios', personal: [{ persona_id: nico }] }).expect(204);
  db.prepare("INSERT INTO novedades (que, tipo, evento_id, creada, actualizada) VALUES ('Llevar humo', 'Armar', ?, 'x', 'x')").run(id);
  db.prepare("INSERT INTO presupuestos (numero, tipo, fecha_emision, estado, evento_id, creado, actualizado) VALUES (1, 'Los Garfios', '2026-12-01', 'Confirmado', ?, 'x', 'x')").run(id);
  const que = (await adm('post', '/api/importar/previa', { paquete: agenda() })).body.reemplaza.conCosasDeLaApp[0].que;
  for (const x of ['cambios hechos en la app', 'novedades', 'presupuesto']) assert.ok(que.includes(x), `${x} en ${que}`);
});

test('los gastos generales cargados no se editan y la previa los cuenta', async () => {
  const { adm, db } = await preparar();
  await adm('post', '/api/importar', { paquete: finanzas() }).expect(200);
  const g = db.prepare("SELECT id FROM gastos_generales WHERE origen = 'finanzas-2026'").get().id;
  const cuerpo = { fecha: '2026-03-18', concepto: 'Monotributo', categoria: 'Impuestos', monto: 1, pagado_por: null };
  assert.equal((await adm('put', `/api/finanzas/gastos-generales/${g}`, cuerpo).expect(409)).body.error, 'Es historia de 2026: no se puede cambiar');
  await adm('delete', `/api/finanzas/gastos-generales/${g}`).expect(409);
  assert.equal((await adm('post', '/api/importar/previa', { paquete: finanzas() })).body.reemplaza.gastosGenerales, 1);
});

test('un cobro parcial de la planilla no se avisa como cobro de la app', async () => {
  const { adm } = await preparar();
  await adm('post', '/api/importar', { paquete: finanzas() }).expect(200);
  assert.deepEqual((await adm('post', '/api/importar/previa', { paquete: finanzas() })).body.reemplaza.conCosasDeLaApp, []);
});

test('los sueltos de 2026 dicen qué se pierde', async () => {
  const { adm, db } = await preparar();
  const id = (await adm('post', '/api/eventos', { fecha: '2026-12-10', estado: 'Confirmado', tipo: 'Prueba', monto: 1000, personal: [] }).expect(201)).body.id;
  await adm('post', `/api/finanzas/eventos/${id}/cobros`, { fecha: '2026-12-10', monto: 1000, nota: 'Seña' }).expect(201);
  const s = (await adm('post', '/api/importar/previa', { paquete: finanzas() })).body.sueltos2026;
  assert.deepEqual(s.map((x) => [x.tipo, x.que]), [['Prueba', ['cobros']]]);
  assert.ok(db);
});
