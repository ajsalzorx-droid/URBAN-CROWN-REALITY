import { db } from './db.ts';

/** Remembers a customer at each Google login. */
export async function saveUser(email: string, name: string) {
  await db()`INSERT INTO users (email, name) VALUES (${email.toLowerCase()}, ${name})
    ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name, last_login_at = now()`;
}
