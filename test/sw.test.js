// La app tiene que funcionar sin señal con lo que guarda el service worker.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const shell = JSON.parse(sw.match(/const SHELL = (\[[^\]]*\])/s)[1].replace(/'/g, '"'));

test('el PDF de la hoja se puede armar sin señal', () => {
  assert.ok(shell.includes('vendor/jspdf.umd.min.js'));
});

test('todo lo que guarda el service worker existe', () => {
  for (const f of shell.filter((x) => x !== './')) assert.ok(existsSync(new URL(`../public/${f}`, import.meta.url)), f);
});
