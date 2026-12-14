import express from 'express';
import { fileURLToPath } from 'node:url';
import { rutasIngreso } from './rutas/ingreso.js';
import { rutasAjustes } from './rutas/ajustes.js';
import { rutasPersonas } from './rutas/personas.js';
import { rutasEventos } from './rutas/eventos.js';
import { rutasNovedades } from './rutas/novedades.js';

export function createApp({ db, archivosDir, whatsapp }) {
  const app = express();
  app.set('trust proxy', 1); // Railway pone un proxy adelante: req.ip es la IP real
  app.use(express.json());
  app.locals.db = db;
  app.locals.archivosDir = archivosDir;
  app.locals.whatsapp = whatsapp;

  app.get('/api/salud', (req, res) => res.json({ ok: true }));
  app.use('/api', rutasIngreso());
  app.use('/api', rutasAjustes());
  app.use('/api', rutasPersonas());
  app.use('/api', rutasEventos());
  app.use('/api', rutasNovedades());

  app.use('/api', (req, res) => res.status(404).json({ error: 'No existe' }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  return app;
}
