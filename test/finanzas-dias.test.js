// Finanzas con eventos de varios días: el monto en el día 1, los otros días restan lo que cuestan.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin } from './ayuda.js';

test('cada día cuenta su personal y la plata no se repite', async () => {
  const { app, db } = appDePrueba();
  const t = await tokenAdmin(app);
  const adm = (m, u, b) => request(app)[m](u).set({ Authorization: `Bearer ${t}` }).send(b);
  const nico = (await adm('post', '/api/personas', { nombre: 'Nico' }).expect(201)).body.id;
  await adm('post', '/api/personas', { nombre: 'Matias', es_socio: 1 }).expect(201);
  await adm('post', '/api/personas', { nombre: 'Lucas', es_socio: 1 }).expect(201);
  const p = (await adm('post', '/api/presupuestos', { tipo: 'Festival', fechas: ['2026-11-01', '2026-11-02'], servicios: [{ descripcion: 'Sonido', monto: 900000 }] }).expect(201)).body;
  const { eventoId } = (await adm('post', `/api/presupuestos/${p.id}/confirmar`, {}).expect(200)).body;
  const dia2 = db.prepare('SELECT id FROM eventos WHERE parte_de = ?').get(eventoId).id;
  db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto) VALUES (?, ?, ?), (?, ?, ?)').run(eventoId, nico, 100000, dia2, nico, 80000);

  const r = (await adm('get', '/api/finanzas/resumen?mes=2026-11').expect(200)).body;
  assert.equal(r.facturado, 900000);
  assert.equal(r.ganancia, 720000);
  assert.equal(r.eventosSinMonto, 0);
  assert.deepEqual(r.porSocio.map((s) => s.monto), [360000, 360000]);
  const falta = (await adm('get', '/api/finanzas/falta-cobrar')).body;
  assert.deepEqual(falta.map((e) => e.eventoId), [eventoId]);
  const c2 = (await adm('get', `/api/finanzas/eventos/${dia2}`)).body;
  assert.deepEqual(c2.parteDe, { eventoId, tipo: 'Festival', fecha: '2026-11-01' });
  assert.equal(c2.ganancia, -80000);
  assert.equal(c2.estadoCobro, 'Parte de otro');
  assert.equal((await adm('get', `/api/finanzas/eventos/${eventoId}`)).body.parteDe, null);
  const deuda = (await adm('get', '/api/finanzas/deudas')).body.find((d) => d.nombre === 'Nico');
  assert.equal(deuda.total, 180000);
});
