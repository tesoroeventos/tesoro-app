import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { abrirDb } from '../src/db.js';
import { cuentaEvento, eventosEnFinanzas, paraCargarPagos, deudas, pagarDeuda, resumenMes } from '../src/finanzas.js';
import { appDePrueba, tokenEquipo, tokenAdmin } from './ayuda.js';

const HOY = '2027-01-18';

function base() {
  const db = abrirDb(':memory:');
  const persona = (nombre, socio = 0) => Number(db.prepare('INSERT INTO personas (nombre, es_socio) VALUES (?, ?)').run(nombre, socio).lastInsertRowid);
  const ids = { nico: persona('Nico'), lean: persona('Lean'), matias: persona('Matias', 1), lucas: persona('Lucas', 1) };
  const evento = (fecha, monto, estado = 'Confirmado', gente = []) => {
    const id = Number(db.prepare(`INSERT INTO eventos (fecha, estado, tipo, lugar, monto, creado, actualizado) VALUES (?, ?, 'Casamiento', 'Salón', ?, 'x', 'x')`).run(fecha, estado, monto).lastInsertRowid);
    for (const [pid, m] of gente) db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto) VALUES (?, ?, ?)').run(id, pid, m);
    return id;
  };
  const gasto = (eventoId, personaId, monto, estado = 'Aprobado', concepto = 'Combustible') => Number(db.prepare(
    "INSERT INTO gastos (evento_id, persona_id, concepto, monto, estado, creado) VALUES (?, ?, ?, ?, ?, 'x')",
  ).run(eventoId, personaId, concepto, monto, estado).lastInsertRowid);
  const cobro = (eventoId, fecha, monto) => db.prepare("INSERT INTO cobros (evento_id, fecha, monto, creado) VALUES (?, ?, ?, 'x')").run(eventoId, fecha, monto);
  return { db, ids, evento, gasto, cobro };
}

function casoPlan() {
  const b = base();
  b.ev = b.evento('2027-01-15', 900000, 'Confirmado', [[b.ids.nico, 30000], [b.ids.lean, 45000], [b.ids.matias, null]]);
  b.gasto(b.ev, null, 25000, 'Aprobado', 'Flete');
  b.gasto(b.ev, b.ids.matias, 10000);
  b.gasto(b.ev, b.ids.nico, 5000, 'Pendiente');
  return b;
}

test('ganancia y parte de cada socio', () => {
  const { db, ev } = casoPlan();
  const c = cuentaEvento(db, ev);
  assert.equal(c.totalPersonal, 75000);
  assert.equal(c.totalGastos, 35000);
  assert.equal(c.ganancia, 790000);
  assert.deepEqual(c.porSocio.map((s) => [s.nombre, s.monto]), [['Lucas', 395000], ['Matias', 405000]]);
  assert.equal(c.personal.find((p) => p.nombre === 'Matias').esSocio, true);
  assert.equal(c.faltanMontos, false);
});

test('estado de cobro: falta monto, no cobrado, parcial, cobrado', () => {
  const { db, evento, cobro } = base();
  const sin = evento('2027-01-10', null);
  const ev = evento('2027-01-11', 100000);
  assert.equal(cuentaEvento(db, sin).estadoCobro, 'Falta monto');
  assert.equal(cuentaEvento(db, ev).estadoCobro, 'No cobrado');
  cobro(ev, '2026-12-01', 30000);
  assert.equal(cuentaEvento(db, ev).estadoCobro, 'Parcial');
  assert.equal(cuentaEvento(db, ev).cobrado, 30000);
  cobro(ev, '2027-01-11', 70000);
  assert.equal(cuentaEvento(db, ev).estadoCobro, 'Cobrado');
});

