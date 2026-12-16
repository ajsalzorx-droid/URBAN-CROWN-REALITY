import { db } from './db.ts';

export const SESSION_SECONDS = 8 * 60 * 60;
export const SECURE_COOKIES = process.env.NEXTAUTH_URL?.startsWith('https://') ?? Boolean(process.env.VERCEL); // the same rule as next-auth
export const ADMIN_COOKIE = `${SECURE_COOKIES ? '__Secure-' : ''}roomly-admin.session-token`;
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Stores a login and returns its id, which goes into the signed and encrypted cookie. */
export async function startSession(email: string, admin: boolean) {
  await db()`DELETE FROM login_sessions WHERE expires_at <= now()`; // nobody logs those out, so clean up here
  const [{ id }] = await db()<{ id: string }[]>`INSERT INTO login_sessions (email, admin, expires_at)
    VALUES (${email.toLowerCase()}, ${admin}, now() + ${SESSION_SECONDS} * interval '1 second') RETURNING id`;
  return id;
}

/** True while the login behind this cookie is open. When the database cannot be read, nobody counts as logged in. */
export async function sessionOpen(token: { sid?: unknown; email?: unknown; admin?: unknown } | null | undefined) {
  if (typeof token?.sid !== 'string' || !uuid.test(token.sid) || typeof token.email !== 'string') return false;
  try {
    const rows = await db()`SELECT 1 FROM login_sessions WHERE id = ${token.sid} AND email = ${token.email.toLowerCase()}
      AND admin = ${token.admin === true} AND expires_at > now()`;
    return rows.length > 0;
  } catch (error) { console.error('Session check failed', error); return false; }
}

export async function endSession(id: unknown) {
  if (typeof id === 'string' && uuid.test(id)) await db()`DELETE FROM login_sessions WHERE id = ${id}`;
}
