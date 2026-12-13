import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const GUARDAR = 14;

export async function hacerBackup(db, dir, hoy) {
  mkdirSync(dir, { recursive: true });
  const ruta = join(dir, `tesoro-${hoy}.db`);
  await db.backup(ruta);
  const viejos = readdirSync(dir).filter((f) => /^tesoro-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
  for (const f of viejos.slice(0, Math.max(0, viejos.length - GUARDAR))) rmSync(join(dir, f), { force: true });
  return ruta;
}