test('evento sin monto: ganancia null y el resumen lo cuenta en eventosSinMonto', () => {
  const { db, evento, ids } = base();
  evento('2027-01-10', null, 'Confirmado', [[ids.nico, 20000]]);
  evento('2027-01-11', 100000);
  const sin = eventosEnFinanzas(db, '2027-01', HOY).find((e) => e.monto === null);
  assert.equal(sin.ganancia, null);
  assert.deepEqual(sin.porSocio.map((s) => s.monto), [null, null]);
  const r = resumenMes(db, '2027-01', HOY);
  assert.equal(r.eventosSinMonto, 1);
  assert.equal(r.facturado, 100000);
  assert.equal(r.ganancia, 100000);
  assert.equal(r.eventos, 2);
});

test('evento cancelado con cobros no suma en nada', () => {
  const { db, evento, cobro, ids } = base();
  const can = evento('2027-01-12', 500000, 'Cancelado', [[ids.nico, 10000], [ids.lean, null]]);
  cobro(can, '2026-12-20', 150000);
  const r = resumenMes(db, '2027-01', HOY);
  assert.equal(r.eventos, 0);
  assert.equal(r.cobrado, 0);
  assert.equal(r.facturado, 0);
  assert.deepEqual(paraCargarPagos(db, HOY), []);
  assert.deepEqual(deudas(db, HOY), []);
});

test('evento futuro no está en finanzas', () => {
  const { db, evento, ids } = base();
  evento('2027-01-25', 100000, 'Confirmado', [[ids.nico, null]]);
  evento('2027-01-17', 100000, 'Pendiente', [[ids.nico, null]]);
  assert.equal(eventosEnFinanzas(db, '2027-01', HOY).length, 0);
  assert.deepEqual(paraCargarPagos(db, HOY), []);
});

test('para cargar: null aparece, 0 no, socios no', () => {
  const { db, evento, ids } = base();
  const ev = evento('2027-01-15', 100000, 'Confirmado', [[ids.nico, null], [ids.lean, 0], [ids.matias, null]]);
  const p = paraCargarPagos(db, HOY);
  assert.equal(p.length, 1);
  assert.equal(p[0].eventoId, ev);
  assert.deepEqual(p[0].personas.map((x) => x.nombre), ['Nico']);
  assert.equal(cuentaEvento(db, ev).faltanMontos, true);
});

test('deudas suma pagos y gastos aprobados, no pendientes ni rechazados', () => {
  const b = casoPlan();
  b.gasto(b.ev, b.ids.lean, 7000, 'Rechazado');
  const d = deudas(b.db, HOY);
  assert.deepEqual(d.map((x) => [x.nombre, x.total]), [['Lean', 45000], ['Nico', 30000]]);
  b.db.prepare("UPDATE gastos SET estado = 'Aprobado' WHERE persona_id = ? AND monto = 5000").run(b.ids.nico);
  const nico = deudas(b.db, HOY).find((x) => x.nombre === 'Nico');
  assert.equal(nico.total, 35000);
  assert.deepEqual(nico.items.map((i) => i.tipo).sort(), ['gasto', 'pago']);
});

test('pagar dos veces no paga dos veces', () => {
  const b = casoPlan();
  const futuro = b.evento('2027-01-30', 100000, 'Confirmado', [[b.ids.nico, 15000]]);
  assert.equal(pagarDeuda(b.db, b.ids.nico, HOY).total, 30000);
  assert.equal(pagarDeuda(b.db, b.ids.nico, HOY).total, 0);
  assert.equal(deudas(b.db, HOY).find((x) => x.nombre === 'Nico'), undefined);
  const fila = b.db.prepare('SELECT pagado_en FROM asignaciones WHERE evento_id = ? AND persona_id = ?').get(futuro, b.ids.nico);
  assert.equal(fila.pagado_en, null);
});

