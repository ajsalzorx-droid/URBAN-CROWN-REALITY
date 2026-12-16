import { clearUses, countUse } from './admin-limits.ts';
import { adminHash } from './admins.ts';
import { checkPassword } from './password.ts';

const MAX_ATTEMPTS = 5; // per 15 minutes
const NOBODY = `${'0'.repeat(32)}:${'0'.repeat(64)}`; // a hash that no password has

/** The admin's email when the details are right, otherwise null. Throws when there were too many wrong tries. */
export async function checkAdminLogin(email: unknown, password: unknown, now = Date.now()) {
  if (typeof email !== 'string' || typeof password !== 'string' || !email || email.length > 254 || email.includes('\0') || !password || password.length > 200) return null;
  const address = email.trim().toLowerCase(), hash = await adminHash(address), key = hash ? `password:${address}` : 'password'; // unknown addresses share one entry, so the table cannot grow
  // Counted before the slow check, so parallel guesses cannot slip past.
  if (await countUse(key, now) > MAX_ATTEMPTS) throw new Error('TooManyAttempts');
  // Always do the slow check, so the response time does not reveal which addresses are admins.
  const correct = await checkPassword(password, hash ?? NOBODY);
  if (!hash || !correct) return null;
  await clearUses(key);
  return address;
}
