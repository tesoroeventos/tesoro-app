CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY,
  usuario TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  clave_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ajustes (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sesiones (
  token TEXT PRIMARY KEY,
  rol TEXT NOT NULL CHECK (rol IN ('equipo', 'admin')),
  admin_id INTEGER REFERENCES admins(id),
  pin_version INTEGER,
  creada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS personas (
  id INTEGER PRIMARY KEY,
  nombre TEXT UNIQUE NOT NULL,
  telefono TEXT,
  tarifa INTEGER NOT NULL DEFAULT 0,
  activo INTEGER NOT NULL DEFAULT 1,
  es_socio INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS eventos (
  id INTEGER PRIMARY KEY,
  fecha TEXT NOT NULL,
  estado TEXT NOT NULL CHECK (estado IN ('Confirmado', 'Pendiente', 'Tentativo', 'Cancelado')),
  tipo TEXT NOT NULL,
  cliente TEXT,
  lugar TEXT,
  servicio TEXT,
  vehiculo TEXT,
  observaciones TEXT,
  monto INTEGER,
  rider_archivo TEXT,
  rider_nombre TEXT,
  creado TEXT NOT NULL,
  actualizado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS eventos_fecha ON eventos (fecha);
CREATE TABLE IF NOT EXISTS asignaciones (
  evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  persona_id INTEGER NOT NULL REFERENCES personas(id),
  monto INTEGER NOT NULL,
  PRIMARY KEY (evento_id, persona_id)
);
