import express from 'express';

export function createApp({ db, archivosDir, whatsapp }) {
  const app = express();
  app.use(express.json());
  app.locals.db = db;
  app.locals.archivosDir = archivosDir;
  app.locals.whatsapp = whatsapp;

  app.get('/api/salud', (req, res) => res.json({ ok: true }));

  return app;
}
