import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { abrirDb } from './db.js';
import { createApp } from './app.js';
import { crearClienteWhatsApp } from './whatsapp.js';
import { programarTareas } from './tareas.js';

const DB_PATH = process.env.DB_PATH || './data/tesoro.db';
const ARCHIVOS_DIR = resolve(process.env.ARCHIVOS_DIR || './data/archivos');
const BACKUP_DIR = resolve(process.env.BACKUP_DIR || './data/backups');
const PORT = Number(process.env.PORT || 3000);

mkdirSync(ARCHIVOS_DIR, { recursive: true });
const db = abrirDb(DB_PATH);

let whatsapp = null;
if (process.env.ULTRAMSG_INSTANCE && process.env.ULTRAMSG_TOKEN) {
  whatsapp = crearClienteWhatsApp({ instance: process.env.ULTRAMSG_INSTANCE, token: process.env.ULTRAMSG_TOKEN });
} else {
  console.warn('Faltan ULTRAMSG_INSTANCE o ULTRAMSG_TOKEN: no se van a mandar avisos de WhatsApp.');
}

const app = createApp({ db, archivosDir: ARCHIVOS_DIR, whatsapp });
programarTareas({ db, whatsapp, backupDir: BACKUP_DIR });
app.listen(PORT, () => console.log(`Tesoro escuchando en el puerto ${PORT}`));
