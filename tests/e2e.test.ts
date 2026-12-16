// Runs against the throwaway stack in compose.test.yaml. Start it with: npm run test:e2e
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { encode } from 'next-auth/jwt';
import postgres from 'postgres';
import sharp from 'sharp';

const BASE = 'http://localhost:3041';
const DATABASE = 'postgres://roomly:test@localhost:5437/roomly';
process.env.DATABASE_URL = DATABASE;
const { adminListings, searchListings } = await import('../lib/listings.ts');
const { cancelCode, checkCode, issueCode } = await import('../lib/admin-code.ts');
const { checkAdminLogin } = await import('../lib/admin-login.ts');
const { adminHash, isAdminToken, saveAdmin } = await import('../lib/admins.ts');
const { adminEnquiries } = await import('../lib/enquiries.ts');
const { db } = await import('../lib/db.ts');
const { startSession } = await import('../lib/sessions.ts');
const { saveUser } = await import('../lib/users.ts');
const { emptySearch } = await import('../lib/search.ts');

const secret = process.env.NEXTAUTH_SECRET = 'test-secret-for-automated-tests-only';
/** A logged-in person: the cookie and, unless sid is given, its row in login_sessions. */
async function cookie(email: string, { admin = email === 'admin@example.test', sid, ...options }: { admin?: boolean; sid?: string; secret?: string; maxAge?: number } = {}) {
  const id = sid ?? await startSession(email, admin);
  return `${admin ? 'roomly-admin' : 'next-auth'}.session-token=${await encode({ token: { email, name: 'Test', admin, sid: id }, secret, maxAge: 600, ...options })}`;
}
const get = (path: string, headers: Record<string, string> = {}) => fetch(BASE + path, { headers, redirect: 'manual' });

let sql: postgres.Sql, actions: Map<string, string>, admin: string;
async function callAction(name: string, args: unknown[], headers: Record<string, string> = {}) {
  const res = await fetch(`${BASE}/`, { method: 'POST', body: JSON.stringify(args), redirect: 'manual',
    headers: { 'Next-Action': actions.get(name)!, 'Content-Type': 'text/plain;charset=UTF-8', Accept: 'text/x-component', ...headers } });
  return { status: res.status, body: await res.text() };
}
const upload = (body: BodyInit | Uint8Array, headers: Record<string, string>, name = 'x.png') => {
  const form = new FormData();
  form.append('image', new Blob([body as BlobPart]), name);
  return fetch(`${BASE}/api/admin/images`, { method: 'POST', body: form, headers });
};

const seedAdmins = async () => { for (const name of ['admin', 'locked', 'codes', 'nomail']) await saveAdmin(`${name}@example.test`, 'test-admin-password'); };

before(async () => {
  for (let i = 0; ; i++) {
    try { if ((await get('/')).ok) break; } catch { /* still starting */ }
    if (i > 60) throw new Error('The test stack did not start');
    await new Promise(r => setTimeout(r, 1000));
  }
  sql = postgres(DATABASE);
  await sql`DELETE FROM enquiries`; // left over from an earlier run
  await sql`DELETE FROM admin_login_limits`; await sql`DELETE FROM admin_login_codes`;
  await seedAdmins();
  admin = await cookie('admin@example.test');
  const manifest = JSON.parse(execFileSync('docker', ['compose', '-f', 'compose.test.yaml', 'exec', '-T', 'web', 'cat', '.next/server/server-reference-manifest.json'], { encoding: 'utf8', maxBuffer: 1e8 }));
  actions = new Map(Object.entries<{ exportedName: string }>(manifest.node).map(([id, a]) => [a.exportedName, id]));
});
after(async () => { await sql?.end(); await db().end(); });

describe('A01/A07 access control', () => {
  const pages = ['/admin', '/admin/listings'];
  test('no login: redirected to the login page', async () => {
    for (const p of pages) { const r = await get(p); assert.equal(r.status, 303); assert.equal(r.headers.get('location'), `${BASE}/admin/login`); }
  });
  test('valid admin token: allowed', async () => { for (const p of pages) assert.equal((await get(p, { cookie: admin })).status, 200); });
  test('non-admin, forged and expired tokens are refused', async () => {
    for (const c of [await cookie('someone@example.test', { admin: true }), await cookie('admin@example.test', { secret: 'wrong' }), await cookie('admin@example.test', { maxAge: -3600 }), 'roomly-admin.session-token=junk'])
      assert.equal((await get('/admin', { cookie: c })).status, 303);
  });
  test('admin server actions refuse callers without an admin login, from any URL', async () => {
    const [{ before }] = await sql`SELECT count(*)::int AS before FROM listings`;
    const [{ id }] = await sql`INSERT INTO enquiries (property_title, area, kind, name, email, message) VALUES ('t', 'Deira', 'enquiry', 'n', 'keep@example.com', 'm') RETURNING id`;
    for (const c of ['', await cookie('someone@example.test')]) {
      for (const [name, args] of [['removeListing', [1]], ['saveListing', [null, 'x']], ['updateListingStatus', [1, 'Booked']], ['removeEnquiry', [id]], ['updateEnquiryStatus', [id, 'Closed']]] as const)
        assert.doesNotMatch((await callAction(name, [...args], { cookie: c })).body, /"ok":true/, name);
    }
    const [{ now }] = await sql`SELECT count(*)::int AS now FROM listings`;
    assert.equal(now, before);
    assert.equal((await sql`SELECT status FROM listings WHERE id = 1`)[0].status, 'Available');
    assert.equal((await sql`DELETE FROM enquiries WHERE id = ${id} AND status = 'New'`).count, 1, 'still there and unchanged');
  });
  test('server actions refuse another site (CSRF)', async () => {
    const [{ id }] = await sql`INSERT INTO enquiries (property_title, area, kind, name, email, message) VALUES ('t', 'Deira', 'enquiry', 'n', 'csrf@example.com', 'm') RETURNING id`;
    const status = async () => (await sql`SELECT status FROM enquiries WHERE id = ${id}`)[0].status;
    await callAction('updateEnquiryStatus', [id, 'Closed'], { cookie: admin, origin: 'https://evil.example' });
    assert.equal(await status(), 'New');
    await callAction('updateEnquiryStatus', [id, 'Closed'], { cookie: admin, origin: BASE });
    assert.equal(await status(), 'Closed');
  });
  test('private files are not served', async () => {
    for (const p of ['/.env', '/.git/config', '/package.json', '/proxy.ts', '/prisma/schema.prisma', '/prisma/migrations/001_schema/migration.sql', '/..%2f.env']) assert.ok([400, 404].includes((await get(p)).status), p);
  });
});

describe('A02 security headers', () => {
  test('present on public and admin pages', async () => {
    for (const p of ['/', '/admin/login']) {
      const { headers } = await get(p);
      assert.match(headers.get('content-security-policy')!, /script-src 'self' 'nonce-[^']+' 'strict-dynamic';/);
      assert.match(headers.get('content-security-policy')!, /frame-ancestors 'none'/);
      assert.equal(headers.get('x-content-type-options'), 'nosniff');
      assert.equal(headers.get('x-frame-options'), 'DENY');
      assert.ok(headers.get('referrer-policy'));
    }
  });
});

describe('A05 SQL injection', () => {
  const attacks = ["' OR '1'='1", "'; DROP TABLE listings; --", "x' UNION SELECT name,email FROM enquiries --", '%', '_', '\\'];
  test('in the search query: matches nothing and changes nothing', async () => {
    for (const location of attacks) assert.equal((await searchListings({ ...emptySearch, location }, 0, 9)).total, 0, location);
    assert.equal((await searchListings(emptySearch, 0, 9)).total, 60);
  });
  test('through the URL and the server action', async () => {
    for (const a of attacks) assert.equal((await get(`/?location=${encodeURIComponent(a)}&type=${encodeURIComponent(a)}&budget=${encodeURIComponent(a)}`)).status, 200);
    const r = await callAction('findListings', [{ ...emptySearch, sort: 'id; DROP TABLE listings', location: attacks[1] }, 0, 9]);
    assert.match(r.body, /"total":0/);
    assert.equal((await sql`SELECT count(*)::int AS n FROM listings`)[0].n, 60);
  });
  test('stored as plain text in an enquiry', async () => {
    const r = await callAction('sendEnquiry', [{ listingId: 1, kind: 'viewing', name: attacks[1], email: 'sqli@example.com', phone: '', message: '<script>alert(1)</script>' }], { cookie: await cookie('sqli@example.com') });
    assert.match(r.body, /"ok":true/);
    const [row] = await sql`SELECT name, status, property_title FROM enquiries WHERE email = 'sqli@example.com'`;
    assert.deepEqual([row.name, row.status, row.property_title], [attacks[1], 'New', 'Bright bed space in Deira']);
    assert.ok(!(await (await get('/admin', { cookie: admin })).text()).includes('<script>alert(1)'));
  });
});

