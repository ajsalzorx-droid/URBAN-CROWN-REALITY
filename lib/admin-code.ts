import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { countUse, undoUse } from './admin-limits.ts';
import { db } from './db.ts';

// The second step of the admin login: a 6-digit code sent by email after the password was right.
const VALID = 10 * 60 * 1000, MAX_TRIES = 5, MAX_CODES = 5;
const limitKey = (email: string) => `code:${email}`;

/** The emailed code is asked for unless ADMIN_2FA is exactly "off", so a typing mistake never removes it. */
export const codeRequired = () => process.env.ADMIN_2FA?.trim().toLowerCase() !== 'off';

/** Only this is stored. It needs the server's secret, so a copy of the database does not reveal a code. */
function hash(email: string, code: string) {
  if (!process.env.NEXTAUTH_SECRET) throw new Error('NEXTAUTH_SECRET is not set');
  return createHmac('sha256', process.env.NEXTAUTH_SECRET).update(`admin-code:${email}:${code}`).digest('hex');
}

/** Makes a new code for an admin whose password was right. The code before it stops working. */
export async function issueCode(email: string, now = Date.now()) {
  // Limits the emails and also the guesses: at most 5 codes with 5 tries each per 15 minutes.
  if (await countUse(limitKey(email), now) > MAX_CODES) throw new Error('TooManyCodes');
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  await db()`INSERT INTO admin_login_codes (email, code_hash, expires_at) VALUES (${email}, ${hash(email, code)}, ${new Date(now + VALID)})
    ON CONFLICT (email) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at, tries = 0`;
  return code;
}

/** Takes back a code that could not be emailed. */
export async function cancelCode(email: string) {
  await db()`DELETE FROM admin_login_codes WHERE email = ${email}`;
  await undoUse(limitKey(email));
}

/** Returns when the code is right, and then it cannot be used again. Otherwise throws the reason. */
export async function checkCode(email: string, input: string, now = Date.now()) {
  // The try is counted before comparing, so parallel guesses cannot slip past.
  const [entry] = await db()<{ stored: string }[]>`UPDATE admin_login_codes SET tries = tries + 1
    WHERE email = ${email} AND expires_at > ${new Date(now)} AND tries < ${MAX_TRIES} RETURNING code_hash AS stored`;
  if (!entry) throw new Error('CodeExpired');
  const typed = input.replace(/\s/g, '');
  if (!/^\d{6}$/.test(typed) || !timingSafeEqual(Buffer.from(hash(email, typed)), Buffer.from(entry.stored))) throw new Error('CodeWrong');
  // Of two requests with the same right code, only the one that deletes it gets in.
  const used = await db()`DELETE FROM admin_login_codes WHERE email = ${email} AND code_hash = ${entry.stored}`;
  if (!used.count) throw new Error('CodeExpired');
}
