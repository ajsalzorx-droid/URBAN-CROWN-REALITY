import postgres from 'postgres';

// Every value in sql`... ${value}` is sent as a bound parameter, never joined into the
// query text. Do not use sql.unsafe() with anything that came from a request.
const globalForDb = globalThis as unknown as { sql?: postgres.Sql; sqlAddress?: string };

/** For ILIKE. "%" and "_" typed by a person are matched literally. */
export const like = (text: string) => `%${text.replace(/[\\%_]/g, '\\$&')}%`;

/** Options that a hosted address (Neon) needs. A local address gets none of them. */
export function connectionOptions(address: string, serverless = Boolean(process.env.VERCEL)) {
  const url = new URL(address);
  return {
    connect_timeout: 10,
    // "sslmode=require" alone would accept any certificate. The password must only go to the real server.
    ...(url.searchParams.has('sslmode') && url.searchParams.get('sslmode') !== 'disable' ? { ssl: 'verify-full' as const } : {}),
    // A pooler hands each query to any of its connections, so named statements may not be there.
    ...(url.hostname.includes('-pooler.') ? { prepare: false } : {}),
    // Vercel pauses idle servers, and a connection left open would be dead afterwards.
    ...(serverless ? { idle_timeout: 5 } : {}),
  };
}

export function db() {
  const address = process.env.DATABASE_URL;
  if (!address) throw new Error('DATABASE_URL is not set');
  // "npm run dev" reloads .env files while it runs: a changed address must not keep the old database.
  if (!globalForDb.sql || globalForDb.sqlAddress !== address) {
    globalForDb.sql?.end({ timeout: 5 }).catch(() => {});
    globalForDb.sql = postgres(address, { max: 10, ...connectionOptions(address) });
    globalForDb.sqlAddress = address;
  }
  return globalForDb.sql;
}

/** Finds property names that begin with the typed letters: "su" finds "Sunny shared room". "%" and "_" are plain text here. */
export const nameMatches = (column: postgres.PendingQuery<postgres.Row[]>, q: string) => db()`starts_with(lower(${column}), lower(${q}))`;
