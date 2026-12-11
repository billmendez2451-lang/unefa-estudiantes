import {
  createEstudiante,
  deleteEstudiante,
  listEstudiantes,
  updateEstudiante,
} from './_db.mjs';
import { json, requireProfesor } from './_auth.mjs';

export default async (req) => {
  const auth = requireProfesor(req);
  if (auth.errorResponse) return auth.errorResponse;
  const { profesor } = auth;

  try {
    if (req.method === 'GET') {
      const url = new URL(req.url);
      const buscar = (url.searchParams.get('buscar') || '').trim();
      const idCarrera = Number(url.searchParams.get('carrera') || 0);
      const esConsulta = url.searchParams.get('consultar') === '1';

      const data = await listEstudiantes({
        buscar,
        idCarrera,
        esConsulta,
        realizadoPor: profesor.usuario,
      });

      return json({ ok: true, ...data });
    }

    if (req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const cedula = String(body.cedula || '').trim();
      const nombre = String(body.nombre || '').trim();
      const idCarrera = Number(body.id_carrera || 0);

      if (!cedula || !nombre || !Number.isInteger(idCarrera) || idCarrera <= 0) {
        return json({ ok: false, error: 'Complete Cédula, Nombre y Carrera.' }, 400);
      }

      const nuevoId = await createEstudiante({
        cedula,
        nombre,
        idCarrera,
        realizadoPor: profesor.usuario,
      });

      return json({ ok: true, id_estudiante: nuevoId }, 201);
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

      await updateEstudiante({
        idEstudiante,
        cedula,
        nombre,
        idCarrera,
        estado,
        realizadoPor: profesor.usuario,
      });

      return json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const body = await req.json().catch(() => ({}));
      const idEstudiante = Number(body.id_estudiante || 0);
      if (!idEstudiante) {
        return json({ ok: false, error: 'ID de estudiante inválido.' }, 400);
      }

      await deleteEstudiante({
        idEstudiante,
        realizadoPor: profesor.usuario,
      });

      return json({ ok: true });
    }

    return json({ ok: false, error: 'Método no permitido' }, 405);
  } catch (err) {
    return json({ ok: false, error: err.message || 'Error interno del servidor' }, err.status || 500);
  }
};