describe('search results', () => {
  const find = (over: object) => searchListings({ ...emptySearch, ...over }, 0, 100);
  test('filters', async () => {
    assert.ok((await find({ location: 'dEiRa' })).items.every(p => p.area === 'Deira'));
    assert.ok((await find({ category: 'Couple', budget: '2000' })).items.every(p => p.category === 'Couple' && p.price <= 2000));
    for (const key of ['metro', 'bills', 'ready', 'verified'] as const) { const { items } = await find({ quick: key }); assert.ok(items.length && items.every(p => p[key]), key); }
    assert.ok((await find({ quick: 'nodeposit' })).items.every(p => p.deposit === 0));
  });
  test('sorting, period conversion and paging', async () => {
    const prices = (await find({ sort: 'low' })).items.map(p => p.price);
    assert.deepEqual(prices, prices.toSorted((a, b) => a - b));
    const weekly = (await find({ period: 'Weekly' })).items;
    assert.ok(weekly.every(p => p.period === 'Weekly'));
    assert.equal(weekly.find(p => p.id === 2)!.price, Math.round(2690 * 12 / 52));
    const [a, b] = [await searchListings(emptySearch, 0, 9), await searchListings(emptySearch, 9, 9)];
    assert.deepEqual([...a.items, ...b.items].map(p => p.id), Array.from({ length: 18 }, (_, i) => i + 1));
  });
});