test('resumen por mes del evento', () => {
  const b = casoPlan();
  b.cobro(b.ev, '2026-11-20', 300000);
  b.evento('2027-02-05', 50000);
  const r = resumenMes(b.db, '2027-01', '2027-02-10');
  assert.equal(r.facturado, 900000);
  assert.equal(r.cobrado, 300000);
  assert.equal(r.pendienteCobro, 600000);
  assert.equal(r.pendientePersonal, 75000);
  assert.equal(r.ganancia, 790000);
  assert.deepEqual(r.porSocio.map((s) => [s.nombre, s.monto]), [['Lucas', 395000], ['Matias', 405000]]);
  assert.equal(resumenMes(b.db, '2026-11', '2027-02-10').cobrado, 0);
});

test('rutas: cargar montos, cobros y pagar desde la API', async () => {
  const { app, db } = appDePrueba();
  const tAd = await tokenAdmin(app);
  const persona = (nombre) => Number(db.prepare('INSERT INTO personas (nombre) VALUES (?)').run(nombre).lastInsertRowid);
  const nico = persona('Nico');
  const ev = Number(db.prepare("INSERT INTO eventos (fecha, estado, tipo, monto, creado, actualizado) VALUES ('2020-01-10', 'Confirmado', 'Cumple', NULL, 'x', 'x')").run().lastInsertRowid);
  db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto) VALUES (?, ?, NULL)').run(ev, nico);
  const auth = { Authorization: `Bearer ${tAd}` };
  assert.equal((await request(app).get('/api/finanzas/para-cargar').set(auth)).body.length, 1);
  await request(app).put(`/api/finanzas/eventos/${ev}/montos`).set(auth).send({ montos: [{ persona_id: nico, monto: 20000 }] }).expect(204);
  await request(app).put(`/api/finanzas/eventos/${ev}/montos`).set(auth).send({ montos: [{ persona_id: nico, monto: -5 }] }).expect(400);
  await request(app).put(`/api/finanzas/eventos/${ev}/montos`).set(auth).send({ montos: [{ persona_id: 999, monto: 5 }] }).expect(400);
  await request(app).put(`/api/finanzas/eventos/${ev}/monto`).set(auth).send({ monto: 80000 }).expect(204);
  const c = (await request(app).post(`/api/finanzas/eventos/${ev}/cobros`).set(auth).send({ fecha: '2020-01-05', monto: 30000, nota: 'Seña' }).expect(201)).body;
  const det = (await request(app).get(`/api/finanzas/eventos/${ev}`).set(auth).expect(200)).body;
  assert.equal(det.cobrado, 30000);
  assert.equal(det.cobros[0].nota, 'Seña');
  await request(app).delete(`/api/finanzas/cobros/${c.id}`).set(auth).expect(204);
  assert.equal((await request(app).get('/api/finanzas/deudas').set(auth)).body[0].total, 20000);
  assert.equal((await request(app).post(`/api/finanzas/deudas/${nico}/pagar`).set(auth).expect(200)).body.total, 20000);
  const r = (await request(app).get('/api/finanzas/resumen?mes=2020-01').set(auth).expect(200)).body;
  assert.equal(r.facturado, 80000);
  assert.equal((await request(app).get('/api/finanzas/eventos?mes=2020-01').set(auth)).body.length, 1);
});

test('equipo recibe 403 en finanzas', async () => {
  const { app } = appDePrueba();
  const tEq = await tokenEquipo(app);
  for (const [m, url] of [['get', '/api/finanzas/resumen?mes=2027-01'], ['get', '/api/finanzas/eventos?mes=2027-01'], ['get', '/api/finanzas/eventos/1'],
    ['get', '/api/finanzas/para-cargar'], ['put', '/api/finanzas/eventos/1/montos'], ['put', '/api/finanzas/eventos/1/monto'],
    ['post', '/api/finanzas/eventos/1/cobros'], ['delete', '/api/finanzas/cobros/1'], ['get', '/api/finanzas/deudas'], ['post', '/api/finanzas/deudas/1/pagar']]) {
    await request(app)[m](url).set({ Authorization: `Bearer ${tEq}` }).send({}).expect(403);
  }
});
