import express from 'express';
import { fileURLToPath } from 'node:url';
import { rutasIngreso } from './rutas/ingreso.js';
import { rutasAjustes } from './rutas/ajustes.js';
import { rutasPersonas } from './rutas/personas.js';
import { rutasEventos } from './rutas/eventos.js';
import { rutasNovedades } from './rutas/novedades.js';
import { avisarAsignados } from './avisos-novedades.js';
import { rutasPresupuestos } from './rutas/presupuestos.js';
import { rutasFinanzas } from './rutas/finanzas.js';
import { rutasGastos } from './rutas/gastos.js';

export function createApp({ db, archivosDir, whatsapp, appUrl }) {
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
  app.use('/api', rutasPresupuestos());
  app.use('/api', rutasFinanzas());
  app.use('/api', rutasGastos());
  app.use('/api', rutasNovedades({
    alAsignar: (a, id, ids) => avisarAsignados(a.locals.db, a.locals.whatsapp, id, ids, { appUrl }),
  }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'No existe' }));
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  return app;
}
