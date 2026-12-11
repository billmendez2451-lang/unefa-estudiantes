import { ensureSchema, getPool, registrarHistorico } from './_db.mjs';
import { json, requireProfesor } from './_auth.mjs';

export default async (req) => {
  const auth = requireProfesor(req);
  if (auth.errorResponse) return auth.errorResponse;
  const { profesor } = auth;

  if (req.method !== 'POST') {
    return json({ ok: false, error: 'Método no permitido' }, 405);
  }

  try {
    await ensureSchema();
    const db = getPool();
    const body = await req.json().catch(() => ({}));
    const tipo = String(body.tipo || 'listado');
    const idEstudiante = Number(body.id_estudiante || 0);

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
        await registrarHistorico({
          idEstudiante: est.id_estudiante,
          cedula: est.cedula,
          nombre: est.nombre,
          carrera: est.nombre_carrera,
          accion: 'IMPRESION',
          realizadoPor: profesor.usuario,
          observacion: 'Impresión de ficha individual del estudiante',
        });
      }
    } else {
      await registrarHistorico({
        idEstudiante: null,
        cedula: 'REPORTE',
        nombre: 'Listado / Reporte Académico',
        carrera: 'Todas',
        accion: 'IMPRESION',
        realizadoPor: profesor.usuario,
        observacion:
          tipo === 'historico'
            ? 'Impresión del reporte histórico de movimientos'
            : 'Impresión del listado general de estudiantes',
      });
    }

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: err.message || 'Error al registrar impresión' }, 500);
  }
};
