import { ensureSchema, getPool, verifyPassword } from './_db.mjs';
import { createSessionCookie, json } from './_auth.mjs';

export default async (req) => {
  if (req.method !== 'POST') {
    return json({ ok: false, error: 'Método no permitido' }, 405);
  }

  try {
    await ensureSchema();
    const body = await req.json().catch(() => ({}));
    const usuario = String(body.usuario || '').trim();
    const contrasena = String(body.contrasena || '');

    if (!usuario || !contrasena) {
      return json({ ok: false, error: 'Debe ingresar su nombre de usuario y contraseña.' }, 400);
    }

    const db = getPool();
    const res = await db.query(
      'SELECT id_profesor, usuario, contrasena, nombre_completo FROM profesores WHERE usuario = $1 LIMIT 1',
      [usuario]
    );
    const profesor = res.rows[0];

    if (!profesor || !verifyPassword(contrasena, profesor.contrasena)) {
      return json(
        { ok: false, error: 'Usuario o contraseña incorrectos. Acceso restringido a profesores.' },
        401
      );
    }

    return json(
      {
        ok: true,
        profesor: {
          id: profesor.id_profesor,
          usuario: profesor.usuario,
          nombre: profesor.nombre_completo,
        },
      },
      200,
      { 'Set-Cookie': createSessionCookie(profesor, req) }
    );
  } catch (err) {
    return json({ ok: false, error: err.message || 'Error al iniciar sesión' }, 500);
  }
};
