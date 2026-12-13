import express from 'express';
import { requiereEquipo } from './auth.js';
import { rutasIngreso } from './rutas/ingreso.js';
import { rutasAjustes } from './rutas/ajustes.js';
import { rutasPersonas } from './rutas/personas.js';

export function createApp({ db, archivosDir, whatsapp }) {
  const app = express();
  app.use(express.json());
  app.locals.db = db;
  app.locals.archivosDir = archivosDir;
  app.locals.whatsapp = whatsapp;

  app.get('/api/salud', (req, res) => res.json({ ok: true }));
  app.use('/api', rutasIngreso());
  app.use('/api', rutasAjustes());
  app.use('/api', rutasPersonas());
  app.get('/api/eventos', requiereEquipo, (req, res) => res.json([]));

  return app;
}
