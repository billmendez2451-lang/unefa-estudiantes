import { getAuthenticatedProfesor, json } from './_auth.mjs';

export default async (req) => {
  const profesor = getAuthenticatedProfesor(req);
  if (!profesor) {
    return json({ ok: false, authenticated: false }, 401);
  }
  return json({
    ok: true,
    authenticated: true,
    profesor: {
      id: profesor.id,
      usuario: profesor.usuario,
      nombre: profesor.nombre,
    },
  });
};
