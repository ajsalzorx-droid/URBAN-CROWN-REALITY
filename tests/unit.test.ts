import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { adminSignIn, adminSignOut } from '../components/admin-auth.ts';
import { codeRequired } from '../lib/admin-code.ts';
import { connectionOptions } from '../lib/db.ts';
import { emptySearch as noSearch, readSearch, searchHref } from '../lib/search.ts';
import { checkPassword, hashPassword } from '../lib/password.ts';
import { availability, enquiriesCsv, imageSrc, listingHref, listingId, loginHref, moveInCost, parseSmartSearch, whatsappUrl } from '../lib/format.ts';
import { pageNumbers, paginate, tableHref } from '../lib/pagination.ts';
import { cached } from '../lib/query-cache.ts';
import { findArea, pageMeta } from '../lib/seo.ts';
import { endSession, sessionOpen } from '../lib/sessions.ts';
import { isOurImage, removeImage, storageReady, uploadImage } from '../lib/storage.ts';
import type { Enquiry } from '../lib/types.ts';
import { afterLogin, enquiryFilterSchema, enquirySchema, listingFilterSchema, listingFromForm, listingStatusSchema, pageSchema, savedIds, saveSpaceSchema, searchSchema, statusSchema } from '../lib/validation.ts';

const enquiry = { listingId: 1, kind: 'enquiry', name: 'Asha', email: 'asha@example.test', phone: '+971 50 000 0000', message: 'Hello' };
const form = (over: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ title: 'Room', area: 'Deira', type: 'Private Room', category: 'Single', price: '1500', period: 'Monthly', deposit: '0', available: '1', status: 'Available', description: 'Nice', ...over })) f.set(k, v);
  return f;
};

describe('validation', () => {
  test('enquiry: valid input passes, and the email is cleaned; fields that do not belong are dropped', () => assert.deepEqual(enquirySchema.parse({ ...enquiry, email: ' Asha@Example.test ', accountEmail: 'someone@else.test' }), enquiry));
  test('after login: only a property page, never another website', () => {
    assert.equal(afterLogin.parse('/spaces/12-bright-room'), '/spaces/12-bright-room');
    for (const bad of [undefined, ['/spaces/1'], '//evil.example', 'https://evil.example', '/\\evil.example', '/spaces/1/../../admin', '/spaces/1?x=//evil.example', '/spaces/1\n']) assert.equal(afterLogin.parse(bad), '/');
  });
  for (const [name, bad] of Object.entries({
    'empty name': { name: '  ' }, 'bad phone': { phone: 'abc' }, 'no email': { email: '' }, 'bad email': { email: 'asha@' }, 'line break in email': { email: 'a@b.test\nBcc: c@d.test' }, 'long message': { message: 'x'.repeat(2001) },
    'unknown kind': { kind: 'admin' }, 'SQL as listing id': { listingId: '1; DROP TABLE listings' }, 'NUL byte': { message: 'a\0b' }, 'object as name': { name: { $ne: '' } },
  })) test(`enquiry rejected: ${name}`, () => assert.equal(enquirySchema.safeParse({ ...enquiry, ...bad }).success, false));

  test('listing: valid form passes', () => assert.equal(listingFromForm(form()).data?.price, 1500));
  for (const [name, bad] of Object.entries<Record<string, string>>({
    'zero price': { price: '0' }, 'text price': { price: 'free' }, 'decimal price': { price: '10.5' }, 'huge price': { price: '99999999999' },
    'negative deposit': { deposit: '-1' }, 'unknown area': { area: 'Mars' }, 'no title': { title: '' }, 'unknown facility': { facilities: 'Helipad' },
  })) test(`listing rejected: ${name}`, () => assert.equal(listingFromForm(form(bad)).success, false));

  test('search: bad URL values fall back to safe defaults', () => {
    const s = searchSchema.parse({ location: ['a', 'b'], category: "' OR 1=1--", type: 'x', budget: '-5', sort: 'price; DROP TABLE listings' });
    assert.deepEqual([s.location, s.category, s.type, s.budget, s.sort], ['', '', '', '', 'recommended']);
  });
  test('page size is capped', () => assert.equal(pageSchema.safeParse({ offset: 0, limit: 100000 }).success, false));
  test('status must be a known value', () => assert.equal(statusSchema.safeParse({ id: crypto.randomUUID(), status: 'Hacked' }).success, false));
});

