import cron from 'node-cron';
import { hoyAR } from './fechas.js';
import { enviarResumenes } from './avisos.js';
import { hacerBackup } from './backup.js';

const ZONA = 'America/Argentina/Buenos_Aires';

export function programarTareas({ db, whatsapp, backupDir, log = console }) {
  const tareas = [];
  if (whatsapp) {
    tareas.push(cron.schedule('0 8 * * 1,3', () => enviarResumenes(db, whatsapp, hoyAR(), { log }), { name: 'resumen-whatsapp', timezone: ZONA }));
  }
  tareas.push(cron.schedule('0 3 * * *', async () => {
    try {
      log.info(`Backup guardado en ${await hacerBackup(db, backupDir, hoyAR())}`);
    } catch (err) {
      log.error(`Falló el backup: ${err.message}`);
    }
  }, { name: 'backup-diario', timezone: ZONA }));
  return tareas;
}
