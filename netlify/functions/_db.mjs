import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';
import pg from 'pg';

const { Pool } = pg;

const CARRERAS_INICIALES = [
  { id_carrera: 1, nombre_carrera: 'Ingeniería' },
  { id_carrera: 2, nombre_carrera: 'Enfermería' },
  { id_carrera: 3, nombre_carrera: 'Administración' },
  { id_carrera: 4, nombre_carrera: 'ADC de Diseño de Sistemas' },
];

let pool = null;
let pgSchemaPromise = null;

function getConnectionString() {
  return process.env.NETLIFY_DATABASE_URL || process.env.DATABASE_URL || '';
}

function usaPostgres() {
  return getConnectionString() !== '';
}

function getPool() {
  if (pool) return pool;
  const connectionString = getConnectionString();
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

function crearErrorHttp(mensaje, status) {
  const err = new Error(mensaje);
  err.status = status;
  return err;
}

/* ============================================================================
 * Backend 1: PostgreSQL (si DATABASE_URL / NETLIFY_DATABASE_URL está configurado)
 * ========================================================================== */

async function ensurePgSchema() {
  if (pgSchemaPromise) return pgSchemaPromise;

  pgSchemaPromise = (async () => {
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
    pgSchemaPromise = null;
    throw err;
  });

  return pgSchemaPromise;
}

/* ============================================================================
 * Backend 2: Netlify Blobs (automático sin configurar variables de entorno)
 * ========================================================================== */

function getBlobsStore() {
  return getStore('unefa-estudiantes');
}

async function readBlobsState() {
  const store = getBlobsStore();

  let [profesores, estudiantesData, historicoData] = await Promise.all([
    store.get('profesores', { type: 'json' }),
    store.get('estudiantes', { type: 'json' }),
    store.get('historico', { type: 'json' }),
  ]);

  if (!Array.isArray(profesores) || profesores.length === 0) {
    const defaultUser = process.env.PROFESOR_USUARIO || 'profesor';
    const defaultPass = process.env.PROFESOR_CONTRASENA || 'unefa2026';
    profesores = [
      {
        id_profesor: 1,
        usuario: defaultUser,
        contrasena: hashPassword(defaultPass),
        nombre_completo: 'Profesor UNEFA',
        fecha_creacion: new Date().toISOString(),
      },
    ];
    await store.setJSON('profesores', profesores);
  }

  if (!estudiantesData || !Array.isArray(estudiantesData.items)) {
    estudiantesData = { nextId: 1, items: [] };
    await store.setJSON('estudiantes', estudiantesData);
  }

  if (!historicoData || !Array.isArray(historicoData.items)) {
    historicoData = { nextId: 1, items: [] };
    await store.setJSON('historico', historicoData);
  }

  return { store, profesores, estudiantesData, historicoData };
}

async function appendBlobsHistorico(store, historicoData, entry) {
  const item = {
    id_historico: historicoData.nextId++,
    id_estudiante: entry.idEstudiante ?? null,
    cedula: entry.cedula,
    nombre: entry.nombre,
    carrera: entry.carrera,
    accion: entry.accion,
    realizado_por: entry.realizadoPor,
    observacion: entry.observacion || null,
    fecha_hora: new Date().toISOString(),
  };
  historicoData.items.unshift(item);
  await store.setJSON('historico', historicoData);
}

/* ============================================================================
 * API unificada usada por todas las Netlify Functions
 * ========================================================================== */

export async function findProfesorByUsuario(usuario) {
  if (usaPostgres()) {
    await ensurePgSchema();
    const db = getPool();
    const res = await db.query(
      'SELECT id_profesor, usuario, contrasena, nombre_completo FROM profesores WHERE usuario = $1 LIMIT 1',
      [usuario]
    );
    return res.rows[0] || null;
  }

  const { profesores } = await readBlobsState();
  return profesores.find((p) => p.usuario === usuario) || null;
}

export async function listEstudiantes({ buscar = '', idCarrera = 0, esConsulta = false, realizadoPor = 'profesor' }) {
  if (usaPostgres()) {
    await ensurePgSchema();
    const db = getPool();
    const condiciones = [];
    const params = [];

    if (buscar !== '') {
      params.push(`%${buscar}%`);
      const idx = params.length;
      condiciones.push(`(e.cedula ILIKE $${idx} OR e.nombre ILIKE $${idx})`);
    }
    if (Number.isInteger(idCarrera) && idCarrera > 0) {
      params.push(idCarrera);
      condiciones.push(`e.id_carrera = $${params.length}`);
    }

    let sql = `
      SELECT e.id_estudiante, e.cedula, e.nombre, e.id_carrera, e.estado, e.fecha_registro, c.nombre_carrera
      FROM estudiantes e
      INNER JOIN carreras c ON c.id_carrera = e.id_carrera
    `;
    if (condiciones.length > 0) {
      sql += ' WHERE ' + condiciones.join(' AND ');
    }
    sql += ' ORDER BY e.fecha_registro DESC, e.id_estudiante DESC';

    const [estudiantesRes, carrerasRes, conteoRes] = await Promise.all([
      db.query(sql, params),
      db.query('SELECT id_carrera, nombre_carrera FROM carreras ORDER BY id_carrera ASC'),
      db.query(`
        SELECT c.id_carrera, c.nombre_carrera, COUNT(e.id_estudiante)::int AS total
        FROM carreras c
        LEFT JOIN estudiantes e ON e.id_carrera = c.id_carrera
        GROUP BY c.id_carrera, c.nombre_carrera
        ORDER BY c.id_carrera ASC
      `),
    ]);

    if (esConsulta && (buscar !== '' || idCarrera > 0)) {
      const carreraObj = carrerasRes.rows.find((c) => Number(c.id_carrera) === idCarrera);
      await db.query(
        `INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
         VALUES ($1, $2, $3, $4, 'CONSULTA', $5, $6)`,
        [
          null,
          buscar !== '' ? buscar : 'CONSULTA',
          `Consulta de estudiantes (${estudiantesRes.rows.length} resultado/s)`,
          carreraObj ? carreraObj.nombre_carrera : 'Todas',
          realizadoPor,
          `Criterio buscado: ${buscar !== '' ? buscar : 'Filtro por carrera'}`,
        ]
      );
    }

    return {
      estudiantes: estudiantesRes.rows,
      carreras: carrerasRes.rows,
      conteo: conteoRes.rows,
    };
  }

  const { store, estudiantesData, historicoData } = await readBlobsState();
  const mapaCarreras = new Map(CARRERAS_INICIALES.map((c) => [c.id_carrera, c.nombre_carrera]));
  const buscarLower = buscar.toLowerCase();

  const filtrados = estudiantesData.items
    .filter((est) => {
      if (buscarLower !== '') {
        const matchCedula = est.cedula.toLowerCase().includes(buscarLower);
        const matchNombre = est.nombre.toLowerCase().includes(buscarLower);
        if (!matchCedula && !matchNombre) return false;
      }
      if (idCarrera > 0 && Number(est.id_carrera) !== idCarrera) {
        return false;
      }
      return true;
    })
    .map((est) => ({
      ...est,
      nombre_carrera: mapaCarreras.get(Number(est.id_carrera)) || '',
    }))
    .sort((a, b) => b.id_estudiante - a.id_estudiante);

  const conteo = CARRERAS_INICIALES.map((c) => ({
    id_carrera: c.id_carrera,
    nombre_carrera: c.nombre_carrera,
    total: estudiantesData.items.filter((e) => Number(e.id_carrera) === c.id_carrera).length,
  }));

  if (esConsulta && (buscar !== '' || idCarrera > 0)) {
    await appendBlobsHistorico(store, historicoData, {
      idEstudiante: null,
      cedula: buscar !== '' ? buscar : 'CONSULTA',
      nombre: `Consulta de estudiantes (${filtrados.length} resultado/s)`,
      carrera: idCarrera > 0 ? mapaCarreras.get(idCarrera) || 'Todas' : 'Todas',
      accion: 'CONSULTA',
      realizadoPor,
      observacion: `Criterio buscado: ${buscar !== '' ? buscar : 'Filtro por carrera'}`,
    });
  }

  return {
    estudiantes: filtrados,
    carreras: CARRERAS_INICIALES,
    conteo,
  };
}

export async function createEstudiante({ cedula, nombre, idCarrera, realizadoPor }) {
  if (usaPostgres()) {
    await ensurePgSchema();
    const db = getPool();

    const carreraRes = await db.query(
      'SELECT id_carrera, nombre_carrera FROM carreras WHERE id_carrera = $1',
      [idCarrera]
    );
    if (carreraRes.rowCount === 0) {
      throw crearErrorHttp('La carrera seleccionada no es válida.', 400);
    }
    const nombreCarrera = carreraRes.rows[0].nombre_carrera;

    try {
      const insertRes = await db.query(
        `INSERT INTO estudiantes (cedula, nombre, id_carrera)
         VALUES ($1, $2, $3)
         RETURNING id_estudiante`,
        [cedula, nombre, idCarrera]
      );
      const nuevoId = insertRes.rows[0].id_estudiante;

      await db.query(
        `INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
         VALUES ($1, $2, $3, $4, 'REGISTRO', $5, 'Registro inicial del estudiante')`,
        [nuevoId, cedula, nombre, nombreCarrera, realizadoPor]
      );

      return nuevoId;
    } catch (err) {
      if (err.code === '23505') {
        throw crearErrorHttp(`Ya existe un estudiante con la cédula ${cedula}.`, 409);
      }
      throw err;
    }
  }

  const carreraObj = CARRERAS_INICIALES.find((c) => c.id_carrera === idCarrera);
  if (!carreraObj) {
    throw crearErrorHttp('La carrera seleccionada no es válida.', 400);
  }

  const { store, estudiantesData, historicoData } = await readBlobsState();
  const duplicado = estudiantesData.items.some(
    (e) => e.cedula.trim().toLowerCase() === cedula.toLowerCase()
  );
  if (duplicado) {
    throw crearErrorHttp(`Ya existe un estudiante con la cédula ${cedula}.`, 409);
  }

  const nuevo = {
    id_estudiante: estudiantesData.nextId++,
    cedula,
    nombre,
    id_carrera: idCarrera,
    estado: 'Activo',
    fecha_registro: new Date().toISOString(),
  };
  estudiantesData.items.push(nuevo);
  await store.setJSON('estudiantes', estudiantesData);

  await appendBlobsHistorico(store, historicoData, {
    idEstudiante: nuevo.id_estudiante,
    cedula,
    nombre,
    carrera: carreraObj.nombre_carrera,
    accion: 'REGISTRO',
    realizadoPor,
    observacion: 'Registro inicial del estudiante',
  });

  return nuevo.id_estudiante;
}

export async function updateEstudiante({ idEstudiante, cedula, nombre, idCarrera, estado, realizadoPor }) {
  if (usaPostgres()) {
    await ensurePgSchema();
    const db = getPool();

    const carreraRes = await db.query(
      'SELECT nombre_carrera FROM carreras WHERE id_carrera = $1',
      [idCarrera]
    );
    if (carreraRes.rowCount === 0) {
      throw crearErrorHttp('Carrera inválida.', 400);
    }
    const nombreCarrera = carreraRes.rows[0].nombre_carrera;

    try {
      const upd = await db.query(
        `UPDATE estudiantes
         SET cedula = $1, nombre = $2, id_carrera = $3, estado = $4
         WHERE id_estudiante = $5`,
        [cedula, nombre, idCarrera, estado, idEstudiante]
      );
      if (upd.rowCount === 0) {
        throw crearErrorHttp('Estudiante no encontrado.', 404);
      }

      await db.query(
        `INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
         VALUES ($1, $2, $3, $4, 'MODIFICACION', $5, $6)`,
        [idEstudiante, cedula, nombre, nombreCarrera, realizadoPor, `Actualización de datos (Estado: ${estado})`]
      );
      return;
    } catch (err) {
      if (err.code === '23505') {
        throw crearErrorHttp(`Ya existe otro estudiante con la cédula ${cedula}.`, 409);
      }
      throw err;
    }
  }

  const carreraObj = CARRERAS_INICIALES.find((c) => c.id_carrera === idCarrera);
  if (!carreraObj) {
    throw crearErrorHttp('Carrera inválida.', 400);
  }

  const { store, estudiantesData, historicoData } = await readBlobsState();
  const idx = estudiantesData.items.findIndex((e) => Number(e.id_estudiante) === idEstudiante);
  if (idx === -1) {
    throw crearErrorHttp('Estudiante no encontrado.', 404);
  }

  const duplicado = estudiantesData.items.some(
    (e) => Number(e.id_estudiante) !== idEstudiante && e.cedula.trim().toLowerCase() === cedula.toLowerCase()
  );
  if (duplicado) {
    throw crearErrorHttp(`Ya existe otro estudiante con la cédula ${cedula}.`, 409);
  }

  estudiantesData.items[idx] = {
    ...estudiantesData.items[idx],
    cedula,
    nombre,
    id_carrera: idCarrera,
    estado,
  };
  await store.setJSON('estudiantes', estudiantesData);

  await appendBlobsHistorico(store, historicoData, {
    idEstudiante,
    cedula,
    nombre,
    carrera: carreraObj.nombre_carrera,
    accion: 'MODIFICACION',
    realizadoPor,
    observacion: `Actualización de datos (Estado: ${estado})`,
  });
}

export async function deleteEstudiante({ idEstudiante, realizadoPor }) {
  if (usaPostgres()) {
    await ensurePgSchema();
    const db = getPool();

    const estRes = await db.query(
      `SELECT e.id_estudiante, e.cedula, e.nombre, c.nombre_carrera
       FROM estudiantes e
       INNER JOIN carreras c ON c.id_carrera = e.id_carrera
       WHERE e.id_estudiante = $1`,
      [idEstudiante]
    );
    if (estRes.rowCount === 0) {
      throw crearErrorHttp('El estudiante no existe.', 404);
    }
    const est = estRes.rows[0];

    await db.query('DELETE FROM estudiantes WHERE id_estudiante = $1', [idEstudiante]);
    await db.query(
      `INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
       VALUES ($1, $2, $3, $4, 'ELIMINACION', $5, 'Registro eliminado por el profesor')`,
      [null, est.cedula, est.nombre, est.nombre_carrera, realizadoPor]
    );
    return;
  }

  const { store, estudiantesData, historicoData } = await readBlobsState();
  const idx = estudiantesData.items.findIndex((e) => Number(e.id_estudiante) === idEstudiante);
  if (idx === -1) {
    throw crearErrorHttp('El estudiante no existe.', 404);
  }
  const est = estudiantesData.items[idx];
  const carreraObj = CARRERAS_INICIALES.find((c) => c.id_carrera === Number(est.id_carrera));

  estudiantesData.items.splice(idx, 1);
  await store.setJSON('estudiantes', estudiantesData);

  await appendBlobsHistorico(store, historicoData, {
    idEstudiante: null,
    cedula: est.cedula,
    nombre: est.nombre,
    carrera: carreraObj ? carreraObj.nombre_carrera : '',
    accion: 'ELIMINACION',
    realizadoPor,
    observacion: 'Registro eliminado por el profesor',
  });
}

export async function listHistorico({ buscar = '', accion = '', carrera = '', desde = '', hasta = '' }) {
  const ACCIONES_VALIDAS = ['REGISTRO', 'MODIFICACION', 'ELIMINACION', 'CONSULTA', 'IMPRESION'];

  if (usaPostgres()) {
    await ensurePgSchema();
    const db = getPool();

    const condiciones = [];
    const params = [];

    if (buscar !== '') {
      params.push(`%${buscar}%`);
      const idx = params.length;
      condiciones.push(`(cedula ILIKE $${idx} OR nombre ILIKE $${idx})`);
    }
    if (accion !== '' && ACCIONES_VALIDAS.includes(accion)) {
      params.push(accion);
      condiciones.push(`accion = $${params.length}`);
    }
    if (carrera !== '') {
      params.push(carrera);
      condiciones.push(`carrera = $${params.length}`);
    }
    if (desde !== '') {
      params.push(desde);
      condiciones.push(`(fecha_hora AT TIME ZONE 'America/Caracas')::date >= $${params.length}::date`);
    }
    if (hasta !== '') {
      params.push(hasta);
      condiciones.push(`(fecha_hora AT TIME ZONE 'America/Caracas')::date <= $${params.length}::date`);
    }

    let sql = `
      SELECT id_historico, cedula, nombre, carrera, accion, realizado_por, observacion, fecha_hora
      FROM historico
    `;
    if (condiciones.length > 0) {
      sql += ' WHERE ' + condiciones.join(' AND ');
    }
    sql += ' ORDER BY fecha_hora DESC, id_historico DESC LIMIT 300';

    const [regRes, carrerasRes] = await Promise.all([
      db.query(sql, params),
      db.query('SELECT nombre_carrera FROM carreras ORDER BY id_carrera ASC'),
    ]);

    return {
      registros: regRes.rows,
      carreras: carrerasRes.rows,
    };
  }

  const { historicoData } = await readBlobsState();
  const buscarLower = buscar.toLowerCase();

  const registros = historicoData.items
    .filter((reg) => {
      if (buscarLower !== '') {
        const match =
          reg.cedula.toLowerCase().includes(buscarLower) ||
          reg.nombre.toLowerCase().includes(buscarLower);
        if (!match) return false;
      }
      if (accion !== '' && ACCIONES_VALIDAS.includes(accion) && reg.accion !== accion) {
        return false;
      }
      if (carrera !== '' && reg.carrera !== carrera) {
        return false;
      }
      if (desde !== '' || hasta !== '') {
        const fechaCaracas = new Date(reg.fecha_hora).toLocaleDateString('en-CA', {
          timeZone: 'America/Caracas',
        });
        if (desde !== '' && fechaCaracas < desde) return false;
        if (hasta !== '' && fechaCaracas > hasta) return false;
      }
      return true;
    })
    .slice(0, 300);

  return {
    registros,
    carreras: CARRERAS_INICIALES.map((c) => ({ nombre_carrera: c.nombre_carrera })),
  };
}

export async function logImpresion({ tipo = 'listado', idEstudiante = 0, realizadoPor = 'profesor' }) {
  if (usaPostgres()) {
    await ensurePgSchema();
    const db = getPool();

    if (tipo === 'individual' && idEstudiante > 0) {
      const estRes = await db.query(
        `SELECT e.id_estudiante, e.cedula, e.nombre, c.nombre_carrera
         FROM estudiantes e
         INNER JOIN carreras c ON c.id_carrera = e.id_carrera
         WHERE e.id_estudiante = $1`,
        [idEstudiante]
      );
      if (estRes.rowCount > 0) {
        const est = estRes.rows[0];
        await db.query(
          `INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
           VALUES ($1, $2, $3, $4, 'IMPRESION', $5, 'Impresión de ficha individual del estudiante')`,
          [est.id_estudiante, est.cedula, est.nombre, est.nombre_carrera, realizadoPor]
        );
      }
      return;
    }

    await db.query(
      `INSERT INTO historico (id_estudiante, cedula, nombre, carrera, accion, realizado_por, observacion)
       VALUES ($1, 'REPORTE', 'Listado / Reporte Académico', 'Todas', 'IMPRESION', $2, $3)`,
      [
        null,
        realizadoPor,
        tipo === 'historico'
          ? 'Impresión del reporte histórico de movimientos'
          : 'Impresión del listado general de estudiantes',
      ]
    );
    return;
  }

  const { store, estudiantesData, historicoData } = await readBlobsState();

  if (tipo === 'individual' && idEstudiante > 0) {
    const est = estudiantesData.items.find((e) => Number(e.id_estudiante) === idEstudiante);
    if (est) {
      const carreraObj = CARRERAS_INICIALES.find((c) => c.id_carrera === Number(est.id_carrera));
      await appendBlobsHistorico(store, historicoData, {
        idEstudiante: est.id_estudiante,
        cedula: est.cedula,
        nombre: est.nombre,
        carrera: carreraObj ? carreraObj.nombre_carrera : '',
        accion: 'IMPRESION',
        realizadoPor,
        observacion: 'Impresión de ficha individual del estudiante',
      });
    }
    return;
  }

  await appendBlobsHistorico(store, historicoData, {
    idEstudiante: null,
    cedula: 'REPORTE',
    nombre: 'Listado / Reporte Académico',
    carrera: 'Todas',
    accion: 'IMPRESION',
    realizadoPor,
    observacion:
      tipo === 'historico'
        ? 'Impresión del reporte histórico de movimientos'
        : 'Impresión del listado general de estudiantes',
  });
}