describe('helpers', () => {
  test('smart search reads area, type and a budget with a comma', () =>
    assert.deepEqual(parseSmartSearch('private room in Deira under AED 1,500'), { location: 'Deira', type: 'Private Room', budget: '1500' }));
  test('move-in total = rent + deposit + 5% fee', () => assert.equal(moveInCost({ price: 1000, deposit: 500, bills: true }).total, 1550));
  test('WhatsApp link names the listing', () => assert.match(new URL(whatsappUrl({ id: 5, title: 'A & B', area: 'Deira' })).searchParams.get('text')!, /A & B \(listing #5\)/));
  test('CSV escapes quotes and neutralises formulas', () => {
    const csv = enquiriesCsv([{ name: '=HYPERLINK("http://evil.example")', message: 'say "hi"' } as Enquiry]);
    assert.ok(csv.includes(`"'=HYPERLINK(""http://evil.example"")"`) && csv.includes('"say ""hi"""'));
  });
});

describe('pagination', () => {
  test('60 rows make 6 pages of 10', () => assert.deepEqual(paginate(60, 2), { total: 60, pages: 6, page: 2, limit: 10, offset: 10 }));
  test('61 rows need a seventh page', () => assert.equal(paginate(61, 1).pages, 7));
  test('a page past the end shows the last page', () => assert.equal(paginate(60, 999).page, 6));
  test('page 0 and negative pages show the first page', () => assert.deepEqual([paginate(60, 0).offset, paginate(60, -5).offset], [0, 0]));
  test('an empty table still has one page', () => assert.deepEqual([paginate(0, 3).page, paginate(0, 3).offset], [1, 0]));
  test('page buttons: short, gap, and a gap of one shown as its number', () => {
    assert.deepEqual(pageNumbers(1, 3), [1, 2, 3]);
    assert.deepEqual(pageNumbers(5, 12), [1, null, 4, 5, 6, null, 12]);
    assert.deepEqual(pageNumbers(4, 12), [1, 2, 3, 4, 5, null, 12]);
    assert.deepEqual(pageNumbers(1, 1), [1]);
  });
  test('links leave out defaults and encode the search', () => {
    assert.equal(tableHref('/admin', { q: '', status: 'all', page: 1 }), '/admin');
    assert.equal(tableHref('/admin', { q: 'a&page=9', status: 'New', page: 2 }), '/admin?q=a%26page%3D9&status=New&page=2');
  });
  test('bad address values fall back to safe defaults', () => {
    for (const page of ['-1', '0', 'abc', '1e99', '1.5', "1; DROP TABLE listings", ['2', '3']]) assert.equal(listingFilterSchema.parse({ page }).page, 1, String(page));
    assert.deepEqual(enquiryFilterSchema.parse({ q: ['x'], status: "' OR 1=1", kind: 'admin' }), { q: '', page: 1, status: 'all', kind: 'all' });
  });
});

describe('admin password login', () => {
  test('a hash is salted, hides the password and only matches the right one', async () => {
    const [a, b] = [await hashPassword('correct horse'), await hashPassword('correct horse')];
    assert.notEqual(a, b);
    assert.ok(!a.includes('correct') && !a.includes('$'));
    assert.ok(await checkPassword('correct horse', a));
    assert.ok(!(await checkPassword('Correct horse', a)));
    for (const broken of ['', 'x', 'correct horse', ':']) assert.ok(!(await checkPassword('correct horse', broken)));
  });
});

test('search links keep the filters, leave out defaults and escape the values', () => {
  assert.equal(searchHref('/spaces', noSearch), '/spaces');
  assert.equal(searchHref('/spaces', { ...noSearch, location: 'Deira', quick: 'metro', sort: 'low', period: 'Weekly' }), '/spaces?location=Deira&quick=metro&sort=low&period=Weekly');
  const full = { location: 'Al Karama', category: 'Family', type: '2 BHK', budget: '3000', quick: 'ready', sort: 'high', period: 'Monthly' } as const;
  assert.deepEqual(readSearch(searchHref('', full)), full);
  assert.deepEqual(readSearch(`?type=<script>&category=x&quick=1&sort=;&period=y&budget=-1&location=${'a'.repeat(61)}`), noSearch);
  assert.equal(searchHref('/spaces', { location: 'a&b="<' }), '/spaces?location=a%26b%3D%22%3C');
});

describe('property addresses', () => {
  test('made from the number and the title, and read back', () => {
    for (const [title, href] of [['Bright  bed-space in Deira!', '/spaces/12-bright-bed-space-in-deira'], ['Café “Chic” & Co', '/spaces/12-cafe-chic-co'], ['غرفة', '/spaces/12']]) {
      assert.equal(listingHref({ id: 12, title }), href);
      assert.equal(listingId(href.replace('/spaces/', '')), 12);
    }
    for (const bad of ['', '0', '-1', 'abc', '12x', '1.5-a', '99999999999']) assert.equal(listingId(bad), undefined, bad);
  });
});

describe('admin login code', () => {
  test('is only skipped when ADMIN_2FA is exactly off', () => {
    const old = process.env.ADMIN_2FA;
    try {
      delete process.env.ADMIN_2FA; assert.equal(codeRequired(), true);
      for (const [value, required] of [['on', true], ['', true], ['false', true], ['offf', true], ['off', false], [' OFF ', false]] as const) { process.env.ADMIN_2FA = value; assert.equal(codeRequired(), required, value); }
    } finally { if (old === undefined) delete process.env.ADMIN_2FA; else process.env.ADMIN_2FA = old; }
  });
});

describe('database address', () => {
  test('a Neon address: certificate checked, no named statements, short idle time on Vercel', () => {
    const neon = 'postgresql://u:p@ep-a-1-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require';
    assert.deepEqual(connectionOptions(neon, true), { connect_timeout: 10, ssl: 'verify-full', prepare: false, idle_timeout: 5 });
    assert.deepEqual(connectionOptions(neon.replace('-pooler', ''), false), { connect_timeout: 10, ssl: 'verify-full' });
  });
  test('the local Docker address needs nothing special', () => assert.deepEqual(connectionOptions('postgres://roomly:p@db:5432/roomly', false), { connect_timeout: 10 }));
});

/** Runs work with other environment values and another fetch, and puts the old ones back. */
async function pretend(env: Record<string, string | undefined>, fake: typeof fetch, work: () => unknown) {
  const before = Object.fromEntries(Object.keys(env).map(k => [k, process.env[k]])), real = globalThis.fetch;
  const set = (values: Record<string, string | undefined>) => { for (const [k, v] of Object.entries(values)) if (v === undefined) delete process.env[k]; else process.env[k] = v; };
  set(env); globalThis.fetch = fake;
  try { await work(); } finally { set(before); globalThis.fetch = real; }
}
const noFetch: typeof fetch = async () => { throw new Error('No request expected'); };

describe('login sessions', () => {
  test('a cookie without a proper session number is refused before the database is asked', async () => {
    const email = 'a@example.test';
    await pretend({ DATABASE_URL: undefined }, noFetch, async () => {
      for (const token of [null, undefined, {}, { email }, { sid: '1', email }, { sid: "' OR 1=1 --", email }, { sid: ['x'], email }, { sid: crypto.randomUUID() }, { sid: crypto.randomUUID(), email: { $ne: '' } }]) assert.equal(await sessionOpen(token), false);
      for (const id of [undefined, null, 5, "x'; DROP TABLE login_sessions", {}]) await endSession(id);
    });
  });
});

describe('photos', () => {
  const CLOUDINARY_URL = 'cloudinary://123:hidden-secret@demo', photo = `roomly/listings/${crypto.randomUUID()}`, address = `https://res.cloudinary.com/demo/image/upload/${photo}.webp`;
  const env = { CLOUDINARY_URL, CLOUDINARY_API: undefined, CLOUDINARY_PHOTOS: undefined };
  test('only photos from our own Cloudinary folder are accepted', () => pretend(env, noFetch, () => {
    assert.equal(isOurImage(address), true);
    for (const bad of ['', address.replace('demo', 'other'), address.replace('https', 'http'), address.replace('.webp', '.svg'), `${address}?x=1`, address.replace('listings', 'listings/..'), 'javascript:alert(1)', `https://evil.example/${address}`]) assert.equal(isOurImage(bad), false, bad);
  }));
  test('an upload is signed, and the secret is never sent', async () => {
    let sent: FormData | undefined, to = '';
    await pretend(env, async (url, init) => { to = String(url); sent = init?.body as FormData; return new Response('{}'); }, async () => assert.equal(isOurImage(await uploadImage(Buffer.from('x'))), true));
    assert.equal(to, 'https://api.cloudinary.com/v1_1/demo/image/upload');
    assert.match(String(sent!.get('signature')), /^[0-9a-f]{40}$/);
    assert.ok(![...sent!.values()].some(v => String(v).includes('hidden-secret')));
  });
  test('a photo of someone else is never deleted, and a failed delete does not stop the work', async () => {
    await pretend(env, noFetch, async () => { for (const url of [null, undefined, '', 'https://evil.example/x.webp']) await removeImage(url); });
    const log = console.error; console.error = () => {};
    try { await pretend(env, async () => new Response('', { status: 500 }), () => removeImage(address)); } finally { console.error = log; }
  });
  test('without a complete CLOUDINARY_URL uploads are off', async () => {
    for (const url of [undefined, '', 'cloudinary://demo', 'cloudinary://123:secret@']) await pretend({ ...env, CLOUDINARY_URL: url }, noFetch, () => { assert.equal(storageReady(), false); assert.equal(isOurImage(address), false); });
  });
  test('phones get a smaller photo; other addresses stay as they are', () => {
    assert.equal(imageSrc(address, 600), address.replace('/upload/', '/upload/c_limit,w_600,q_auto/'));
    assert.equal(imageSrc('/assets/room.webp', 600), '/assets/room.webp');
  });
});

describe('admin login in the browser', () => {
  const site = 'http://localhost:3040';
  const answers = (url: string, status = 200): typeof fetch => async address => (String(address).endsWith('/csrf') ? Response.json({ csrfToken: 'token' }) : Response.json({ url }, { status }));
  const inBrowser = (fake: typeof fetch, work: () => Promise<unknown>) => pretend({}, fake, async () => {
    Object.assign(globalThis, { location: { href: `${site}/admin/login` } });
    try { await work(); } finally { Reflect.deleteProperty(globalThis, 'location'); }
  });
  const details = { email: 'a@example.test', password: 'p' };
  test('a right password gets in, and a wrong one returns the reason', async () => {
    await inBrowser(answers(`${site}/admin`), async () => assert.deepEqual(await adminSignIn(details), { ok: true, error: '' }));
    await inBrowser(answers(`${site}/admin/login?error=TooManyAttempts`, 401), async () => assert.deepEqual(await adminSignIn(details), { ok: false, error: 'TooManyAttempts' }));
  });
  test('the password goes in the body with the CSRF token, never in the address', async () => {
    const calls: [string, string][] = [];
    await inBrowser(async (url, init) => { calls.push([String(url), String(init?.body ?? '')]); return answers(`${site}/admin`)(url); }, () => adminSignIn(details));
    assert.deepEqual(calls.map(c => c[0]), ['/api/auth-admin/csrf', '/api/auth-admin/callback/admin']);
    assert.match(calls[1][1], /password=p&csrfToken=token/);
  });
  test('a logout that the server did not accept is reported', () => inBrowser(answers('', 500), () => assert.rejects(adminSignOut(), /Not logged out/)));
});

describe('answers kept in memory', () => {
  test('the same search runs once, and again after the data changed', async () => {
    let runs = 0; const load = async () => ++runs, key = crypto.randomUUID();
    assert.deepEqual(await Promise.all([cached('listings', 1, key, load), cached('listings', 1, key, load)]), [1, 1]);
    assert.equal(await cached('listings', 2, key, load), 2);
    assert.equal(await cached('enquiries', 2, key, load), 3, 'listings and enquiries are kept apart');
  });
  test('a failure is not kept', async () => {
    const key = crypto.randomUUID();
    await assert.rejects(cached('listings', 9, key, async () => { throw new Error('database down'); }));
    assert.equal(await cached('listings', 9, key, async () => 'ok'), 'ok');
  });
});

describe('what visitors see', () => {
  test('a booked space is never shown as ready', () => {
    assert.equal(availability({ status: 'Available', ready: true }), 'Ready now');
    assert.equal(availability({ status: 'Available', ready: false }), 'Coming soon');
    assert.equal(availability({ status: 'Booked', ready: true }), 'Booked');
  });
  test('the login link returns to the same property', () => {
    const next = new URL(loginHref({ id: 7, title: 'Room & Bath' }), 'http://x').searchParams.get('next');
    assert.equal(next, '/spaces/7-room-bath'); assert.equal(afterLogin.parse(next), next);
  });
  test('area names are found in any case, and page titles name the site', () => {
    assert.equal(findArea('  al KARAMA '), 'Al Karama'); assert.equal(findArea('Mars'), undefined);
    assert.deepEqual(pageMeta('Rooms', 'd', '/spaces').title, { absolute: 'Rooms | ROOMLY' });
  });
  test('wishlist and status values from the browser are checked', () => {
    assert.ok(saveSpaceSchema.safeParse({ id: 1, on: true }).success);
    for (const bad of [{ id: '1', on: true }, { id: 1, on: 'yes' }, { id: -1, on: true }, { id: 1.5, on: false }, null]) assert.equal(saveSpaceSchema.safeParse(bad).success, false);
    assert.equal(savedIds.safeParse(Array(201).fill(1)).success, false);
    assert.equal(listingStatusSchema.safeParse({ id: 1, status: 'Booked' }).success, true);
    assert.equal(listingStatusSchema.safeParse({ id: 1, status: 'Sold' }).success, false);
  });
});
