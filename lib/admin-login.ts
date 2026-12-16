import { clearUses, countUse } from './admin-limits.ts';
import { isAdminEmail } from './admins.ts';
import { checkPassword } from './password.ts';

const MAX_ATTEMPTS = 5; // per 15 minutes

export const adminLoginReady = () => Boolean(process.env.ADMIN_EMAILS?.trim() && process.env.ADMIN_PASSWORD_HASH?.trim());

/** The admin's email when the details are right, otherwise null. Throws when there were too many wrong tries. */
export async function checkAdminLogin(email: unknown, password: unknown, now = Date.now()) {
  if (!adminLoginReady() || typeof email !== 'string' || typeof password !== 'string' || !password || password.length > 200) return null;
  const address = email.trim().toLowerCase(), known = isAdminEmail(address), key = known ? `password:${address}` : 'password'; // unknown addresses share one entry, so the table cannot grow
  // Counted before the slow check, so parallel guesses cannot slip past.
  if (await countUse(key, now) > MAX_ATTEMPTS) throw new Error('TooManyAttempts');
  // Always do the slow check, so the response time does not reveal which addresses are admins.
  const correct = await checkPassword(password, process.env.ADMIN_PASSWORD_HASH!);
  if (!known || !correct) return null;
  await clearUses(key);
  return address;
}
