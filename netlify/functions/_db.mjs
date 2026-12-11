import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

let pool = null;
let schemaReadyPromise = null;

function getConnectionString() {
  return process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL || '';
}

export function getPool() {
  if (pool) return pool;

  const connectionString = getConnectionString();
  if (!connectionString) {
    throw new Error(
      'Falta configurar NETLIFY_DATABASE_URL o DATABASE_URL en las variables de entorno de Netlify.'
    );
  }

  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');

  pool = new Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 5,
  });

  return pool;
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt:')) {
    return false;
  }
  const [, salt, originalHex] = storedHash.split(':');
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export async function ensureSchema() {
  if (schemaReadyPromise) {
    return schemaReadyPromise;
  }

  schemaReadyPromise = (async () => {
    const db = getPool();

    await db.query(`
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
    `);

    await db.query(`
      INSERT INTO carreras (nombre_carrera) VALUES
        ('Ingeniería'),
        ('Enfermería'),
        ('Administración'),
        ('ADC de Diseño de Sistemas')
      ON CONFLICT (nombre_carrera) DO NOTHING;
    `);

    const defaultUser = process.env.PROFESOR_USUARIO || 'profesor';
    const defaultPass = process.env.PROFESOR_CONTRASENA || 'unefa2026';
    const existing = await db.query(
      'SELECT id_profesor FROM profesores WHERE usuario = $1 LIMIT 1',
      [defaultUser]
    );

    if (existing.rowCount === 0) {
      await db.query(
        'INSERT INTO profesores (usuario, contrasena, nombre_completo) VALUES ($1, $2, $3)',
        [defaultUser, hashPassword(defaultPass), 'Profesor UNEFA']
      );
    }
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  return schemaReadyPromise;
}

export async function registrarHistorico({
  idEstudiante = null,
  cedula,
  nombre,
  carrera,
  accion,
  realizadoPor,
  observacion = null,
}) {
  const db = getPool();
  await db.query(
    `INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [idEstudiante, cedula, nombre, carrera, accion, realizadoPor, observacion]
  );
}
