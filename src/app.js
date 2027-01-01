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
import { rutasHojas } from './rutas/hojas.js';
import { rutasMetas } from './rutas/metas.js';
import { rutasImportar } from './rutas/importar.js';
import { rutasConsultas } from './rutas/consultas.js';

export function createApp({ db, archivosDir, whatsapp, appUrl, push = null, claveBot = null }) {
  const app = express();
  app.set('trust proxy', 1); // Railway pone un proxy adelante: req.ip es la IP real
  // La hoja de ruta puede traer la foto de fondo del plano: va con un límite más alto.
  app.use(/^\/api\/eventos\/\d+\/hoja$/, express.json({ limit: '3mb' }));
  app.use(/^\/api\/importar(\/previa)?$/, express.json({ limit: '3mb' }));
  // La consulta del bot trae la charla previa (hasta 20 mensajes).
  app.use(/^\/api\/consultas$/, express.json({ limit: '1mb' }));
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
  app.use('/api', rutasHojas());
  app.use('/api', rutasMetas());
  app.use('/api', rutasImportar());
  app.use('/api', rutasConsultas({ push, claveBot }));
  app.use('/api', rutasNovedades({
    alAsignar: (a, id, ids) => avisarAsignados(a.locals.db, a.locals.whatsapp, id, ids, { appUrl }),
  }));

  app.use('/api', (req, res) => res.status(404).json({ error: 'No existe' }));
  // Cuerpos que no se pueden leer: respuesta en JSON y en castellano.
  app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'La hoja es muy pesada (más de 3 MB). Probá con una foto de fondo más liviana.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Los datos llegaron mal armados' });
    next(err);
  });
  app.use(express.static(fileURLToPath(new URL('../public', import.meta.url))));

  return app;
}
