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
  parte_de INTEGER REFERENCES eventos(id) ON DELETE SET NULL,
  edelweiss INTEGER NOT NULL DEFAULT 0,
  creado TEXT NOT NULL,
  actualizado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS eventos_fecha ON eventos (fecha);
CREATE TABLE IF NOT EXISTS asignaciones (
  evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  persona_id INTEGER NOT NULL REFERENCES personas(id),
  monto INTEGER,
  pagado_en TEXT,
  PRIMARY KEY (evento_id, persona_id)
);
CREATE TABLE IF NOT EXISTS novedades (
  id INTEGER PRIMARY KEY,
  que TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('Armar', 'Reparar', 'Retirar', 'Otro')),
  para TEXT,
  donde TEXT,
  evento_id INTEGER REFERENCES eventos(id) ON DELETE SET NULL,
  urgente INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'Pendiente' CHECK (estado IN ('Pendiente', 'Hecha', 'Cerrada')),
  foto_archivo TEXT,
  hecha_por INTEGER REFERENCES personas(id),
  hecha_en TEXT,
  creada TEXT NOT NULL,
  actualizada TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS novedad_asignados (
  novedad_id INTEGER NOT NULL REFERENCES novedades(id) ON DELETE CASCADE,
  persona_id INTEGER NOT NULL REFERENCES personas(id),
  PRIMARY KEY (novedad_id, persona_id)
);
CREATE TABLE IF NOT EXISTS presupuestos (
  id INTEGER PRIMARY KEY,
  numero INTEGER UNIQUE NOT NULL,
  tipo TEXT NOT NULL,
  cliente TEXT,
  lugar TEXT,
  fecha_evento TEXT,
  fechas TEXT,
  fecha_emision TEXT NOT NULL,
  descuento INTEGER NOT NULL DEFAULT 0,
  estado TEXT NOT NULL DEFAULT 'Presupuestado' CHECK (estado IN ('Presupuestado', 'Confirmado', 'Cancelado')),
  lamina TEXT NOT NULL DEFAULT 'auto' CHECK (lamina IN ('auto', 'si', 'no')),
  condiciones TEXT NOT NULL DEFAULT 'generales',
  evento_id INTEGER UNIQUE REFERENCES eventos(id) ON DELETE SET NULL,
  creado TEXT NOT NULL,
  actualizado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS presupuesto_servicios (
  id INTEGER PRIMARY KEY,
  presupuesto_id INTEGER NOT NULL REFERENCES presupuestos(id) ON DELETE CASCADE,
  orden INTEGER NOT NULL,
  descripcion TEXT NOT NULL,
  monto INTEGER NOT NULL,
  detalle TEXT
);
CREATE TABLE IF NOT EXISTS cobros (
  id INTEGER PRIMARY KEY,
  evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  monto INTEGER NOT NULL,
  nota TEXT,
  creado TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS gastos (
  id INTEGER PRIMARY KEY,
  evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  persona_id INTEGER REFERENCES personas(id),
  concepto TEXT NOT NULL,
  monto INTEGER NOT NULL,
  foto_archivo TEXT,
  estado TEXT NOT NULL CHECK (estado IN ('Pendiente', 'Aprobado', 'Rechazado')),
  pagado_en TEXT,
  creado TEXT NOT NULL
);

-- Hoja de ruta (etapa 4): borrador y última versión publicada, en JSON.
CREATE TABLE IF NOT EXISTS hojas_ruta (
  evento_id INTEGER PRIMARY KEY REFERENCES eventos(id) ON DELETE CASCADE,
  borrador TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  publicada TEXT,
  version_pub INTEGER NOT NULL DEFAULT 0,
  publicada_en TEXT,
  actualizado TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS hoja_cambios (
  id INTEGER PRIMARY KEY,
  evento_id INTEGER NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  texto TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS hoja_cambios_evento ON hoja_cambios(evento_id, id);

-- Catálogos de la hoja de ruta. Borrar es baja lógica: las hojas que los usan los siguen dibujando.
CREATE TABLE IF NOT EXISTS tipos_luz (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  sigla TEXT NOT NULL,
  color TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS catalogo_equipos (
  id INTEGER PRIMARY KEY,
  categoria TEXT NOT NULL,
  nombre TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS vehiculos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  patente TEXT,
  notas TEXT,
  activo INTEGER NOT NULL DEFAULT 1
);

-- Gastos generales del mes (etapa 5): monotributo, seguros, cocheras, cuotas. Sin evento.
CREATE TABLE IF NOT EXISTS gastos_generales (
  id INTEGER PRIMARY KEY,
  fecha TEXT NOT NULL,
  concepto TEXT NOT NULL,
  categoria TEXT NOT NULL,
  monto INTEGER NOT NULL,
  pagado_por INTEGER REFERENCES personas(id),
  nota TEXT,
  origen TEXT,
  devuelto_en TEXT,
  creado TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS gastos_generales_fecha ON gastos_generales(fecha);
