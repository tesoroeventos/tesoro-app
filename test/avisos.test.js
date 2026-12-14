import test from 'node:test';
import assert from 'node:assert/strict';
import { abrirDb } from '../src/db.js';
import { construirResumenes, enviarResumenes } from '../src/avisos.js';
import { crearClienteWhatsApp } from '../src/whatsapp.js';

function preparar() {
  const db = abrirDb(':memory:');
  const persona = (nombre, telefono, extra = {}) => Number(db.prepare(
    'INSERT INTO personas (nombre, telefono, activo, es_socio) VALUES (?, ?, ?, ?)',
  ).run(nombre, telefono, extra.activo ?? 1, extra.es_socio ?? 0).lastInsertRowid);
  const evento = (fecha, tipo, estado, gente, extra = {}) => {
    const id = Number(db.prepare(`INSERT INTO eventos (fecha, estado, tipo, lugar, servicio, vehiculo, creado, actualizado)
      VALUES (?, ?, ?, ?, ?, ?, 'x', 'x')`).run(fecha, estado, tipo, extra.lugar ?? null, extra.servicio ?? null, extra.vehiculo ?? null).lastInsertRowid);
    for (const p of gente) db.prepare('INSERT INTO asignaciones (evento_id, persona_id, monto) VALUES (?, ?, 0)').run(id, p);
    return id;
  };
  return { db, persona, evento };
}

test('resumen del lunes: eventos de hoy al domingo, sin cancelados, uno por persona', () => {
  const { db, persona, evento } = preparar();
  const nico = persona('Nico', '5491100000001');
  const lean = persona('Lean', '5491100000002');
  evento('2027-01-10', 'Domingo pasado', 'Confirmado', [nico]);
  evento('2027-01-11', 'Casamiento', 'Confirmado', [nico], { lugar: 'Salón Edelweiss', servicio: 'Sonido', vehiculo: 'Trafic' });
  evento('2027-01-16', 'Cumpleaños de 15', 'Pendiente', [nico, lean]);
  evento('2027-01-18', 'Semana siguiente', 'Confirmado', [nico]);
  evento('2027-01-13', 'Bautismo', 'Cancelado', [lean]);
  const r = construirResumenes(db, '2027-01-11');
  assert.equal(r.length, 2);
  const deNico = r.find((x) => x.personaId === nico);
  assert.equal(deNico.telefono, '5491100000001');
  assert.equal(deNico.mensaje, [
    '*🎵 TESORO EVENTOS*',
    '_Tus eventos de esta semana:_',
    '━━━━━━━━━━━━━━',
    '',
    '📅 *Lunes 11/01*',
    '🎤 Casamiento',
    '📍 Salón Edelweiss',
    '🔧 Sonido',
    '🚐 Trafic',
    '─────────',
    '',
    '📅 *Sábado 16/01*',
    '🎤 Cumpleaños de 15',
    '',
    '━━━━━━━━━━━━━━',
    '📦 No te olvides de reservar tu equipamiento',
  ].join('\n'));
  const deLean = r.find((x) => x.personaId === lean);
  assert.ok(!deLean.mensaje.includes('Bautismo'));
});

test('el resumen del miércoles toma de ese día al domingo', () => {
  const { db, persona, evento } = preparar();
  const nico = persona('Nico', '5491100000001');
  evento('2027-01-12', 'Martes', 'Confirmado', [nico]);
  evento('2027-01-15', 'Viernes', 'Confirmado', [nico]);
  const [r] = construirResumenes(db, '2027-01-13');
  assert.ok(r.mensaje.includes('Viernes 15/01') && !r.mensaje.includes('12/01'));
});

test('persona sin teléfono o dada de baja no recibe; los socios sí', () => {
  const { db, persona, evento } = preparar();
  const sinTel = persona('Facu', null);
  const baja = persona('Valen', '5491100000003', { activo: 0 });
  const socio = persona('Matias', '5491100000004', { es_socio: 1 });
  evento('2027-01-12', 'Casamiento', 'Confirmado', [sinTel, baja, socio]);
  const r = construirResumenes(db, '2027-01-11');
  assert.deepEqual(r.map((x) => x.personaId), [socio]);
});

test('si falla el envío a uno, el resto sale y se cuenta el fallido', async () => {
  const { db, persona, evento } = preparar();
  const nico = persona('Nico', '5491100000001');
  const lean = persona('Lean', '5491100000002');
  evento('2027-01-12', 'Casamiento', 'Confirmado', [nico, lean]);
  const enviados = [];
  const wa = { async enviar(tel, texto) { if (tel === '5491100000002') throw new Error('UltraMsg caído'); enviados.push(tel); } };
  const errores = [];
  const res = await enviarResumenes(db, wa, '2027-01-11', { pausaMs: 0, log: { error: (...a) => errores.push(a.join(' ')), info() {} } });
  assert.deepEqual(res, { enviados: 1, fallidos: 1 });
  assert.deepEqual(enviados, ['5491100000001']);
  assert.ok(errores.some((e) => e.includes('Lean') && e.includes('UltraMsg caído')));
});

test('el cliente manda el form a UltraMsg', async () => {
  const llamadas = [];
  const fetchFalso = async (url, opts) => { llamadas.push({ url, opts }); return { ok: true, status: 200, json: async () => ({ sent: 'true' }) }; };
  const wa = crearClienteWhatsApp({ instance: 'instance1', token: 'tok', fetch: fetchFalso });
  await wa.enviar('5491100000001', 'hola');
  assert.equal(llamadas[0].url, 'https://api.ultramsg.com/instance1/messages/chat');
  assert.equal(llamadas[0].opts.method, 'POST');
  assert.equal(llamadas[0].opts.headers['Content-Type'], 'application/x-www-form-urlencoded');
  const body = new URLSearchParams(llamadas[0].opts.body);
  assert.deepEqual([body.get('token'), body.get('to'), body.get('body')], ['tok', '5491100000001', 'hola']);
  assert.ok(llamadas[0].opts.signal instanceof AbortSignal);
});

test('el cliente lanza error si UltraMsg contesta con error', async () => {
  const fetchError = async () => ({ ok: true, status: 200, json: async () => ({ error: 'Instance stopped due to non-payment' }) });
  const wa = crearClienteWhatsApp({ instance: 'i', token: 't', fetch: fetchError });
  await assert.rejects(wa.enviar('1', 'x'), /non-payment/);
  const fetch500 = async () => ({ ok: false, status: 500, json: async () => ({}) });
  await assert.rejects(crearClienteWhatsApp({ instance: 'i', token: 't', fetch: fetch500 }).enviar('1', 'x'), /500/);
});
