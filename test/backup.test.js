import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { abrirDb } from '../src/db.js';
import { hacerBackup } from '../src/backup.js';

test('backup crea el archivo y deja solo 14', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'bk-'));
  const db = abrirDb(join(dir, 'tesoro.db'));
  db.prepare("INSERT INTO personas (nombre) VALUES ('Nico')").run();
  const bkDir = join(dir, 'backups');
  abrirDb(join(bkDir, 'x.db')).close();
  for (let d = 1; d <= 14; d++) writeFileSync(join(bkDir, `tesoro-2027-01-${String(d).padStart(2, '0')}.db`), 'viejo');
  const ruta = await hacerBackup(db, bkDir, '2027-01-15');
  assert.equal(ruta, join(bkDir, 'tesoro-2027-01-15.db'));
  const copia = new Database(ruta, { readonly: true });
  assert.equal(copia.prepare('SELECT nombre FROM personas').get().nombre, 'Nico');
  const quedan = readdirSync(bkDir).filter((f) => /^tesoro-.*\.db$/.test(f)).sort();
  assert.equal(quedan.length, 14);
  assert.equal(quedan[0], 'tesoro-2027-01-02.db');
  assert.ok(readdirSync(bkDir).includes('x.db'));
});
