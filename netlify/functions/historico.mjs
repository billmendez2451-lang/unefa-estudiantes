import { ensureSchema, getPool } from './_db.mjs';
import { json, requireProfesor } from './_auth.mjs';

const ACCIONES_VALIDAS = ['REGISTRO', 'MODIFICACION', 'ELIMINACION', 'CONSULTA', 'IMPRESION'];

export default async (req) => {
  const auth = requireProfesor(req);
  if (auth.errorResponse) return auth.errorResponse;

  if (req.method !== 'GET') {
    return json({ ok: false, error: 'Método no permitido' }, 405);
  }

  try {
    await ensureSchema();
    const db = getPool();

    const url = new URL(req.url);
    const buscar = (url.searchParams.get('buscar') || '').trim();
    const accion = (url.searchParams.get('accion') || '').trim();
    const carrera = (url.searchParams.get('carrera') || '').trim();
    const desde = (url.searchParams.get('desde') || '').trim();
    const hasta = (url.searchParams.get('hasta') || '').trim();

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

    return json({
      ok: true,
      registros: regRes.rows,
      carreras: carrerasRes.rows,
    });
  } catch (err) {
    return json({ ok: false, error: err.message || 'Error al consultar histórico' }, 500);
  }
};
