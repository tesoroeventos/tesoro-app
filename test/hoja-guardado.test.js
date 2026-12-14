// Guardado del borrador: un solo envío a la vez y un solo guardador por hoja.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearGuardador } from '../public/hoja/guardado.js';

const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

// Servidor falso con control de versión, como el PUT real.
function servidorFalso({ demoraMs = 40 } = {}) {
  const s = { version: 1, hoja: null, enVuelo: 0, maxEnVuelo: 0, conflictos: 0, llamadas: 0 };
  s.pedir = async (hoja, version) => {
    s.llamadas += 1; s.enVuelo += 1; s.maxEnVuelo = Math.max(s.maxEnVuelo, s.enVuelo);
    await pausa(demoraMs);
    s.enVuelo -= 1;
    if (version !== s.version) { s.conflictos += 1; const e = new Error('cambió'); e.status = 409; e.datos = { version: s.version, contenido: s.hoja }; throw e; }
    s.version += 1; s.hoja = hoja;
    return { version: s.version };
  };
  return s;
}

test('un cambio mientras se guarda no manda dos a la vez ni da conflicto con uno mismo', async () => {
  const srv = servidorFalso({ demoraMs: 60 });
  const g = crearGuardador({ eventoId: 1, version: 1, pedir: srv.pedir, esperaMs: 10, alConflicto: () => assert.fail('conflicto con uno mismo') });
  g.cambio({ n: 1 });
  await pausa(30); // ya está guardando
  g.cambio({ n: 2 });
  await pausa(25);
  g.cambio({ n: 3 });
  const publicar = g.ahora(); // como tocar Publicar enseguida
  await publicar;
  while (g.pendiente()) await pausa(10);
  assert.equal(srv.maxEnVuelo, 1);
  assert.equal(srv.conflictos, 0);
  assert.deepEqual(srv.hoja, { n: 3 });
});

test('ahora() espera a que se guarde lo último', async () => {
  const srv = servidorFalso({ demoraMs: 30 });
  const g = crearGuardador({ eventoId: 2, version: 1, pedir: srv.pedir, esperaMs: 500 });
  g.cambio({ n: 1 });
  await g.ahora();
  assert.deepEqual(srv.hoja, { n: 1 });
  assert.equal(g.pendiente(), false);
});

test('abrir la misma hoja de nuevo frena el guardador anterior', async () => {
  const srv = servidorFalso({ demoraMs: 10 });
  const viejo = crearGuardador({ eventoId: 3, version: 1, pedir: srv.pedir, esperaMs: 20 });
  viejo.cambio({ n: 'viejo' });
  const nuevo = crearGuardador({ eventoId: 3, version: 1, pedir: srv.pedir, esperaMs: 20 });
  await pausa(60);
  assert.equal(srv.llamadas, 0);
  nuevo.cambio({ n: 'nuevo' });
  await nuevo.ahora();
  assert.deepEqual(srv.hoja, { n: 'nuevo' });
  assert.equal(srv.conflictos, 0);
});

test('sin señal reintenta y no pierde lo último', async () => {
  let caida = true;
  const srv = servidorFalso({ demoraMs: 5 });
  const pedir = async (h, v) => { if (caida) throw new TypeError('Failed to fetch'); return srv.pedir(h, v); };
  const estados = [];
  const g = crearGuardador({ eventoId: 4, version: 1, pedir, esperaMs: 5, reintentoMs: 30, alEstado: (e) => estados.push(e) });
  g.cambio({ n: 1 });
  await pausa(20);
  assert.ok(estados.includes('sin-senal'));
  g.cambio({ n: 2 });
  caida = false;
  await pausa(80);
  assert.deepEqual(srv.hoja, { n: 2 });
  assert.equal(g.pendiente(), false);
});
