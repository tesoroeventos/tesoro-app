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

import request from 'supertest';
import { definirPinEquipo, crearAdmin } from '../src/auth.js';

export async function tokenEquipo(app) {
  const db = app.locals.db;
  if (!db.prepare("SELECT 1 FROM ajustes WHERE clave = 'pin_equipo_hash'").get()) await definirPinEquipo(db, '1234');
  const res = await request(app).post('/api/ingreso/equipo').send({ pin: '1234' });
  return res.body.token;
}

export async function tokenAdmin(app) {
  const db = app.locals.db;
  if (!db.prepare("SELECT 1 FROM admins WHERE usuario = 'matias'").get()) await crearAdmin(db, 'matias', 'Matias', 'clave-matias');
  const res = await request(app).post('/api/ingreso/admin').send({ usuario: 'matias', clave: 'clave-matias' });
  return res.body.token;
}
