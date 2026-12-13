import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (ruta) => JSON.parse(readFileSync(new URL(ruta, import.meta.url), 'utf8'));
const minimo = (rango) => Number(String(rango).match(/(\d+)/)[1]);

// Railway elige la versión de Node según "engines". Si permite una que better-sqlite3 no soporta,
// el servidor se cae con "Segmentation fault" apenas abre la base (pasó el 13/12/2026 con Node 20).
test('la versión de Node pedida alcanza para better-sqlite3', () => {
  const app = leer('../package.json');
  const sqlite = leer('../node_modules/better-sqlite3/package.json');
  assert.ok(minimo(app.engines.node) >= minimo(sqlite.engines.node),
    `package.json pide Node ${app.engines.node} y better-sqlite3 necesita ${sqlite.engines.node}`);
});
