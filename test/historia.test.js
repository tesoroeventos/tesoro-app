// Historia de 2026 (eventos cargados de la planilla de finanzas) y "Falta cobrar".
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin, tokenEquipo, whatsappFalso } from './ayuda.js';
import { construirResumenes } from '../src/avisos.js';

const HISTORIA = 'Es historia de 2026: no se puede cambiar';

async function preparar() {
  const ctx = appDePrueba();
  const t = await tokenAdmin(ctx.app);
  ctx.adm = (m, u, b) => request(ctx.app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  ctx.nico = (await ctx.adm('post', '/api/personas', { nombre: 'Nico', telefono: '5491100000001' }).expect(201)).body.id;
  await ctx.adm('post', '/api/personas', { nombre: 'Matias', es_socio: 1 }).expect(201);
  await ctx.adm('post', '/api/personas', { nombre: 'Lucas', es_socio: 1 }).expect(201);
  await ctx.adm('post', '/api/importar', { paquete: {
    version: 1, origen: 'finanzas-2026', finanzasDesde: '2026-01-01', gastosGenerales: [],
    eventos: [
      { fecha: '2026-03-10', estado: 'Confirmado', tipo: 'Tabula', monto: 500000, personal: [{ nombre: 'Nico', monto: 60000 }], cobros: [], gastos: [] },
      { fecha: '2026-06-02', estado: 'Confirmado', tipo: 'Madison', monto: 300000, personal: [], cobros: [{ fecha: '2026-06-02', monto: 100000 }], gastos: [{ concepto: 'Comida', monto: 5000 }] },
      { fecha: '2026-08-15', estado: 'Confirmado', tipo: 'Cobrado entero', monto: 200000, personal: [], cobros: [{ fecha: '2026-08-15', monto: 200000 }], gastos: [] },
      // De la semana del resumen, para ver que no sale en el WhatsApp
      { fecha: '2026-12-16', estado: 'Confirmado', tipo: 'Historia de esta semana', monto: 100, personal: [{ nombre: 'Nico', monto: 10 }], cobros: [{ fecha: '2026-12-16', monto: 100 }], gastos: [] },
    ],
  } }).expect(200);
  const id = (tipo) => ctx.db.prepare('SELECT id FROM eventos WHERE tipo = ?').get(tipo).id;
  ctx.tabula = id('Tabula'); ctx.madison = id('Madison');
  ctx.agenda = (await ctx.adm('post', '/api/eventos', { fecha: '2026-11-20', estado: 'Confirmado', tipo: 'De la app', monto: 90000, personal: [{ persona_id: ctx.nico }] }).expect(201)).body.id;
  return ctx;
}

test('falta cobrar lista de todos los meses', async () => {
  const { adm, tabula, madison, agenda } = await preparar();
  const f = (await adm('get', '/api/finanzas/falta-cobrar').expect(200)).body;
  assert.deepEqual(f.map((x) => [x.eventoId, x.monto, x.cobrado, x.falta]), [
    [tabula, 500000, 0, 500000], [madison, 300000, 100000, 200000], [agenda, 90000, 0, 90000]]);
  assert.equal(f[0].tipo, 'Tabula');
  assert.equal(f[0].fecha, '2026-03-10');
});

test('historia: el equipo no la ve', async () => {
  const { app, tabula, adm } = await preparar();
  const t = await tokenEquipo(app);
  const eq = (u) => request(app).get(u).set({ Authorization: `Bearer ${t}` });
  const lista = (await eq('/api/eventos?desde=2026-01-01').expect(200)).body;
  assert.deepEqual(lista.map((e) => e.tipo), ['De la app']);
  await eq(`/api/eventos/${tabula}`).expect(404);
  // Los socios tampoco la ven en la agenda, pero sí por id
  assert.deepEqual((await adm('get', '/api/eventos?desde=2026-01-01')).body.map((e) => e.tipo), ['De la app']);
  assert.equal((await adm('get', `/api/eventos/${tabula}`).expect(200)).body.tipo, 'Tabula');
});

test('historia: no se edita pero se cobra y se paga', async () => {
  const { adm, db, tabula, madison, nico } = await preparar();
  const no = async (r) => assert.equal((await r.expect(409)).body.error, HISTORIA);
  await no(adm('put', `/api/eventos/${tabula}`, { fecha: '2026-03-10', estado: 'Confirmado', tipo: 'Otro', personal: [] }));
  await no(adm('delete', `/api/eventos/${tabula}`));
  await no(adm('put', `/api/finanzas/eventos/${tabula}/monto`, { monto: 1 }));
  await no(adm('put', `/api/finanzas/eventos/${tabula}/montos`, { montos: [{ persona_id: nico, monto: 1 }] }));
  await no(adm('post', `/api/eventos/${tabula}/gastos`, { persona_id: null, concepto: 'Flete', monto: 100 }));
  await no(adm('post', `/api/eventos/${tabula}/hoja`));
  await no(adm('put', `/api/eventos/${tabula}/rider`));
  const gasto = db.prepare('SELECT id FROM gastos WHERE evento_id = ?').get(madison).id;
  await no(adm('post', `/api/gastos/${gasto}/rechazar`));
  await no(adm('post', `/api/gastos/${gasto}/aprobar`));
  await no(adm('delete', `/api/gastos/${gasto}`));
  // Cobrar sí
  const c = (await adm('post', `/api/finanzas/eventos/${tabula}/cobros`, { fecha: '2026-12-14', monto: 500000, nota: 'Saldo' }).expect(201)).body;
  await adm('delete', `/api/finanzas/cobros/${c.id}`).expect(204);
  // Pagar al personal sí
  const deuda = (await adm('get', '/api/finanzas/deudas')).body.find((d) => d.nombre === 'Nico');
  assert.ok(deuda.items.some((i) => i.eventoId === tabula));
  await adm('post', `/api/finanzas/deudas/${nico}/pagar`).expect(200);
  assert.ok(db.prepare('SELECT pagado_en FROM asignaciones WHERE evento_id = ? AND persona_id = ?').get(tabula, nico).pagado_en);
  // La cuenta del evento dice que es historia
  assert.equal((await adm('get', `/api/finanzas/eventos/${tabula}`)).body.historia, true);
});

test('historia: fuera del WhatsApp', async () => {
  const { db } = await preparar();
  const r = construirResumenes(db, '2026-12-14');
  assert.ok(!r.some((x) => x.mensaje.includes('Historia de esta semana')));
  assert.ok(whatsappFalso);
});
