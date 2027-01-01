import Database from 'better-sqlite3';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export function abrirDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  migrar(db);
  return db;
}

// Cada migración lleva la base de la versión i a la i+1 (PRAGMA user_version).
const MIGRACIONES = [
  // 1: montos del personal sin tarifa. NULL = sin cargar; se agrega pagado_en.
  (db) => {
    const columnas = db.prepare('PRAGMA table_info(asignaciones)').all().map((c) => c.name);
    if (columnas.includes('pagado_en')) return; // base nueva: el schema ya viene así
    db.exec(`CREATE TABLE asignaciones_nueva (
        evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
        persona_id INTEGER NOT NULL REFERENCES personas(id),
        monto INTEGER,
        pagado_en TEXT,
        PRIMARY KEY (evento_id, persona_id));
      INSERT INTO asignaciones_nueva (evento_id, persona_id, monto)
        SELECT a.evento_id, a.persona_id,
          CASE WHEN p.es_socio = 1 OR a.monto = 0 THEN NULL ELSE a.monto END
        FROM asignaciones a JOIN personas p ON p.id = a.persona_id;
      DROP TABLE asignaciones;
      ALTER TABLE asignaciones_nueva RENAME TO asignaciones;`);
  },
  // 2: una base que ya venía usándose arranca finanzas en 2027 (hasta fin de 2026 se lleva en las planillas).
  (db) => {
    if (db.prepare('SELECT 1 FROM eventos LIMIT 1').get()) {
      db.prepare("INSERT OR IGNORE INTO ajustes (clave, valor) VALUES ('finanzas_desde', '2027-01-01')").run();
    }
  },
  // 3: los eventos que vienen de una carga de las planillas llevan su origen (agenda-2026, finanzas-2026).
  (db) => {
    const columnas = db.prepare('PRAGMA table_info(eventos)').all().map((c) => c.name);
    if (!columnas.includes('origen')) db.exec('ALTER TABLE eventos ADD COLUMN origen TEXT');
  },
  // 4: presupuestos de varios días (cada día es un evento, parte del primero) y condiciones para la municipalidad.
  (db) => {
    const ev = db.prepare('PRAGMA table_info(eventos)').all().map((c) => c.name);
    if (!ev.includes('parte_de')) db.exec('ALTER TABLE eventos ADD COLUMN parte_de INTEGER REFERENCES eventos(id) ON DELETE SET NULL');
    const pr = db.prepare('PRAGMA table_info(presupuestos)').all().map((c) => c.name);
    if (!pr.includes('fechas')) db.exec('ALTER TABLE presupuestos ADD COLUMN fechas TEXT');
    if (!pr.includes('condiciones')) db.exec("ALTER TABLE presupuestos ADD COLUMN condiciones TEXT NOT NULL DEFAULT 'generales'");
    db.exec('CREATE INDEX IF NOT EXISTS eventos_parte_de ON eventos (parte_de)');
  },
  // 5: detalle de cada servicio del presupuesto (lo que incluye, sin precio).
  (db) => {
    const cols = db.prepare('PRAGMA table_info(presupuesto_servicios)').all().map((c) => c.name);
    if (!cols.includes('detalle')) db.exec('ALTER TABLE presupuesto_servicios ADD COLUMN detalle TEXT');
  },
  // 6: eventos del salón Edelweiss (de Matias, no de Tesoro): van en la agenda y no tocan finanzas.
  (db) => {
    const cols = db.prepare('PRAGMA table_info(eventos)').all().map((c) => c.name);
    if (!cols.includes('edelweiss')) db.exec('ALTER TABLE eventos ADD COLUMN edelweiss INTEGER NOT NULL DEFAULT 0');
    // Se marcan por el lugar, salvo los que tienen plata o vínculos de Tesoro (presupuesto, historia, varios días).
    db.exec(`UPDATE eventos SET edelweiss = 1, monto = NULL WHERE lower(coalesce(lugar, '')) LIKE '%edelweiss%'
      AND coalesce(origen, '') != 'finanzas-2026' AND parte_de IS NULL
      AND NOT EXISTS (SELECT 1 FROM presupuestos p WHERE p.evento_id = eventos.id)
      AND NOT EXISTS (SELECT 1 FROM eventos h WHERE h.parte_de = eventos.id)
      AND NOT EXISTS (SELECT 1 FROM cobros c WHERE c.evento_id = eventos.id)`);
  },
  // 7: lo que un socio paga de su bolsillo queda a devolver hasta que se marca como devuelto.
  (db) => {
    const cols = db.prepare('PRAGMA table_info(gastos_generales)').all().map((c) => c.name);
    if (!cols.includes('devuelto_en')) db.exec('ALTER TABLE gastos_generales ADD COLUMN devuelto_en TEXT');
  },
  // 8: consultas que manda el bot de WhatsApp y suscripciones push de los socios.
  (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS consultas_whatsapp (
      id INTEGER PRIMARY KEY, fecha TEXT, fecha_texto TEXT, numero TEXT NOT NULL, mensaje TEXT NOT NULL DEFAULT '',
      disponibilidad TEXT NOT NULL DEFAULT '', recibida TEXT NOT NULL, atendida_en TEXT, creado TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS suscripciones_push (
      id INTEGER PRIMARY KEY, endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth TEXT NOT NULL, admin_id INTEGER, creado TEXT NOT NULL);`);
  },
  // 9: la charla de WhatsApp de cada consulta (cliente y bot).
  (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS consultas_mensajes (
      id INTEGER PRIMARY KEY, consulta_id INTEGER NOT NULL REFERENCES consultas_whatsapp(id) ON DELETE CASCADE,
      rol TEXT NOT NULL, texto TEXT NOT NULL, hora TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS consultas_mensajes_consulta ON consultas_mensajes(consulta_id, hora, id);`);
  },
  // 10: metas del año de los socios, con pasos y notas de avance.
  (db) => {
    db.exec(`CREATE TABLE IF NOT EXISTS metas (
      id INTEGER PRIMARY KEY, anio INTEGER NOT NULL, titulo TEXT NOT NULL, categoria TEXT NOT NULL,
      responsable_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
      persona_id INTEGER REFERENCES personas(id) ON DELETE SET NULL,
      fecha_limite TEXT, avance_manual INTEGER NOT NULL DEFAULT 0, concluida_en TEXT, creada TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS metas_anio ON metas(anio);
    CREATE TABLE IF NOT EXISTS meta_pasos (
      id INTEGER PRIMARY KEY, meta_id INTEGER NOT NULL REFERENCES metas(id) ON DELETE CASCADE,
      texto TEXT NOT NULL, hecho INTEGER NOT NULL DEFAULT 0, orden INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS meta_notas (
      id INTEGER PRIMARY KEY, meta_id INTEGER NOT NULL REFERENCES metas(id) ON DELETE CASCADE,
      texto TEXT NOT NULL, fecha TEXT NOT NULL, admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL, creada TEXT NOT NULL);`);
  },
];

function migrar(db) {
  let version = db.pragma('user_version', { simple: true });
  while (version < MIGRACIONES.length) {
    db.pragma('foreign_keys = OFF');
    db.transaction(() => MIGRACIONES[version](db))();
    db.pragma('foreign_keys = ON');
    version += 1;
    db.pragma(`user_version = ${version}`);
  }
}
