// Registers the admin: takes ADMIN_EMAIL and ADMIN_PASSWORD from .env and saves them in the database.
// The password is hashed first; the database never sees the password itself.
//   node c.js        the local Docker database
//   node c.js live   the database in .env (DATABASE_URL), e.g. Neon
// Run it again after changing the password in .env.
import { existsSync } from 'node:fs';

if (existsSync('.env')) process.loadEnvFile('.env');
const { ADMIN_EMAIL: email = '', ADMIN_PASSWORD: password = '', POSTGRES_PASSWORD, DB_PORT } = process.env;
const stop = text => { console.error(text); process.exit(1); };
if (!/^[^\s@]+@[^\s@]+$/.test(email.trim())) stop('Put a valid ADMIN_EMAIL in .env.');
if (password.length < 5 || password.length > 200) stop('Put an ADMIN_PASSWORD of 5 to 200 characters in .env.');

if (process.argv[2] !== 'live') process.env.DATABASE_URL = `postgres://roomly:${POSTGRES_PASSWORD}@localhost:${DB_PORT || 5436}/roomly`;
if (!process.env.DATABASE_URL) stop('DATABASE_URL is not set in .env.');
const { db } = await import('./lib/db.ts');
const { saveAdmin } = await import('./lib/admins.ts');
try {
  await saveAdmin(email, password);
  console.log(`Admin ${email.trim().toLowerCase()} is registered in the database on ${new URL(process.env.DATABASE_URL).hostname}.`);
} catch (error) {
  console.error(error.code === '42P01' ? 'The admins table does not exist yet. Run "npm run db:migrate" first.' : `Not saved: ${error.message}`);
  process.exitCode = 1;
} finally { await db().end(); }
