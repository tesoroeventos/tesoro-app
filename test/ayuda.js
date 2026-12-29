import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { abrirDb } from '../src/db.js';
import { createApp } from '../src/app.js';

export function whatsappFalso() {
  return { enviados: [], async enviar(telefono, texto) { this.enviados.push({ telefono, texto }); } };
}

export function appDePrueba(opciones = {}) {
  const db = abrirDb(':memory:');
  const archivosDir = mkdtempSync(join(tmpdir(), 'tesoro-'));
  const whatsapp = 'whatsapp' in opciones ? opciones.whatsapp : whatsappFalso();
  const app = createApp({ db, archivosDir, whatsapp, appUrl: opciones.appUrl, push: opciones.push ?? null, claveBot: 'claveBot' in opciones ? opciones.claveBot : null });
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

const authDe = (t) => ({ Authorization: `Bearer ${t}` });

export async function prepararNovedades(opciones) {
  const ctx = appDePrueba(opciones);
  ctx.tAd = await tokenAdmin(ctx.app);
  ctx.tEq = await tokenEquipo(ctx.app);
  const persona = async (body) => (await request(ctx.app).post('/api/personas').set(authDe(ctx.tAd)).send(body).expect(201)).body.id;
  ctx.idNico = await persona({ nombre: 'Nico', telefono: '5491100000001' });
  ctx.idLean = await persona({ nombre: 'Lean' });
  ctx.idFacu = await persona({ nombre: 'Facu', telefono: '5491100000003' });
  ctx.idEvento = (await request(ctx.app).post('/api/eventos').set(authDe(ctx.tAd))
    .send({ fecha: '2027-01-15', estado: 'Confirmado', tipo: 'Casamiento', personal: [] })).body.id;
  ctx.crear = (body) => request(ctx.app).post('/api/novedades').set(authDe(ctx.tAd)).send({ que: 'Cambiar conector del sub 2', tipo: 'Reparar', asignados: [], ...body });
  return ctx;
}

