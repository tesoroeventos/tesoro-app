// El bot de WhatsApp consulta cuántos eventos hay en una fecha (con su clave), sin ver nada más.
import test from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { appDePrueba, tokenAdmin } from './ayuda.js';

async function preparar(opciones = {}) {
  const ctx = appDePrueba({ claveBot: 'clave-del-bot-123', ...opciones });
  const t = await tokenAdmin(ctx.app);
  const ev = (extra) => request(ctx.app).post('/api/eventos').set({ Authorization: `Bearer ${t}` }).send({ fecha: '2027-02-13', estado: 'Confirmado', tipo: 'Cumple', monto: 500000, personal: [], ...extra }).expect(201);
  await ev();
  await ev({ tipo: 'Boda', estado: 'Pendiente' });
  await ev({ tipo: 'Cancelada', estado: 'Cancelado' });
  await ev({ tipo: 'Cumple 15', lugar: 'Edelweiss' });
  await ev({ fecha: '2027-02-14' });
  ctx.disp = (fecha, clave = 'clave-del-bot-123') => request(ctx.app).get(`/api/disponibilidad?fecha=${encodeURIComponent(fecha)}`).set(clave ? { 'X-Clave-Bot': clave } : {});
  return ctx;
}

test('cuenta los eventos del día sin los cancelados', async () => {
  const { disp } = await preparar();
  assert.deepEqual((await disp('2027-02-13').expect(200)).body, { fecha: '2027-02-13', eventos: 3 });
  assert.deepEqual((await disp('13/2/2027').expect(200)).body, { fecha: '2027-02-13', eventos: 3 });
  assert.deepEqual((await disp('2027-03-01').expect(200)).body, { fecha: '2027-03-01', eventos: 0 });
});

test('fecha que no existe da 400', async () => {
  const { disp } = await preparar();
  assert.equal((await disp('31/02/2027').expect(400)).body.error, 'La fecha no es válida');
});

test('sin la clave del bot no responde', async () => {
  const { disp } = await preparar();
  await disp('2027-02-13', null).expect(401);
  await disp('2027-02-13', 'otra').expect(401);
  const sin = await preparar({ claveBot: null });
  await sin.disp('2027-02-13').expect(503);
});
