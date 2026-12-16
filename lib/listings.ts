import { db, like } from './db.ts';
import { paginate } from './pagination.ts';
import type { Listing, ListingPage, TablePage } from './types.ts';
import type { Search } from './search.ts';
import type { ListingFilter, ListingInput } from './validation.ts';

const columns = () => db()`id, title, area, type, category, period, price, deposit, bills, metro, ready,
  verified, featured, available, facilities, rating, image_url AS "imageUrl", description`;

export async function searchListings(s: Search, offset: number, limit: number): Promise<ListingPage> {
  const sql = db();
  const price = s.period === 'Weekly' ? sql`CASE WHEN period = 'Monthly' THEN round(price * 12 / 52.0)::int ELSE price END`
    : s.period === 'Monthly' ? sql`CASE WHEN period = 'Weekly' THEN round(price * 52 / 12.0)::int ELSE price END`
      : sql`price`;
  const quick = {
    all: sql``, metro: sql`AND metro`, bills: sql`AND bills`, nodeposit: sql`AND deposit = 0`,
    ready: sql`AND ready`, verified: sql`AND verified`,
  }[s.quick];
  const order = {
    recommended: sql`sample, id`, low: sql`price, id`, high: sql`price DESC, id`, newest: sql`created_at DESC, id DESC`,
  }[s.sort];
  const source = sql`
    (SELECT id, sample, created_at, title, area, type, category, ${price} AS price,
       ${s.period ? sql`${s.period}::text` : sql`period`} AS period, deposit, bills, metro, ready,
       verified, featured, available, facilities, rating, image_url, description FROM listings) l
    WHERE true
      ${s.location ? sql`AND area ILIKE ${like(s.location)}` : sql``}
      ${s.category ? sql`AND category = ${s.category}` : sql``}
      ${s.type ? sql`AND type = ${s.type}` : sql``}
      ${s.budget ? sql`AND price <= ${Number(s.budget)}` : sql``}
      ${quick}`;
  const [items, [{ total }]] = await Promise.all([
    sql<Listing[]>`SELECT ${columns()} FROM ${source} ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`,
    sql<{ total: number }[]>`SELECT count(*)::int AS total FROM ${source}`,
  ]);
  return { items: [...items], total };
}

export async function listingsByIds(ids: number[]): Promise<ListingPage> {
  if (!ids.length) return { items: [], total: 0 };
  const items = await db()<Listing[]>`SELECT ${columns()} FROM listings WHERE id = ANY(${ids}::int[]) ORDER BY array_position(${ids}::int[], id)`;
  return { items: [...items], total: items.length };
}

/** Other spaces, same area first, then the same type. */
export async function similarListings(p: Pick<Listing, 'id' | 'area' | 'type'>, limit: number): Promise<Listing[]> {
  return [...await db()<Listing[]>`SELECT ${columns()} FROM listings WHERE id <> ${p.id} ORDER BY (area = ${p.area}) DESC, (type = ${p.type}) DESC, sample, id LIMIT ${limit}`];
}

const BREAKS = '-/(),.&'; // these separate words in a name, like a space does

/** Finds names by the first letters of their words: "stu dei" finds "Bright studio apartment in Deira". "#12" finds a number. */
function nameMatches(q: string) {
  const sql = db();
  if (/^#\d+$/.test(q)) return sql`'#' || id LIKE ${`${q}%`}`;
  const words = q.split(/[\s\-/(),.&]+/).filter(Boolean);
  if (!words.length) return sql`false`;
  return words.map(word => sql`' ' || translate(title, ${BREAKS}, ${' '.repeat(BREAKS.length)}) ILIKE ${like(` ${word}`)}`).reduce((all, one) => sql`${all} AND ${one}`);
}

export async function adminListings(f: ListingFilter): Promise<TablePage<Listing>> {
  const sql = db();
  const where = sql`WHERE true
    ${f.area === 'all' ? sql`` : sql`AND area = ${f.area}`}
    ${f.q ? sql`AND ${nameMatches(f.q)}` : sql``}`;
  const [{ n }] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM listings ${where}`;
  const { total, page, pages, limit, offset } = paginate(n, f.page);
  const items = await sql<Listing[]>`SELECT ${columns()} FROM listings ${where} ORDER BY ${f.q ? sql`starts_with(lower(title), lower(${f.q})) DESC,` : sql``} sample, id DESC LIMIT ${limit} OFFSET ${offset}`;
  return { items: [...items], total, page, pages };
}

/** Every property, for the sitemap. A sitemap file may hold at most 50,000 addresses. */
export async function listedPages() {
  return [...await db()<{ id: number; title: string; updatedAt: Date }[]>`SELECT id, title, updated_at AS "updatedAt" FROM listings ORDER BY id DESC LIMIT 49000`];
}

/** Neighbourhoods that have spaces, with the date of the last change in each. */
export async function listedAreas() {
  return [...await db()<{ area: string; updatedAt: Date }[]>`SELECT area, max(updated_at) AS "updatedAt" FROM listings GROUP BY area ORDER BY area`];
}

export type ListingStats = { total: number; ready: number; verified: number; noPhoto: number };
export async function listingStats(): Promise<ListingStats> {
  const [stats] = await db()<ListingStats[]>`SELECT count(*)::int AS total, count(*) FILTER (WHERE ready)::int AS ready,
    count(*) FILTER (WHERE verified)::int AS verified, count(*) FILTER (WHERE image_url IS NULL)::int AS "noPhoto" FROM listings`;
  return { ...stats };
}

const row = (v: ListingInput) => ({
  title: v.title, area: v.area, type: v.type, category: v.category, price: v.price, period: v.period,
  deposit: v.deposit, available: v.available, description: v.description, facilities: v.facilities as string[],
  image_url: v.imageUrl || null, bills: v.bills, metro: v.metro, ready: v.ready, verified: v.verified, featured: v.featured,
});

export async function createListing(v: ListingInput, adminEmail: string) {
  const [created] = await db()<{ id: number }[]>`INSERT INTO listings ${db()({ ...row(v), created_by: adminEmail })} RETURNING id`;
  return created.id;
}
export async function listingImage(id: number) {
  const [found] = await db()<{ imageUrl: string | null }[]>`SELECT image_url AS "imageUrl" FROM listings WHERE id = ${id}`;
  return found;
}
export async function updateListing(id: number, v: ListingInput) {
  return (await db()`UPDATE listings SET ${db()(row(v))}, updated_at = now() WHERE id = ${id}`).count > 0;
}
export async function deleteListing(id: number) {
  return (await db()`DELETE FROM listings WHERE id = ${id}`).count > 0;
}