describe('enquiries', () => {
  const send = (over: object, c: string) => callAction('sendEnquiry', [{ listingId: 2, kind: 'enquiry', name: 'A', email: 'a@example.com', phone: '', message: 'Hi', ...over }], c ? { cookie: c } : {});
  test('only after login, and the account is stored even when another address is given for the reply', async () => {
    for (const c of ['', await cookie('asker@example.com', { secret: 'wrong' })]) assert.match((await send({ email: 'asker@example.com' }, c)).body, /Log in to send an enquiry/);
    const find = async () => (await sql`SELECT email, account_email FROM enquiries WHERE email IN ('asker@example.com', 'other@example.com')`).map(r => [r.email, r.account_email]);
    assert.deepEqual(await find(), []);
    assert.match((await send({ email: 'other@example.com', account_email: 'fake@example.com', accountEmail: 'fake@example.com' }, await cookie('Asker@example.com'))).body, /"ok":true/);
    assert.deepEqual(await find(), [['other@example.com', 'asker@example.com']]);
    assert.match((await send({ email: 'not-an-email' }, await cookie('asker@example.com'))).body, /Enter a valid email address/);
  });
  test('without a login the WhatsApp enquiry button leads to the login page, and back', async () => {
    const button = async (c: string) => (await (await get('/spaces/1-bright-bed-space-in-deira', c ? { cookie: c } : {})).text()).match(/<a [^>]*>WhatsApp enquiry<\/a>/)![0];
    assert.match(await button(''), /href="\/login\?next=%2Fspaces%2F1-bright-bed-space-in-deira"/);
    assert.match(await button(await cookie('asker@example.com')), /href="https:\/\/wa\.me\//);
    assert.match(await (await get('/login?next=%2Fspaces%2F1-bright-bed-space-in-deira')).text(), /Log in to send your enquiry/);
    assert.doesNotMatch(await (await get('/login?next=https://evil.example')).text(), /Log in to send your enquiry/);
  });
  test('a customer sees the status of their own enquiries, and of nobody else', async () => {
    const page = async (who: string) => (await (await get('/login', { cookie: await cookie(who) })).text()).replaceAll('<!-- -->', '');
    const c = await cookie('watcher@example.com');
    assert.match((await send({ email: 'stranger@example.com', name: 'Watcher' }, c)).body, /"ok":true/);
    assert.match(await page('watcher@example.com'), /class="my-status new">New</);
    await sql`UPDATE enquiries SET status = 'Viewing arranged' WHERE account_email = 'watcher@example.com'`;
    assert.match(await page('Watcher@example.com'), /class="my-status viewing-arranged">Viewing arranged</);
    // Giving someone's address for the reply does not put the enquiry in that person's account.
    assert.match(await page('stranger@example.com'), /You have not sent an enquiry yet/);
    assert.doesNotMatch(await (await get('/login')).text(), /Your enquiries/);
  });
  test('backend validation answers with a clear message', async () => {
    const c = await cookie('a@example.com');
    assert.match((await send({ phone: 'abc' }, c)).body, /Enter a valid phone number/);
    assert.match((await send({ listingId: 999999 }, c)).body, /no longer listed/);
  });
  test('sixth message in an hour from one account is refused, also in parallel', async () => {
    const c = await cookie('spam@example.com'), results = await Promise.all(Array.from({ length: 8 }, (_, i) => send({ email: `spam${i}@example.com` }, c)));
    assert.equal(results.filter(r => r.body.includes('"ok":true')).length, 5);
  });
  test('admin can change the status', async () => {
    const [{ id }] = await sql`SELECT id FROM enquiries LIMIT 1`;
    assert.match((await callAction('updateEnquiryStatus', [id, 'Closed'], { cookie: admin })).body, /"ok":true/);
    assert.equal((await sql`SELECT status FROM enquiries WHERE id = ${id}`)[0].status, 'Closed');
  });
  test('admin can cancel an enquiry and delete it', async () => {
    const [{ id }] = await sql`INSERT INTO enquiries (property_title, area, kind, name, email, message) VALUES ('t', 'Deira', 'enquiry', 'n', 'cancel@example.com', 'm') RETURNING id`;
    assert.match((await callAction('updateEnquiryStatus', [id, 'Cancelled'], { cookie: admin })).body, /"ok":true/);
    assert.equal((await sql`SELECT status FROM enquiries WHERE id = ${id}`)[0].status, 'Cancelled');
    for (const bad of ["' OR 1=1 --", null, { $gt: '' }]) assert.doesNotMatch((await callAction('removeEnquiry', [bad], { cookie: admin })).body, /"ok":true/);
    const count = async () => (await sql`SELECT count(*)::int AS n FROM enquiries`)[0].n, was = await count();
    assert.match((await callAction('removeEnquiry', [id], { cookie: admin })).body, /"ok":true/);
    assert.equal(await count(), was - 1);
    assert.match((await callAction('removeEnquiry', [id], { cookie: admin })).body, /no longer exists/);
  });
  test('admin can mark a property as booked, and visitors see it', async () => {
    const ready = async () => (await searchListings({ ...emptySearch, quick: 'ready' }, 0, 100)).items.some(p => p.id === 2);
    assert.equal(await ready(), true);
    assert.match((await callAction('updateListingStatus', [2, 'Booked'], { cookie: admin })).body, /"ok":true/);
    assert.equal(await ready(), false, 'a booked space is not ready to move into');
    assert.match(await (await get('/spaces')).text(), /card-badge taken">BOOKED/);
    for (const bad of ['Hacked', '', null]) assert.doesNotMatch((await callAction('updateListingStatus', [2, bad], { cookie: admin })).body, /"ok":true/);
    assert.match((await callAction('updateListingStatus', [2, 'Available'], { cookie: admin })).body, /"ok":true/);
    assert.equal(await ready(), true);
  });
});

describe('image upload (multer + Cloudinary)', () => {
  const picture = () => sharp({ create: { width: 2400, height: 1200, channels: 3, background: '#3a7' } }).withExif({ IFD0: { Copyright: 'SECRET-EXIF' } }).jpeg().toBuffer();
  test('needs an admin login', async () => assert.equal((await upload(await picture(), {})).status, 401));
  test('blocks uploads started by another site', async () => assert.equal((await upload(await picture(), { cookie: admin, 'sec-fetch-site': 'cross-site' })).status, 403));
  test('stores a resized WebP without metadata', async () => {
    const r = await upload(await picture(), { cookie: admin }, '../../evil.php');
    assert.equal(r.status, 201);
    const { url } = await r.json();
    assert.match(url, /^http:\/\/localhost:3042\/demo\/image\/upload\/roomly\/listings\/[0-9a-f-]{36}\.webp$/);
    const stored = Buffer.from(await (await fetch(url)).arrayBuffer()), meta = await sharp(stored).metadata();
    assert.deepEqual([meta.format, meta.width, meta.exif], ['webp', 1600, undefined]);
  });
  test('the address is saved with the property, shown in a fitting size, and the photo is deleted with it', async () => {
    const { url } = await (await upload(await picture(), { cookie: admin })).json();
    const [{ id }] = await sql`INSERT INTO listings (title, area, type, category, price, period, description, image_url) VALUES ('Cloud photo home', 'JLT', 'Studio Apartment', 'Single', 1000, 'Monthly', 'x', ${url}) RETURNING id`;
    const page = await get(`/spaces/${id}-cloud-photo-home`), html = await page.text();
    assert.match(page.headers.get('content-security-policy')!, /img-src [^;]*http:\/\/localhost:3042[ ;]/);
    const small = url.replace('/upload/', '/upload/c_limit,w_1200,q_auto/');
    assert.ok(html.includes(small)); assert.equal((await fetch(small)).status, 200);
    assert.match((await callAction('removeListing', [id], { cookie: admin })).body, /"ok":true/);
    assert.equal((await fetch(url)).status, 404);
  });
  test('a photo that was not saved can be deleted, one that a property uses cannot', async () => {
    const { url } = await (await upload(await picture(), { cookie: admin })).json();
    const discard = (address: string, headers: Record<string, string> = { cookie: admin }) => fetch(`${BASE}/api/admin/images?url=${encodeURIComponent(address)}`, { method: 'DELETE', headers }).then(r => r.status);
    assert.equal(await discard(url, {}), 401);
    assert.equal(await discard(url, { cookie: admin, 'sec-fetch-site': 'cross-site' }), 403);
    for (const bad of ['', 'https://example.com/a.webp', url.replace('roomly/listings', 'roomly')]) assert.equal(await discard(bad), 400, bad);
    const [{ id }] = await sql`INSERT INTO listings (title, area, type, category, price, period, description, image_url) VALUES ('Used photo', 'JLT', 'Studio Apartment', 'Single', 1000, 'Monthly', 'x', ${url}) RETURNING id`;
    assert.equal(await discard(url), 409); assert.equal((await fetch(url)).status, 200);
    await sql`DELETE FROM listings WHERE id = ${id}`;
    assert.equal(await discard(url), 204); assert.equal((await fetch(url)).status, 404);
  });
  test('refuses scripts, SVG and oversized files', async () => {
    assert.equal((await upload('<?php system("id"); ?>', { cookie: admin }, 'photo.jpg')).status, 415);
    assert.equal((await upload('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>', { cookie: admin }, 'photo.png')).status, 415);
    assert.equal((await upload(new Uint8Array(4 * 1024 * 1024 + 1), { cookie: admin })).status, 413);
  });
});

describe('admin pagination', () => {
  const listings = (over: object = {}) => adminListings({ q: '', area: 'all', page: 1, ...over });
  const enquiries = (over: object = {}) => adminEnquiries({ q: '', status: 'all', kind: 'all', page: 1, ...over });
  test('every property appears exactly once across the pages', async () => {
    const first = await listings(), ids: number[] = [];
    for (let page = 1; page <= first.pages; page++) ids.push(...(await listings({ page })).items.map(p => p.id));
    assert.deepEqual([first.items.length, first.pages, ids.length, new Set(ids).size], [10, 6, 60, 60]);
  });
  test('enquiries with the same time are not repeated or skipped', async () => {
    await sql`INSERT INTO enquiries (property_title, area, kind, name, email, message) SELECT 'Paging', 'JLT', 'viewing', 'P' || g, 'p@example.com', 'm' FROM generate_series(1, 25) g`;
    const ids: string[] = [];
    for (let page = 1; page <= 3; page++) ids.push(...(await enquiries({ q: 'Paging', page })).items.map(x => x.id));
    assert.deepEqual([ids.length, new Set(ids).size], [25, 25]);
  });
  test('search and filters apply before paging', async () => {
    const jlt = await listings({ area: 'JLT' });
    assert.ok(jlt.total > 0 && jlt.total < 60 && jlt.items.every(p => p.area === 'JLT'));
    assert.deepEqual((await listings({ q: '#60' })).items.map(p => p.id), [60]);
    assert.ok((await enquiries({ status: 'Closed' })).items.every(x => x.status === 'Closed'));
  });
  test('the enquiry search looks at the property name only', async () => {
    await sql`INSERT INTO enquiries (property_title, area, kind, name, email, phone, message) VALUES ('Walrus studio', 'Qarea', 'viewing', 'Qperson', 'qmail@example.com', '+971500009999', 'qmessage')`;
    for (const q of ['wa', 'WALRUS st']) assert.deepEqual((await enquiries({ q })).items.map(x => x.name), ['Qperson'], q);
    for (const q of ['Qperson', 'qmail', '9999', 'Qarea', 'qmessage', 'alrus', 'studio']) assert.equal((await enquiries({ q })).total, 0, q);
    await sql`DELETE FROM enquiries WHERE name = 'Qperson'`;
  });
  test('the pages are links, and an impossible page number opens the last page', async () => {
    const html = await (await get('/admin/listings?page=2', { cookie: admin })).text();
    assert.match(html, /href="\/admin\/listings\?page=3"/);
    assert.match((await (await get('/admin/listings?page=9999', { cookie: admin })).text()).replaceAll('<!-- -->', ''), /Page 6 of 6/);
  });
  test('CSV export contains every match, not one page', async () => {
    const r = await callAction('exportEnquiries', [{ q: 'Paging' }], { cookie: admin });
    assert.equal(r.body.match(/p@example\.com/g)?.length, 25);
  });
});

describe('database migrations', () => {
  const env = { ...process.env, DATABASE_URL: DATABASE, DATABASE_URL_UNPOOLED: '', CHECKPOINT_DISABLE: '1' };
  const run = (...args: string[]) => spawnSync(process.execPath, args, { env, encoding: 'utf8' });
  test('prisma/schema.prisma describes exactly the tables that the migrations make', () => {
    const { status, stdout, stderr } = run('node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-config-datasource', '--to-schema', 'prisma/schema.prisma', '--exit-code');
    assert.equal(status, 0, stdout + stderr);
  });
  test('a database from before Prisma is taken over without running old files again', async () => {
    const before = await sql`SELECT count(*)::int AS n FROM listings`;
    await sql`CREATE TABLE migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`;
    await sql`INSERT INTO migrations (name) SELECT migration_name || '.sql' FROM _prisma_migrations WHERE migration_name < '007'`;
    await sql`DROP TABLE _prisma_migrations, site_photos, admins, login_sessions, users`; // the old script never made the last four
    for (let i = 0; i < 2; i++) { const { status, stdout, stderr } = run('scripts/migrate.mjs'); assert.equal(status, 0, stdout + stderr); } // again: nothing to do
    await seedAdmins(); admin = await cookie('admin@example.test');
    assert.deepEqual(await sql`SELECT count(*)::int AS n FROM listings`, before);
    const [{ old, n }] = await sql`SELECT to_regclass('public.migrations') AS old, (SELECT count(*)::int FROM _prisma_migrations WHERE finished_at IS NOT NULL) AS n`;
    assert.equal(old, null); assert.equal(n, readdirSync('prisma/migrations').filter(f => /^\d/.test(f)).length);
  });
});

describe('admin search API, cache and change events', () => {
  type Answer = { table: { total: number; items: { id: number; title: string }[] }; stats: { total: number }; version: number };
  const api = async (query = '', name = 'listings'): Promise<Answer> => (await get(`/api/admin/table/${name}?${query}`, { cookie: admin })).json();

  test('only admins can search or listen', async () => {
    for (const c of ['', await cookie('someone@example.test')]) for (const p of ['/api/admin/table/listings', '/api/admin/table/enquiries', '/api/admin/events'])
      assert.equal((await get(p, { cookie: c })).status, 401, p);
    for (const name of ['nope', 'constructor', '__proto__']) assert.equal((await get(`/api/admin/table/${name}`, { cookie: admin })).status, 404, name);
    assert.match((await get('/api/admin/table/enquiries', { cookie: admin })).headers.get('cache-control')!, /no-store/);
  });
  test('searches and filters, and treats SQL as text', async () => {
    const jlt = await api('area=JLT&q=room');
    assert.deepEqual(jlt.table, JSON.parse(JSON.stringify(await adminListings({ q: 'room', area: 'JLT', page: 1 }))));
    assert.equal((await api(`q=${encodeURIComponent("' OR 1=1 --")}`)).table.total, 0);
  });
  test('finds names that begin with the typed letters', async () => {
    await sql`DELETE FROM listings WHERE title LIKE 'Zebra%' OR title = 'Quiet zebra-house'`;
    await sql`INSERT INTO listings (title, area, type, category, price, period, description) SELECT t, 'JLT', 'Studio Apartment', 'Single', 1000, 'Monthly', 'x' FROM unnest(ARRAY['Zebra garden room', 'Quiet zebra-house', 'Zebra 100% cosy']) AS t`;
    const names = async (q: string) => (await api(`q=${encodeURIComponent(q)}`)).table.items.map(x => x.title);
    assert.deepEqual((await names('ze')).sort(), ['Zebra 100% cosy', 'Zebra garden room']);
    for (const q of ['ZEBRA G', 'zebra gard']) assert.deepEqual(await names(q), ['Zebra garden room'], q);
    assert.deepEqual(await names('zebra 100%'), ['Zebra 100% cosy']);
    for (const q of ['ebra', 'garden', 'gar zeb', 'zebra-ho', 'ze%a', 'z_bra', '--', '%%']) assert.deepEqual(await names(q), [], q);
    await sql`DELETE FROM listings WHERE title LIKE 'Zebra%' OR title = 'Quiet zebra-house'`;
  });
  test('an answer is kept until the data changes, also for changes made directly in the database', async () => {
    const [p] = await sql`SELECT id, title FROM listings WHERE id = 60`, query = `q=%23${p.id}&area=all`;
    const title = async () => (await api(query)).table.items.find(x => x.id === p.id)?.title;
    assert.equal(await title(), p.title);
    const { version } = await api(query);
    // Without the trigger there is no event: the old answer proves that the cache is used.
    await sql.begin(async tx => { await tx`SET LOCAL session_replication_role = replica`; await tx`UPDATE listings SET title = 'Cache test' WHERE id = ${p.id}`; });
    assert.equal(await title(), p.title);
    await sql`UPDATE listings SET title = 'Cache test 2' WHERE id = ${p.id}`;
    assert.equal(await title(), 'Cache test 2');
    await sql`UPDATE listings SET title = ${p.title} WHERE id = ${p.id}`;
    assert.equal(await title(), p.title);
    assert.equal((await api(query)).version, version + 2);
  });
  test('an open page is told at once when the data changes, with numbers only', async () => {
    const stop = new AbortController();
    const res = await fetch(`${BASE}/api/admin/events`, { headers: { cookie: admin }, signal: AbortSignal.any([stop.signal, AbortSignal.timeout(10_000)]) });
    assert.match(res.headers.get('content-type')!, /event-stream/);
    const reader = res.body!.getReader(), decoder = new TextDecoder();
    let text = '';
    const until = async (ok: (live: { versions: Record<string, number>; newEnquiries: number }) => boolean) => {
      for (;;) {
        for (const line of text.split('\n\n').slice(0, -1)) if (line.startsWith('data: ')) { const live = JSON.parse(line.slice(6)); if (ok(live)) return live; }
        const { value, done } = await reader.read();
        assert.ok(!done, 'the stream ended'); text += decoder.decode(value, { stream: true });
      }
    };
    const first = await until(() => true);
    await new Promise(r => setTimeout(r, 500)); // the server starts listening to the database
    const began = Date.now();
    await sql`INSERT INTO enquiries (property_title, area, kind, name, email, message) VALUES ('t', 'Deira', 'enquiry', 'n', 'event@example.com', 'secret message')`;
    const next = await until(live => live.versions.enquiries > first.versions.enquiries);
    assert.ok(Date.now() - began < 2000);
    assert.equal(next.newEnquiries, first.newEnquiries + 1); assert.equal(next.versions.listings, first.versions.listings);
    assert.doesNotMatch(text, /event@example|secret/);
    stop.abort(); await reader.cancel().catch(() => {});
    await sql`DELETE FROM enquiries WHERE email = 'event@example.com'`;
  });
});

describe('OWASP attacks on the admin panel', () => {
  test('A01 CSV export of customer data is refused without an admin login', async () => {
    for (const c of ['', await cookie('someone@example.test')]) assert.doesNotMatch((await callAction('exportEnquiries', [{}], { cookie: c })).body, /p@example\.com|"ok":true/);
  });
  test('A01 middleware bypass headers (CVE-2025-29927) do not open the panel', async () => {
    for (const value of ['middleware', 'proxy', 'middleware:middleware:middleware:middleware:middleware', 'proxy:proxy:proxy:proxy:proxy', 'src/middleware'])
      assert.equal((await get('/admin', { 'x-middleware-subrequest': value })).status, 303, value);
  });
  test('A01 path tricks do not reach admin data', async () => {
    for (const p of ['//admin', '/%61dmin', '/ADMIN', '/admin/', '/admin/%2e/listings', '/admin;/listings', '/admin/login/../listings', '/admin?_rsc=1']) {
      const r = await get(p);
      assert.doesNotMatch(await r.text(), /p@example\.com|Enquiry inbox|All properties/, p);
    }
    assert.doesNotMatch(await (await get('/admin', { RSC: '1' })).text(), /p@example\.com/);
  });
  test('A01 mass assignment: a visitor cannot set status, id or property title', async () => {
    const id = crypto.randomUUID();
    await callAction('sendEnquiry', [{ listingId: 3, kind: 'enquiry', name: 'M', email: 'mass@example.com', phone: '', message: 'x', status: 'Closed', id, propertyTitle: 'HACKED', created_at: '2000-01-01' }], { cookie: await cookie('mass@example.com') });
    const [row] = await sql`SELECT id, status, property_title, created_at > now() - interval '1 minute' AS recent FROM enquiries WHERE email = 'mass@example.com'`;
    assert.ok(row.id !== id && row.status === 'New' && row.property_title !== 'HACKED' && row.recent);
  });
  test('A01 login does not redirect to another site', async () => {
    const start = await get('/api/auth/csrf'), { csrfToken } = await start.json();
    const jar = start.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    const r = await fetch(`${BASE}/api/auth/signin/google`, { method: 'POST', redirect: 'manual', headers: { cookie: jar, 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ csrfToken, callbackUrl: 'https://evil.example/steal', json: 'true' }) });
    assert.ok(!r.headers.getSetCookie().some(c => c.includes('callback-url') && c.includes('evil.example')));
  });
  test('A05 SQL injection through table search, filters and page number', async () => {
    const attacks = ["' OR '1'='1", "'; DROP TABLE enquiries; --", "' UNION SELECT NULL,version() --", "1) OR pg_sleep(5)--", '%', '\\'];
    for (const q of attacks) {
      assert.equal((await adminListings({ q, area: 'all', page: 1 })).total, 0, q);
      const began = Date.now(), a = encodeURIComponent(q);
      for (const path of ['/admin', '/admin/listings']) assert.equal((await get(`${path}?q=${a}&status=${a}&kind=${a}&area=${a}&page=${a}`, { cookie: admin })).status, 200, q);
      assert.ok(Date.now() - began < 4000, `${q} slowed the database`);
    }
    assert.ok((await sql`SELECT count(*)::int AS n FROM enquiries`)[0].n > 25);
  });
  test('A05 XSS through the table search is escaped', async () => {
    const attack = `"><script>alert('roomly-xss')</script>`;
    for (const path of ['/admin', '/admin/listings']) assert.ok(!(await (await get(`${path}?q=${encodeURIComponent(attack)}`, { cookie: admin })).text()).includes("<script>alert('roomly-xss')"), path);
  });
  test('A07 an unsigned "alg: none" token is refused', async () => {
    const part = (v: object) => Buffer.from(JSON.stringify(v)).toString('base64url');
    const token = `${part({ alg: 'none', typ: 'JWT' })}.${part({ email: 'admin@example.test', exp: 4102444800 })}.`;
    assert.equal((await get('/admin', { cookie: `roomly-admin.session-token=${token}` })).status, 303);
  });
  test('A07 login cookies are hidden from JavaScript and other sites', async () => {
    for (const c of (await get('/api/auth/csrf')).headers.getSetCookie()) assert.match(c, /HttpOnly.*SameSite=Lax|SameSite=Lax.*HttpOnly/i);
  });
  test('A10 broken requests do not reveal internals or stop the server', async () => {
    const bad = [await callAction('findListings', [null, -1, 'x']), await callAction('sendEnquiry', [null]), await callAction('findSaved', [{ $gt: 0 }])];
    const raw = await fetch(`${BASE}/`, { method: 'POST', headers: { 'Next-Action': actions.get('sendEnquiry')!, 'Content-Type': 'text/plain' }, body: '{{{not json' });
    for (const body of [...bad.map(b => b.body), await raw.text()]) assert.doesNotMatch(body, /at .*\.(ts|js):\d+|postgres:\/\/|SELECT |\/app\//);
    assert.equal((await get('/')).status, 200);
  });
  test('A10 an image that unpacks to a huge size is refused', async () => {
    const bomb = await sharp({ create: { width: 9000, height: 9000, channels: 3, background: '#fff' }, limitInputPixels: false }).png({ compressionLevel: 9 }).toBuffer();
    assert.ok(bomb.length < 4 * 1024 * 1024);
    assert.equal((await upload(bomb, { cookie: admin })).status, 415);
  });
});

describe('SEO', () => {
  const head = async (path: string) => (await (await get(path, { 'user-agent': 'Googlebot' })).text());
  test('each page has its own title and canonical address, and filters do not create duplicates', async () => {
    const pages: [string, RegExp, RegExp][] = [
      ['/?location=Deira', /<title>Rooms, Bed Spaces &amp; Studios in Dubai \| ROOMLY</, /rel="canonical" href="https?:\/\/[^/"]+\/?"/],
      ['/spaces?sort=low', /<title>All Rooms/, /rel="canonical" href="[^"]+\/spaces"/],
      ['/spaces?location=bur+dubai&quick=metro', /<title>Rooms &amp; Bed Spaces in Bur Dubai, Dubai/, /rel="canonical" href="[^"]+\/spaces\?location=Bur\+Dubai"/],
    ];
    for (const [path, title, canonical] of pages) {
      const html = await head(path);
      assert.match(html, title, path); assert.match(html, canonical, path);
      assert.match(html, /property="og:image"/, path); assert.match(html, /application\/ld\+json/, path);
      assert.equal(html.match(/<h1[ >]/g)?.length, 1, path);
    }
  });
  test('every property has its own page, linked from the list and the sitemap', async () => {
    const list = await head('/spaces'), href = /href="(\/spaces\/\d+-[a-z0-9-]+)"/.exec(list)?.[1];
    assert.ok(href);
    const html = await head(href);
    assert.ok(html.includes(`${href}"`) && new RegExp(`rel="canonical" href="[^"]+${href}"`).test(html));
    assert.equal(html.match(/<h1[ >]/g)?.length, 1);
    assert.match(html, /BreadcrumbList/);
    const [{ n }] = await sql`SELECT count(*)::int AS n FROM listings`;
    assert.equal((await (await get('/sitemap.xml')).text()).match(/\/spaces\/\d+/g)?.length, n);
  });
  test('an old title redirects for good, and a missing or invented property is a 404', async () => {
    const r = await get('/spaces/1-old-title');
    assert.equal(r.status, 308);
    assert.match(r.headers.get('location')!, /\/spaces\/1-(?!old-title)/);
    for (const slug of ['999999', '999999999', '0', 'abc', '1x', '99999999999999', '1%27%20OR%201=1', '-1']) assert.equal((await get(`/spaces/${slug}`)).status, 404, slug);
  });
  test('an attack in the address does not reach the structured data', async () => {
    assert.doesNotMatch(await head('/spaces?location=' + encodeURIComponent('</script><script>alert(1)')), /<script>alert\(1\)/);
  });
  test('the sitemap lists public pages only, and robots.txt does not reveal the admin panel', async () => {
    const sitemap = await (await get('/sitemap.xml')).text(), robots = await (await get('/robots.txt')).text();
    assert.match(sitemap, /\/spaces\?location=Deira</);
    assert.doesNotMatch(sitemap, /admin|login|wishlist/);
    assert.match(robots, /Sitemap: .*\/sitemap\.xml/);
    assert.doesNotMatch(robots, /admin/i);
    for (const path of ['/wishlist', '/login']) assert.match(await head(path), /name="robots" content="noindex"/, path);
  });
});

describe('PWA', () => {
  test('manifest and icons are valid for installing', async () => {
    const manifest = await (await get('/manifest.webmanifest')).json();
    assert.deepEqual([manifest.start_url, manifest.display], ['/', 'standalone']);
    for (const icon of manifest.icons) {
      const meta = await sharp(Buffer.from(await (await get(icon.src)).arrayBuffer())).metadata();
      assert.equal(`${meta.width}x${meta.height}`, icon.sizes, icon.src);
    }
    for (const page of ['/', '/admin/login']) assert.match(await (await get(page)).text(), /rel="manifest"/);
  });
  test('service worker and offline page are served and allowed by the security policy', async () => {
    const sw = await get('/sw.js');
    assert.match(sw.headers.get('content-type')!, /javascript/);
    assert.match((await get('/')).headers.get('content-security-policy')!, /worker-src 'self'/);
    assert.match(await (await get('/offline.html')).text(), /You are offline/);
  });
});

describe('wishlist', () => {
  test('has its own page that runs under the security policy', async () => {
    const r = await get('/wishlist'), html = await r.text();
    assert.equal(r.status, 200);
    assert.match(html, /Your wishlist/);
    const nonce = r.headers.get('content-security-policy')!.match(/'nonce-([^']+)'/)![1];
    for (const tag of html.match(/<script[^>]*>/g)!) assert.ok(tag.includes(nonce), tag);
  });
  test('returns the saved spaces in order and ignores ones that no longer exist', async () => {
    const r = await callAction('findSaved', [[7, 2, 999999]]);
    assert.match(r.body, /"total":2/);
    assert.ok(r.body.indexOf('"id":7') < r.body.indexOf('"id":2'));
  });
  test('refuses SQL and oversized lists', async () => {
    for (const bad of [['1) OR 1=1'], Array.from({ length: 201 }, (_, i) => i + 1)]) assert.match((await callAction('findSaved', [bad])).body, /"failed":true/);
  });
});

describe('customer login', () => {
  test('the login page offers Google', async () => {
    const r = await get('/login');
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Sign in with Google/);
  });
  test('a signed-in customer sees their account but gets no admin rights', async () => {
    const customer = await cookie('customer@example.test');
    const html = (await (await get('/login', { cookie: customer })).text()).replaceAll('<!-- -->', '');
    assert.match(html, /Signed in as customer@example\.test/);
    assert.match(html, /aria-label="My account, signed in as Test"/);
    for (const p of ['/admin', '/admin/listings']) assert.equal((await get(p, { cookie: customer })).status, 303, p);
    assert.equal((await upload('x', { cookie: customer })).status, 401);
  });
  test('public pages do not link to the admin panel', async () => {
    for (const p of ['/', '/wishlist', '/login', '/manifest.webmanifest']) assert.doesNotMatch(await (await get(p)).text(), /"\/admin|Admin panel/, p);
  });
  test('a failed login says so', async () => assert.match(await (await get('/login?error=OAuthCallback')).text(), /did not finish/));
});

describe('admin login limits in the database', () => {
  test('needs a listed email and the right password, and blocks after 5 wrong tries', async () => {
    try {
      await saveAdmin(' A@x.test', 'right'); await saveAdmin('b@x.test', 'other');
      assert.equal(await checkAdminLogin('a@x.test', ''), null);
      assert.equal(await checkAdminLogin('a@x.test', 'other'), null, 'everyone has their own password');
      assert.equal(await checkAdminLogin(' A@x.test ', 'right'), 'a@x.test');
      assert.equal(await checkAdminLogin('c@x.test', 'right'), null);
      for (const bad of [{}, ['right'], null, 'x'.repeat(201)]) assert.equal(await checkAdminLogin('a@x.test', bad), null);
      const now = Date.now();
      const tries = await Promise.allSettled(Array.from({ length: 8 }, () => checkAdminLogin('a@x.test', 'wrong', now)));
      assert.equal(tries.filter(t => t.status === 'rejected').length, 3, 'parallel guesses are counted too');
      await assert.rejects(checkAdminLogin('a@x.test', 'right', now), /TooManyAttempts/);
      assert.equal(await checkAdminLogin('b@x.test', 'other', now), 'b@x.test', 'other admins are not blocked');
      assert.equal(await checkAdminLogin('a@x.test', 'right', now + 16 * 60 * 1000), 'a@x.test');
    } finally { await sql`DELETE FROM admins WHERE email LIKE '%@x.test'`; }
  });
  test('the database holds a salted hash, never the password, and refuses anything else', async () => {
    try {
      await saveAdmin('h1@x.test', 'same password'); await saveAdmin('h2@x.test', 'same password');
      const [a, b] = [await adminHash('h1@x.test'), await adminHash('H2@x.test')];
      assert.match(a!, /^[0-9a-f]{32}:[0-9a-f]{64}$/); assert.notEqual(a, b);
      await assert.rejects(async () => { await sql`INSERT INTO admins (email, password_hash) VALUES ('h3@x.test', 'plain password')`; }, /check constraint/);
      await saveAdmin('h1@x.test', 'changed');
      assert.equal(await checkAdminLogin('h1@x.test', 'same password'), null); assert.equal(await checkAdminLogin('h1@x.test', 'changed'), 'h1@x.test');
    } finally { await sql`DELETE FROM admins WHERE email LIKE '%@x.test'`; }
  });
  test('only a password login of a listed admin counts, and a removed admin is out at once', async () => {
    try {
      await saveAdmin('gone@x.test', 'right');
      const c = await cookie('gone@x.test', { admin: true });
      assert.equal(await isAdminToken({ admin: true, email: 'gone@x.test' }), true); assert.equal((await get('/admin', { cookie: c })).status, 200);
      for (const t of [null, {}, { email: 'gone@x.test' }, { admin: 'true', email: 'gone@x.test' }, { admin: true, email: 'xgone@x.test' }, { admin: true, email: '%' }]) assert.equal(await isAdminToken(t), false);
      await sql`DELETE FROM admins WHERE email = 'gone@x.test'`;
      assert.equal((await get('/admin', { cookie: c })).status, 303); assert.equal((await get('/api/admin/table/listings', { cookie: c })).status, 401);
    } finally { await sql`DELETE FROM admins WHERE email LIKE '%@x.test'`; }
  });
  test('c.js registers the admin from the environment', async () => {
    const env = { ...process.env, ADMIN_EMAIL: 'Reg@x.test', ADMIN_PASSWORD: 'from-env-1', DATABASE_URL: DATABASE };
    const run = (more = {}) => spawnSync(process.execPath, ['c.js', 'live'], { env: { ...env, ...more }, encoding: 'utf8' });
    try {
      const { status, stdout, stderr } = run();
      assert.equal(status, 0, stderr); assert.doesNotMatch(stdout + stderr, /from-env-1/);
      assert.equal(await checkAdminLogin('reg@x.test', 'from-env-1'), 'reg@x.test');
      assert.equal(run({ ADMIN_PASSWORD: 'abc' }).status, 1); assert.equal(run({ ADMIN_EMAIL: 'nobody' }).status, 1);
    } finally { await sql`DELETE FROM admins WHERE email LIKE '%@x.test'`; }
  });
  const other = (code: string) => (code === '000000' ? '111111' : '000000');
  test('works once, with spaces, and only for its own address', async () => {
    const code = await issueCode('one@x.test', 0);
    assert.match(code, /^\d{6}$/);
    await assert.rejects(checkCode('two@x.test', code, 1), /CodeExpired/);
    await checkCode('one@x.test', ` ${code.slice(0, 3)} ${code.slice(3)}`, 1);
    await assert.rejects(checkCode('one@x.test', code, 2), /CodeExpired/);
  });
  test('stops after 10 minutes, after 5 wrong tries, and when a newer code is sent', async () => {
    const late = await issueCode('a@codes.test', 0);
    await assert.rejects(checkCode('a@codes.test', late, 10 * 60 * 1000), /CodeExpired/);
    const guessed = await issueCode('a@codes.test', 0);
    for (const bad of [other(guessed), '', 'abcdef', '１２３４５６', '1'.repeat(99)]) await assert.rejects(checkCode('a@codes.test', bad, 1), /CodeWrong/);
    await assert.rejects(checkCode('a@codes.test', guessed, 1), /CodeExpired/);
    const first = await issueCode('a@codes.test', 0), second = await issueCode('a@codes.test', 0);
    if (first !== second) await assert.rejects(checkCode('a@codes.test', first, 1), /CodeWrong/);
    await checkCode('a@codes.test', second, 1);
  });
  test('5 codes per 15 minutes; one that could not be sent does not count', async () => {
    await issueCode('b@codes.test', 0); await cancelCode('b@codes.test');
    for (let i = 0; i < 5; i++) await issueCode('b@codes.test', 0);
    await assert.rejects(issueCode('b@codes.test', 1), /TooManyCodes/);
    await issueCode('b@codes.test', 15 * 60 * 1000);
  });
  test('parallel requests: a right code lets only one in, and guesses are all counted', async () => {
    const code = await issueCode('p@codes.test');
    const same = await Promise.allSettled(Array.from({ length: 5 }, () => checkCode('p@codes.test', code)));
    assert.equal(same.filter(r => r.status === 'fulfilled').length, 1);
    const next = await issueCode('p@codes.test');
    const guesses = await Promise.allSettled(Array.from({ length: 12 }, () => checkCode('p@codes.test', other(next))));
    assert.equal(guesses.filter(r => r.status === 'rejected' && r.reason.message === 'CodeWrong').length, 5);
  });
  test('the code itself is not stored', async () => {
    const code = await issueCode('h@codes.test'), [row] = await sql`SELECT * FROM admin_login_codes WHERE email = 'h@codes.test'`;
    assert.ok(!JSON.stringify(row).includes(code)); assert.match(row.code_hash, /^[0-9a-f]{64}$/);
  });
});

describe('login sessions in the database', () => {
  const open = (email: string) => sql`SELECT id FROM login_sessions WHERE email = ${email}`;
  const page = async (c: string) => (await (await get('/', { cookie: c })).text()).includes('signed in as Test');
  async function logout(c: string, api = '/api/auth') {
    const first = await get(`${api}/csrf`, { cookie: c }), { csrfToken } = await first.json();
    return fetch(`${BASE}${api}/signout`, { method: 'POST', redirect: 'manual', body: JSON.stringify({ csrfToken, json: 'true' }),
      headers: { 'Content-Type': 'application/json', cookie: [c, ...first.headers.getSetCookie().map(x => x.split(';')[0])].join('; ') } });
  }
  test('logging out deletes the row, and a copy of the old cookie no longer works', async () => {
    const one = await cookie('Leaver@example.test'), two = await cookie('leaver@example.test');
    assert.equal((await open('leaver@example.test')).length, 2);
    assert.ok(await page(one));
    assert.equal((await logout(one)).status, 200);
    assert.equal((await open('leaver@example.test')).length, 1);
    assert.equal(await page(one), false); assert.ok(await page(two), 'another device stays logged in');
  });
  test('the same for an admin, on every way in', async () => {
    const c = await cookie('admin@example.test');
    assert.equal((await get('/admin', { cookie: c })).status, 200);
    await logout(c, '/api/auth-admin');
    assert.equal((await get('/admin', { cookie: c })).status, 303);
    assert.equal((await upload('x', { cookie: c })).status, 401);
    assert.equal((await get('/api/admin/table/listings', { cookie: c })).status, 401);
    assert.doesNotMatch((await callAction('removeListing', [1], { cookie: c })).body, /"ok":true/);
  });
  test('an admin login and a customer login are separate, and can be open together', async () => {
    const a = await cookie('admin@example.test'), both = `${a}; ${await cookie('shopper@example.test')}`;
    assert.equal(await page(a), false, 'an admin is not a customer on the website');
    assert.match((await callAction('saveSpace', [1, true], { cookie: a })).body, /session has ended/);
    assert.match((await callAction('sendEnquiry', [{}], { cookie: a })).body, /Log in to send an enquiry/);
    assert.ok(await page(both)); assert.equal((await get('/admin', { cookie: both })).status, 200);
    // The value of one cookie under the name of the other is refused.
    const value = a.slice(a.indexOf('=') + 1), customer = (await cookie('admin@example.test', { admin: false })).split('=').slice(1).join('=');
    assert.equal(await page(`next-auth.session-token=${value}`), false);
    assert.equal((await get('/admin', { cookie: `roomly-admin.session-token=${customer}` })).status, 303);
    await logout(both); // the customer leaves, the admin stays
    assert.equal(await page(both), false); assert.equal((await get('/admin', { cookie: both })).status, 200);
  });
  test('customers are kept in users, once for each address', async () => {
    await saveUser('Shopper@example.test', 'Old name'); await saveUser('shopper@example.test', "O'Neil; DROP TABLE users");
    assert.deepEqual([...await sql`SELECT email, name FROM users WHERE email = 'shopper@example.test'`], [{ email: 'shopper@example.test', name: "O'Neil; DROP TABLE users" }]);
    assert.equal((await sql`SELECT 1 FROM users WHERE email = 'admin@example.test'`).length, 0);
  });
  test('a cookie without a row, with another person\'s row, or with an expired row is refused', async () => {
    const customer = await startSession('someone@example.test', false), old = await startSession('admin@example.test', true);
    await sql`UPDATE login_sessions SET expires_at = now() - interval '1 second' WHERE id = ${old}`;
    for (const sid of ['', "' OR 1=1 --", crypto.randomUUID(), customer, old]) assert.equal((await get('/admin', { cookie: await cookie('admin@example.test', { sid }) })).status, 303, sid);
    await startSession('next@example.test', false);
    assert.equal((await sql`SELECT 1 FROM login_sessions WHERE id = ${old}`).length, 0, 'expired rows are cleaned up at the next login');
  });
});

describe('A07 admin password login', () => {
  // Signs in the way the form does: CSRF token first, then the password.
  async function login(email: unknown, password: unknown, extra: Record<string, string> = {}) {
    const first = await get('/api/auth-admin/csrf');
    const { csrfToken } = await first.json();
    const r = await fetch(`${BASE}/api/auth-admin/callback/admin`, { method: 'POST', redirect: 'manual',
      headers: { 'Content-Type': 'application/json', cookie: first.headers.getSetCookie().map(c => c.split(';')[0]).join('; ') },
      body: JSON.stringify({ csrfToken, email, password, json: 'true', ...extra }) });
    return { status: r.status, body: await r.text(), session: r.headers.getSetCookie().find(c => c.includes('session-token=') && !c.includes('session-token=;')) };
  }
  test('the admin login page has a password form and no Google', async () => {
    const html = await (await get('/admin/login')).text();
    assert.match(html, /type="password"/);
    assert.doesNotMatch(html, /Sign in with Google/);
  });
  const PASSWORD = 'test-admin-password';
  const mailed = async (to: string) => / is (\d{6})/.exec(await (await fetch(`http://localhost:3043/?to=${to}`)).text())?.[1] ?? '';
  test('the password alone does not sign in: it sends a code, and the code opens the admin panel once', async () => {
    const first = await login('admin@example.test', PASSWORD);
    assert.equal(first.session, undefined); assert.match(first.body, /error=CodeSent/);
    const code = await mailed('admin@example.test');
    assert.match(code, /^\d{6}$/); assert.ok(!first.body.includes(code));
    assert.equal((await login('admin@example.test', 'wrong', { code })).session, undefined, 'a code without the password is useless');
    assert.match((await login('codes@example.test', PASSWORD, { code })).body, /CodeExpired/, 'a code of another admin is useless');
    await sql`DELETE FROM login_sessions WHERE email = 'admin@example.test'`;
    const { session } = await login('admin@example.test', PASSWORD, { code });
    const stored = await sql`SELECT admin, expires_at > now() + interval '7 hours' AS long FROM login_sessions WHERE email = 'admin@example.test'`;
    assert.deepEqual([...stored], [{ admin: true, long: true }], 'the login is stored once');
    admin = await cookie('admin@example.test');
    assert.match((await login('admin@example.test', PASSWORD, { code })).body, /CodeExpired/);
    assert.match(session!, /HttpOnly/i); assert.match(session!, /SameSite=Lax/i);
    assert.equal((await get('/admin', { cookie: session!.split(';')[0] })).status, 200);
  });
  test('a code stops working after 5 wrong tries, and only 5 codes are sent', async () => {
    const sendCode = async () => (await login('codes@example.test', PASSWORD)).body;
    assert.match(await sendCode(), /CodeSent/);
    const code = await mailed('codes@example.test'), wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) assert.match((await login('codes@example.test', PASSWORD, { code: wrong })).body, /CodeWrong/);
    const r = await login('codes@example.test', PASSWORD, { code });
    assert.equal(r.session, undefined); assert.match(r.body, /CodeExpired/);
    for (let i = 0; i < 4; i++) assert.match(await sendCode(), /CodeSent/);
    assert.match(await sendCode(), /TooManyCodes/);
  });
  test('when the email cannot be sent nobody gets in', async () => {
    const r = await login('nomail@example.test', PASSWORD);
    assert.equal(r.session, undefined); assert.match(r.body, /MailFailed/);
  });
  test('a Google login with an admin address does not open the admin panel', async () => {
    const google = await cookie('admin@example.test', { admin: false });
    assert.equal((await get('/admin', { cookie: google })).status, 303);
    assert.equal((await upload('x', { cookie: google })).status, 401);
    assert.doesNotMatch((await callAction('removeListing', [1], { cookie: google })).body, /"ok":true/);
  });
  test('wrong details, SQL and odd types are refused with the same answer', async () => {
    const tries = [['admin@example.test', 'wrong'], ['nobody@example.test', 'test-admin-password'], ["' OR 1=1 --", "' OR 1=1 --"], [{ $ne: '' }, { $ne: '' }], ['admin@example.test', '']];
    for (const [email, password] of tries) {
      const r = await login(email, password);
      assert.equal(r.session, undefined); assert.equal(r.status, 401); assert.match(r.body, /error=CredentialsSignin/);
    }
  });
  test('a login request without the CSRF token is refused', async () => {
    assert.equal((await login('admin@example.test', 'test-admin-password', { csrfToken: 'forged' })).session, undefined);
  });
  test('guessing is stopped after 5 wrong tries, even with the right password', async () => {
    for (let i = 0; i < 5; i++) assert.match((await login('locked@example.test', `guess${i}`)).body, /CredentialsSignin/);
    const r = await login('locked@example.test', 'test-admin-password');
    assert.equal(r.session, undefined);
    assert.match(r.body, /TooManyAttempts/);
  });
});

