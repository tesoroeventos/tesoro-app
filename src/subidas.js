import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import multer from 'multer';

export const TIPOS_IMAGEN = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const MAX_IMAGEN = 10 * 1024 * 1024;

// Recibe una foto (JPG, PNG o WebP, hasta 10 MB) en archivosDir/<carpeta>/<id>-<hora>.<ext>.
// Llama a fin(error) con { status, error } o a fin(null, rutaRelativa).
export function recibirImagen(req, res, carpeta, fin) {
  const dir = join(req.app.locals.archivosDir, carpeta);
  multer({
    storage: multer.diskStorage({
      destination: (r, file, cb) => { mkdirSync(dir, { recursive: true }); cb(null, dir); },
      filename: (r, file, cb) => cb(null, `${Number(req.params.id)}-${Date.now()}.${TIPOS_IMAGEN[file.mimetype]}`),
    }),
    defParamCharset: 'utf8',
    limits: { fileSize: MAX_IMAGEN, files: 1 },
    fileFilter: (r, file, cb) => {
      if (TIPOS_IMAGEN[file.mimetype]) return cb(null, true);
      req.fotoRechazada = true;
      cb(null, false);
    },
  }).single('archivo')(req, res, (err) => {
    if (err?.code === 'LIMIT_FILE_SIZE') return fin({ status: 413, error: 'La foto pesa más de 10 MB' });
    if (err) return fin({ status: 400, error: 'No se pudo subir la foto' });
    if (req.fotoRechazada) return fin({ status: 400, error: 'La foto tiene que ser JPG, PNG o WebP' });
    if (!req.file) return fin({ status: 400, error: 'Falta la foto' });
    fin(null, join(carpeta, req.file.filename));
  });
}

export const borrarArchivo = (archivosDir, archivo) => { if (archivo) rmSync(join(archivosDir, archivo), { force: true }); };
