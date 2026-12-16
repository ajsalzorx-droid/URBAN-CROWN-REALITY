import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { codeRequired } from '../lib/admin-code.ts';
import { connectionOptions } from '../lib/db.ts';
import { emptySearch as noSearch, readSearch, searchHref } from '../lib/search.ts';
import { isAdminEmail, isAdminToken } from '../lib/admins.ts';
import { checkPassword, hashPassword } from '../lib/password.ts';
import { enquiriesCsv, listingHref, listingId, moveInCost, parseSmartSearch, whatsappUrl } from '../lib/format.ts';
import { pageNumbers, paginate, tableHref } from '../lib/pagination.ts';
import type { Enquiry } from '../lib/types.ts';
import { enquiryFilterSchema, enquirySchema, listingFilterSchema, listingFromForm, pageSchema, searchSchema, statusSchema } from '../lib/validation.ts';

const enquiry = { listingId: 1, kind: 'enquiry', name: 'Asha', email: 'Asha@Example.com', phone: '+971 50 000 0000', message: 'Hello' };
const form = (over: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({ title: 'Room', area: 'Deira', type: 'Private Room', category: 'Single', price: '1500', period: 'Monthly', deposit: '0', available: '1', description: 'Nice', ...over })) f.set(k, v);
  return f;
};

describe('validation', () => {
  test('enquiry: valid input passes and the email is normalised', () => assert.equal(enquirySchema.parse(enquiry).email, 'asha@example.com'));
  for (const [name, bad] of Object.entries({
    'empty name': { name: '  ' }, 'bad email': { email: 'nope' }, 'bad phone': { phone: 'abc' }, 'long message': { message: 'x'.repeat(2001) },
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
  test('admin list: exact match only, and empty means nobody', () => {
    process.env.ADMIN_EMAILS = 'Boss@example.com, two@example.com';
    assert.ok(isAdminEmail('boss@EXAMPLE.com') && isAdminEmail('two@example.com'));
    assert.ok(!isAdminEmail('xboss@example.com') && !isAdminEmail('') && !isAdminEmail(undefined));
    process.env.ADMIN_EMAILS = '';
    assert.ok(!isAdminEmail('') && !isAdminEmail('boss@example.com'));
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
  test('an admin address from another login is not an admin', () => {
    const old = process.env.ADMIN_EMAILS;
    try {
      process.env.ADMIN_EMAILS = 'a@x.test';
      assert.ok(isAdminToken({ admin: true, email: 'a@x.test' }));
      for (const t of [null, {}, { email: 'a@x.test' }, { admin: 'true', email: 'a@x.test' }, { admin: true, email: 'b@x.test' }]) assert.ok(!isAdminToken(t));
    } finally { if (old === undefined) delete process.env.ADMIN_EMAILS; else process.env.ADMIN_EMAILS = old; }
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
