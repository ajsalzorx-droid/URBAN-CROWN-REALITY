import { db } from './db.ts';

const WINDOW = 15 * 60 * 1000;

/** Counts one more use and returns the total in the current 15 minutes. One statement, so parallel requests are all counted. */
export async function countUse(key: string, now: number) {
  const at = new Date(now), next = new Date(now + WINDOW);
  const [{ count }] = await db()<{ count: number }[]>`
    INSERT INTO admin_login_limits AS l (key, count, expires_at) VALUES (${key}, 1, ${next})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN l.expires_at <= ${at} THEN 1 ELSE LEAST(l.count, 1000000) + 1 END,
      expires_at = CASE WHEN l.expires_at <= ${at} THEN excluded.expires_at ELSE l.expires_at END
    RETURNING count`;
  return count;
}
export const clearUses = (key: string) => db()`DELETE FROM admin_login_limits WHERE key = ${key}`;
export const undoUse = (key: string) => db()`UPDATE admin_login_limits SET count = count - 1 WHERE key = ${key} AND count > 0`;
