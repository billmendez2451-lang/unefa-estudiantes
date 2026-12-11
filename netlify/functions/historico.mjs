import { listHistorico } from './_db.mjs';
import { json, requireProfesor } from './_auth.mjs';

export default async (req) => {
  const auth = requireProfesor(req);
  if (auth.errorResponse) return auth.errorResponse;

  if (req.method !== 'GET') {
    return json({ ok: false, error: 'Método no permitido' }, 405);
  }

  try {
    const url = new URL(req.url);
    const data = await listHistorico({
      buscar: (url.searchParams.get('buscar') || '').trim(),
      accion: (url.searchParams.get('accion') || '').trim(),
      carrera: (url.searchParams.get('carrera') || '').trim(),
      desde: (url.searchParams.get('desde') || '').trim(),
      hasta: (url.searchParams.get('hasta') || '').trim(),
    });

    return json({ ok: true, ...data });
  } catch (err) {
    return json({ ok: false, error: err.message || 'Error al consultar histórico' }, err.status || 500);
  }
};
