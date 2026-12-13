import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirDb } from '../src/db.js';
import { createApp } from '../src/app.js';

export function whatsappFalso() {
  return { enviados: [], async enviar(telefono, texto) { this.enviados.push({ telefono, texto }); } };
}

export function appDePrueba() {
  const db = abrirDb(':memory:');
  const archivosDir = mkdtempSync(join(tmpdir(), 'tesoro-'));
  const whatsapp = whatsappFalso();
  const app = createApp({ db, archivosDir, whatsapp });
  return { app, db, archivosDir, whatsapp };
}