describe('photos', () => {
  test('every address is in the database and on Cloudinary, none is written in the code', async () => {
    const old = await sql`SELECT 1 FROM listings WHERE image_url NOT LIKE 'https://res.cloudinary.com/%'`;
    assert.equal(old.length, 0);
    const res = await get('/'), html = await res.text(), photos = await sql`SELECT url FROM site_photos`;
    assert.equal(photos.length, 5);
    for (const { url } of photos) assert.ok(html.includes(url.split('/image/upload/')[1]), url);
    assert.doesNotMatch(html + res.headers.get('content-security-policy'), /unsplash/);
    for (const [, css] of html.matchAll(/href="(\/_next\/static\/[^"]+\.css[^"]*)"/g)) assert.doesNotMatch(await (await get(css)).text(), /unsplash/);
  });
});

describe('all spaces page', () => {
  const cards = (html: string) => html.match(/aria-label="Open details for/g)?.length ?? 0;
  test('home shows 4 cards and links to the full list, which shows 12', async () => {
    const home = await (await get('/')).text();
    assert.equal(cards(home), 4);
    assert.match(home, /id="viewMore" href="\/spaces"/);
    const all = (await (await get('/spaces')).text()).replaceAll('<!-- -->', '');
    assert.equal(cards(all), 12);
    assert.match(all, /Showing 12 of 60/);
  });
  test('filters in the address are applied and kept in the link', async () => {
    assert.match(await (await get('/?location=Deira&quick=metro')).text(), /<h2 id="listingTitle">Spaces in Deira/);
    const html = await (await get('/spaces?sort=low&quick=bills')).text();
    const prices = [...html.matchAll(/AED (?:<!-- -->)?([\d,]+)(?:<!-- -->)? <small>/g)].map(m => Number(m[1].replace(',', '')));
    assert.ok(prices.length > 1);
    assert.ok(!html.includes('BILLS EXTRA'));
  });
  test('SQL and script in any filter is harmless', async () => {
    for (const a of ["' OR 1=1 --", "'; DROP TABLE listings; --", '<script>alert(1)</script>', '\0'])
      for (const key of ['location', 'type', 'category', 'budget', 'quick', 'sort', 'period']) {
        const r = await get(`/spaces?${key}=${encodeURIComponent(a)}&${key}=x`);
        assert.equal(r.status, 200); assert.ok(!(await r.text()).includes('<script>alert(1)'));
      }
    assert.equal((await sql`SELECT count(*)::int AS n FROM listings WHERE sample`)[0].n, 60);
  });
});

test('the service worker saves only build files marked immutable, so dev changes are never hidden', async () => {
  assert.match(await (await get('/sw.js')).text(), /includes\('immutable'\)/);
  const file = (await (await get('/')).text()).match(/\/_next\/static\/[^"]+\.css/)![0];
  assert.match((await get(file)).headers.get('cache-control')!, /immutable/);
});

describe('wishlist in the database', () => {
  const rows = async (email: string) => (await sql`SELECT listing_id AS id FROM wishlist_items WHERE user_email = ${email} ORDER BY created_at, listing_id`).map(r => r.id);
  let ann: string, bob: string;
  before(async () => { await sql`DELETE FROM wishlist_items`; ann = await cookie('Ann@example.test'); bob = await cookie('bob@example.test'); });

  test('a signed-in person adds and removes spaces, and only their own', async () => {
    for (const id of [5, 2]) assert.match((await callAction('saveSpace', [id, true], { cookie: ann })).body, /"ok":true/);
    await callAction('saveSpace', [2, true], { cookie: ann }); // twice is still one row
    await callAction('saveSpace', [5, true], { cookie: bob });
    assert.deepEqual(await rows('ann@example.test'), [5, 2]);
    await callAction('saveSpace', [5, false], { cookie: bob });
    assert.deepEqual(await rows('bob@example.test'), []);
    assert.deepEqual(await rows('ann@example.test'), [5, 2], 'removing yours leaves other people alone');
  });
  test('the page arrives with the account\'s list, and never another person\'s', async () => {
    const count = async (c: string) => (await (await get('/', { cookie: c })).text()).match(/aria-label="Wishlist, (\d+) saved"/)![1];
    assert.equal(await count(ann), '2'); assert.equal(await count(bob), '0'); assert.equal(await count(''), '0');
  });
  test('spaces saved before login are added once, in order, without deleted ones', async () => {
    assert.match((await callAction('mergeWishlist', [[9, 2, 999999, 7, 9]], { cookie: ann })).body, /"ids":\[5,2,9,7\]/);
    assert.match((await callAction('mergeWishlist', [[]], { cookie: bob })).body, /"ids":\[\]/);
  });
  test('refused without a login, with a forged one, from another site, and with bad values', async () => {
    const was = await rows('ann@example.test');
    for (const c of ['', await cookie('ann@example.test', { secret: 'wrong' })]) for (const [name, args] of [['saveSpace', [3, true]], ['mergeWishlist', [[3]]]] as const)
      assert.doesNotMatch((await callAction(name, [...args], { cookie: c })).body, /"ok":true/);
    await callAction('saveSpace', [3, true], { cookie: ann, origin: 'https://evil.example' });
    for (const args of [['3; DROP TABLE wishlist_items', true], [-1, true], [3, 'true'], [{ $gt: 0 }, true], [999999, true], [3.5, true]])
      assert.doesNotMatch((await callAction('saveSpace', args, { cookie: ann })).body, /"ok":true/, JSON.stringify(args));
    // An email sent by the browser is ignored: only the session counts.
    await callAction('saveSpace', [4, true, 'ann@example.test'], { cookie: bob });
    assert.deepEqual(await rows('ann@example.test'), was); assert.deepEqual(await rows('bob@example.test'), [4]);
  });
  test('an item added by an admin is stored, shown to visitors, and leaves wishlists when deleted', async () => {
    const form = new FormData();
    for (const [k, v] of Object.entries({ title: 'Added by the admin test', area: 'Deira', type: 'Studio Apartment', category: 'Family', price: '2500', period: 'Monthly', deposit: '0', available: '1', status: 'Available', description: 'A studio that the automated test adds.', facilities: 'Wi-Fi', ready: 'on', imageUrl: '' })) form.append(`_1_${k}`, v);
    form.append('0', '[null,"$K1"]');
    const r = await fetch(`${BASE}/`, { method: 'POST', body: form, headers: { 'Next-Action': actions.get('saveListing')!, Accept: 'text/x-component', cookie: admin } });
    assert.match(await r.text(), /"ok":true/);
    const [row] = await sql`SELECT id, price, created_by, sample FROM listings WHERE title = 'Added by the admin test'`;
    assert.deepEqual([row.price, row.created_by, row.sample], [2500, 'admin@example.test', false]);
    assert.match(await (await get('/spaces')).text(), /Added by the admin test/);
    form.set('_1_price', '2600'); form.set('_1_status', 'Booked'); form.set('0', `[${row.id},"$K1"]`);
    const edit = await fetch(`${BASE}/`, { method: 'POST', body: form, headers: { 'Next-Action': actions.get('saveListing')!, Accept: 'text/x-component', cookie: admin } });
    assert.match(await edit.text(), /"ok":true/);
    assert.deepEqual([...await sql`SELECT price, status FROM listings WHERE id = ${row.id}`], [{ price: 2600, status: 'Booked' }]);
    await callAction('saveSpace', [row.id, true], { cookie: ann });
    assert.ok((await rows('ann@example.test')).includes(row.id));
    assert.match((await callAction('removeListing', [row.id], { cookie: admin })).body, /"ok":true/);
    assert.ok(!(await rows('ann@example.test')).includes(row.id));
  });
  test('holds at most 200 spaces, even when many are added at once', async () => {
    const email = 'full@example.test', full = await cookie(email);
    await sql`INSERT INTO listings (sample, title, area, type, category, price, period, description) SELECT false, 'limit test', 'Deira', 'Studio Apartment', 'Family', 1, 'Monthly', 'x' FROM generate_series(1, 205)`;
    try {
      const ids = (await sql`SELECT id FROM listings WHERE title = 'limit test' ORDER BY id`).map(x => x.id);
      await callAction('mergeWishlist', [ids.slice(0, 198)], { cookie: full });
      const answers = await Promise.all(ids.slice(198).map(id => callAction('saveSpace', [id, true], { cookie: full })));
      assert.equal((await rows(email)).length, 200);
      assert.equal(answers.filter(a => /wishlist is full/.test(a.body)).length, 5);
    } finally { await sql`DELETE FROM listings WHERE title = 'limit test'`; }
  });
});

describe('WhatsApp enquiries in the admin dashboard', () => {
  const rows = () => sql`SELECT name, email, property_title AS title, status FROM enquiries WHERE kind = 'whatsapp' ORDER BY created_at`;
  before(async () => { await sql`DELETE FROM enquiries WHERE kind = 'whatsapp'`; });

  test('a tap is stored with the logged-in name, once an hour per listing, and the admin sees it', async () => {
    const c = await cookie('Wendy@example.test');
    await Promise.all([1, 2, 3].map(() => callAction('noteWhatsapp', [3], { cookie: c })));
    assert.deepEqual([...await rows()], [{ name: 'Test', email: 'wendy@example.test', title: 'Modern shared room in Al Karama', status: 'New' }]);
    const page = await (await get('/admin?kind=whatsapp', { cookie: admin })).text();
    assert.match(page, /wendy@example\.test/); assert.match(page, /WhatsApp enquiry/);
    assert.doesNotMatch(await (await get('/admin?kind=viewing', { cookie: admin })).text(), /wendy@example\.test/);
  });
  test('nothing is stored without a login, whatever the browser claims', async () => {
    const was = (await rows()).length;
    await callAction('noteWhatsapp', [4, { name: 'Fake', email: 'wendy@example.test' }]);
    assert.equal((await rows()).length, was);
  });
  test('bad values and other websites store nothing, and floods are limited', async () => {
    const was = (await rows()).length, c = await cookie('flood@example.test');
    for (const id of ["1'; DROP TABLE enquiries; --", -1, 999999, null, { $gt: 0 }]) await callAction('noteWhatsapp', [id], { cookie: c });
    await callAction('noteWhatsapp', [5], { cookie: c, origin: 'https://evil.example' });
    assert.equal((await rows()).length, was);
    await Promise.all(Array.from({ length: 30 }, (_, i) => callAction('noteWhatsapp', [i + 1], { cookie: c })));
    assert.equal((await rows()).filter(r => r.email === 'flood@example.test').length, 20);
  });
  test('taps do not use up the messages a customer may send with the form', async () => {
    const c = await cookie('both@example.test');
    for (const id of [1, 2, 3, 4, 5, 6]) await callAction('noteWhatsapp', [id], { cookie: c });
    assert.match((await callAction('sendEnquiry', [{ listingId: 1, kind: 'enquiry', name: 'B', email: 'both@example.test', phone: '', message: 'Hi' }], { cookie: c })).body, /"ok":true/);
  });
});
