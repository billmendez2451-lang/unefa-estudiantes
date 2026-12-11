import { clearSessionCookie, json } from './_auth.mjs';

export default async (req) => {
  return json(
    { ok: true },
    200,
    { 'Set-Cookie': clearSessionCookie(req) }
  );
};
