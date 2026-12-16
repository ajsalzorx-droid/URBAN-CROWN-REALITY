import { defineConfig } from 'prisma/config';

// Prisma is used for database migrations only; the app itself talks to PostgreSQL through lib/db.ts.
// Migrations need a direct connection. Neon's pooled address is the direct one with "-pooler" added.
const address = (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL || '').replace('-pooler.', '.');
// On an encrypted connection, also check the server's certificate: Prisma does not by default.
const url = /[?&]sslmode=(?!disable)/.test(address) && !address.includes('sslaccept=') ? `${address}&sslaccept=strict` : address;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url },
});
