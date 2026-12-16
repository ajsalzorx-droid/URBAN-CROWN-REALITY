import { db } from './db.ts';
import { hashPassword } from './password.ts';

/** The stored password hash, or undefined when this is not an admin. */
export async function adminHash(email: string) {
  const [row] = await db()<{ hash: string }[]>`SELECT password_hash AS hash FROM admins WHERE email = ${email.toLowerCase()}`;
  return row?.hash;
}

export async function anyAdmin() {
  const [{ found }] = await db()<{ found: boolean }[]>`SELECT EXISTS (SELECT 1 FROM admins) AS found`;
  return found;
}

/** Only the admin password login sets admin: true. A Google login never does, even with an admin's address.
    The table is read on every request, so a removed admin is out at once. When it cannot be read, nobody is an admin. */
export async function isAdminToken(token: { admin?: unknown; email?: unknown } | null | undefined) {
  if (token?.admin !== true || typeof token.email !== 'string' || !token.email) return false;
  try { return Boolean(await adminHash(token.email)); } catch (error) { console.error('Admin check failed', error); return false; }
}

/** Adds an admin or changes their password. */
export async function saveAdmin(email: string, password: string) {
  const address = email.trim().toLowerCase(), hash = await hashPassword(password);
  await db()`INSERT INTO admins (email, password_hash) VALUES (${address}, ${hash}) ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = now()`;
}
