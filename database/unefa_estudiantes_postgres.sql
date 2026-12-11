-- ============================================================================
-- Esquema PostgreSQL (para Netlify DB / Neon / Supabase)
-- Nota: Las Netlify Functions también crean estas tablas automáticamente
--       al primer arranque si aún no existen.
-- ============================================================================

CREATE TABLE IF NOT EXISTS profesores (
  id_profesor SERIAL PRIMARY KEY,
  usuario VARCHAR(50) NOT NULL UNIQUE,
  contrasena VARCHAR(255) NOT NULL,
  nombre_completo VARCHAR(120) NOT NULL,
  fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS carreras (
  id_carrera SERIAL PRIMARY KEY,
  nombre_carrera VARCHAR(100) NOT NULL UNIQUE
);

INSERT INTO carreras (nombre_carrera) VALUES
  ('Ingeniería'),
  ('Enfermería'),
  ('Administración'),
  ('ADC de Diseño de Sistemas')
ON CONFLICT (nombre_carrera) DO NOTHING;

CREATE TABLE IF NOT EXISTS estudiantes (
  id_estudiante SERIAL PRIMARY KEY,
  cedula VARCHAR(20) NOT NULL UNIQUE,
  nombre VARCHAR(120) NOT NULL,
  id_carrera INTEGER NOT NULL REFERENCES carreras(id_carrera) ON UPDATE CASCADE ON DELETE RESTRICT,
  estado VARCHAR(20) NOT NULL DEFAULT 'Activo' CHECK (estado IN ('Activo', 'Inactivo')),
  fecha_registro TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS historico (
  id_historico SERIAL PRIMARY KEY,
  id_estudiante INTEGER NULL REFERENCES estudiantes(id_estudiante) ON UPDATE CASCADE ON DELETE SET NULL,
  cedula VARCHAR(20) NOT NULL,
  nombre VARCHAR(120) NOT NULL,
  carrera VARCHAR(100) NOT NULL,
  accion VARCHAR(20) NOT NULL CHECK (accion IN ('REGISTRO', 'MODIFICACION', 'ELIMINACION', 'CONSULTA', 'IMPRESION')),
  realizado_por VARCHAR(50) NOT NULL,
  observacion VARCHAR(255) NULL,
  fecha_hora TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
