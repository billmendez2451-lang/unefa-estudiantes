import { logImpresion } from './_db.mjs';
import { json, requireProfesor } from './_auth.mjs';

export default async (req) => {
  const auth = requireProfesor(req);
  if (auth.errorResponse) return auth.errorResponse;
  const { profesor } = auth;

  if (req.method !== 'POST') {
    return json({ ok: false, error: 'Método no permitido' }, 405);
  }

  try {
    const body = await req.json().catch(() => ({}));
    const tipo = String(body.tipo || 'listado');
    const idEstudiante = Number(body.id_estudiante || 0);

    await logImpresion({
      tipo,
      idEstudiante,
      realizadoPor: profesor.usuario,
    });

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: err.message || 'Error al registrar impresión' }, err.status || 500);
  }
};
