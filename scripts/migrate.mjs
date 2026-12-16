// npm run db:migrate          applies the new files in prisma/migrations to DATABASE_URL (Prisma Migrate). Never deletes data by itself.
// npm run db:new -- <name>    after editing prisma/schema.prisma: writes the next migration and applies it to the local Docker database.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import postgres from 'postgres';

const [command, name] = process.argv.slice(2);
if (command === 'new') {
  if (!/^[a-z0-9_]+$/.test(name ?? '')) throw new Error('Give the change a short name, e.g. npm run db:new -- add_floor_number');
  // Always the local database: "migrate dev" can offer to empty the database, which must never happen to the live one.
  process.env.DATABASE_URL = `postgres://roomly:${process.env.POSTGRES_PASSWORD}@localhost:${process.env.DB_PORT || 5436}/roomly`;
  process.env.DATABASE_URL_UNPOOLED = '';
}
const { url } = (await import('../prisma.config.ts')).default.datasource;
if (!url) throw new Error('DATABASE_URL is not set');

const cli = createRequire(import.meta.url).resolve('prisma/build/index.js');
function prisma(...args) {
  const { status, error } = spawnSync(process.execPath, [cli, ...args], { stdio: 'inherit', env: { CHECKPOINT_DISABLE: '1', PRISMA_HIDE_UPDATE_MESSAGE: '1', ...process.env } });
  if (error) throw error;
  if (status) process.exit(status);
}

/** Before Prisma, applied files were listed in a "migrations" table. Tell Prisma about them, so they do not run twice. */
async function adoptOldDatabase() {
  const address = url.replace('&sslaccept=strict', ''); // a Prisma setting; here it is "verify-full"
  const sql = postgres(address, { max: 1, connect_timeout: 10, onnotice: () => {}, ...(address === url ? {} : { ssl: 'verify-full' }) });
  const listed = async table => ((await sql`SELECT to_regclass(${`public.${table}`}) AS found`)[0].found ? sql.unsafe(`SELECT * FROM ${table}`) : []);
  try {
    const old = await listed('migrations'), known = new Set((await listed('_prisma_migrations')).filter(m => m.finished_at).map(m => m.migration_name));
    return old.map(m => m.name.replace(/\.sql$/, '')).filter(m => !known.has(m)).sort();
  } finally {
    await sql.end();
  }
}

for (const done of await adoptOldDatabase()) prisma('migrate', 'resolve', '--applied', done);
if (command === 'new') prisma('migrate', 'dev', '--name', name);
else prisma('migrate', 'deploy');
