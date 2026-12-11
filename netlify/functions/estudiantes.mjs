import { ensureSchema, getPool, registrarHistorico } from './_db.mjs';
import { json, requireProfesor } from './_auth.mjs';

export default async (req) => {
  const auth = requireProfesor(req);
  if (auth.errorResponse) return auth.errorResponse;
  const { profesor } = auth;

  try {
    await ensureSchema();
    const db = getPool();

    if (req.method === 'GET') {
      const url = new URL(req.url);
      const buscar = (url.searchParams.get('buscar') || '').trim();
      const idCarrera = Number(url.searchParams.get('carrera') || 0);
      const esConsulta = url.searchParams.get('consultar') === '1';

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
        await registrarHistorico({
          idEstudiante: null,
          cedula: buscar !== '' ? buscar : 'CONSULTA',
          nombre: `Consulta de estudiantes (${estudiantesRes.rows.length} resultado/s)`,
          carrera: carreraObj ? carreraObj.nombre_carrera : 'Todas',
          accion: 'CONSULTA',
          realizadoPor: profesor.usuario,
          observacion: `Criterio buscado: ${buscar !== '' ? buscar : 'Filtro por carrera'}`,
        });
      }

      return json({
        ok: true,
        estudiantes: estudiantesRes.rows,
        carreras: carrerasRes.rows,
        conteo: conteoRes.rows,
      });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const cedula = String(body.cedula || '').trim();
      const nombre = String(body.nombre || '').trim();
      const idCarrera = Number(body.id_carrera || 0);

      if (!cedula || !nombre || !Number.isInteger(idCarrera) || idCarrera <= 0) {
        return json({ ok: false, error: 'Complete Cédula, Nombre y Carrera.' }, 400);
      }

      const carreraRes = await db.query(
        'SELECT id_carrera, nombre_carrera FROM carreras WHERE id_carrera = $1',
        [idCarrera]
      );
      if (carreraRes.rowCount === 0) {
        return json({ ok: false, error: 'La carrera seleccionada no es válida.' }, 400);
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

        await registrarHistorico({
          idEstudiante: nuevoId,
          cedula,
          nombre,
          carrera: nombreCarrera,
          accion: 'REGISTRO',
          realizadoPor: profesor.usuario,
          observacion: 'Registro inicial del estudiante',
        });

        return json({ ok: true, id_estudiante: nuevoId }, 201);
      } catch (err) {
        if (err.code === '23505') {
          return json({ ok: false, error: `Ya existe un estudiante con la cédula ${cedula}.` }, 409);
        }
        throw err;
      }
    }

    if (req.method === 'PUT') {
      const body = await req.json().catch(() => ({}));
      const idEstudiante = Number(body.id_estudiante || 0);
      const cedula = String(body.cedula || '').trim();
      const nombre = String(body.nombre || '').trim();
      const idCarrera = Number(body.id_carrera || 0);
      const estado = String(body.estado || 'Activo');

      if (!idEstudiante || !cedula || !nombre || !idCarrera || !['Activo', 'Inactivo'].includes(estado)) {
        return json({ ok: false, error: 'Datos de actualización inválidos.' }, 400);
      }

      const carreraRes = await db.query(
        'SELECT nombre_carrera FROM carreras WHERE id_carrera = $1',
        [idCarrera]
      );
      if (carreraRes.rowCount === 0) {
        return json({ ok: false, error: 'Carrera inválida.' }, 400);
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
          return json({ ok: false, error: 'Estudiante no encontrado.' }, 404);
        }

        await registrarHistorico({
          idEstudiante,
          cedula,
          nombre,
          carrera: nombreCarrera,
          accion: 'MODIFICACION',
          realizadoPor: profesor.usuario,
          observacion: `Actualización de datos (Estado: ${estado})`,
        });

        return json({ ok: true });
      } catch (err) {
        if (err.code === '23505') {
          return json({ ok: false, error: `Ya existe otro estudiante con la cédula ${cedula}.` }, 409);
        }
        throw err;
      }
    }

    if (req.method === 'DELETE') {
      const body = await req.json().catch(() => ({}));
      const idEstudiante = Number(body.id_estudiante || 0);
      if (!idEstudiante) {
        return json({ ok: false, error: 'ID de estudiante inválido.' }, 400);
      }

      const estRes = await db.query(
        `SELECT e.id_estudiante, e.cedula, e.nombre, c.nombre_carrera
         FROM estudiantes e
         INNER JOIN carreras c ON c.id_carrera = e.id_carrera
         WHERE e.id_estudiante = $1`,
        [idEstudiante]
      );
      if (estRes.rowCount === 0) {
        return json({ ok: false, error: 'El estudiante no existe.' }, 404);
      }
      const est = estRes.rows[0];

      await db.query('DELETE FROM estudiantes WHERE id_estudiante = $1', [idEstudiante]);

      await registrarHistorico({
        idEstudiante: null,
        cedula: est.cedula,
        nombre: est.nombre,
        carrera: est.nombre_carrera,
        accion: 'ELIMINACION',
        realizadoPor: profesor.usuario,
        observacion: 'Registro eliminado por el profesor',
      });

      return json({ ok: true });
    }

    return json({ ok: false, error: 'Método no permitido' }, 405);
  } catch (err) {
    return json({ ok: false, error: err.message || 'Error interno del servidor' }, 500);
  }
};
