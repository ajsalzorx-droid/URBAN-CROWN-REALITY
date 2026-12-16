import type { z } from 'zod';
import { db, like } from './db.ts';
import { paginate } from './pagination.ts';
import type { Enquiry, TablePage } from './types.ts';
import type { EnquiryFilter, enquirySchema } from './validation.ts';

const MAX_PER_HOUR = 5;

export async function createEnquiry(v: z.infer<typeof enquirySchema>): Promise<'ok' | 'limited' | 'no-listing'> {
  return db().begin(async tx => {
    // Serialise per email so parallel requests cannot slip past the limit.
    await tx`SELECT pg_advisory_xact_lock(hashtext(${v.email}))`;
    const [{ recent }] = await tx<{ recent: number }[]>`
      SELECT count(*)::int AS recent FROM enquiries WHERE email = ${v.email} AND kind <> 'whatsapp' AND created_at > now() - interval '1 hour'`;
    if (recent >= MAX_PER_HOUR) return 'limited' as const;
    // Title and area come from the database, not from the browser.
    let listing = { title: 'General enquiry', area: 'Dubai' };
    if (v.listingId) {
      const [found] = await tx<{ title: string; area: string }[]>`SELECT title, area FROM listings WHERE id = ${v.listingId}`;
      if (!found) return 'no-listing' as const;
      listing = found;
    }
    await tx`INSERT INTO enquiries (listing_id, property_title, area, kind, name, email, phone, message)
      VALUES (${v.listingId}, ${listing.title}, ${listing.area}, ${v.kind}, ${v.name}, ${v.email}, ${v.phone}, ${v.message})`;
    return 'ok' as const;
  });
}

const WHATSAPP_PER_HOUR = { customer: 20, visitors: 60 }; // each customer; all visitors who are not logged in together

/** Notes that someone opened WhatsApp about a listing. The chat itself stays in WhatsApp. */
export async function recordWhatsapp(listingId: number, user: { name: string; email: string } | null) {
  const email = user?.email.toLowerCase() ?? '';
  await db().begin(async tx => {
    await tx`SELECT pg_advisory_xact_lock(hashtext(${`whatsapp:${email}`}))`;
    const [{ recent, repeated }] = await tx<{ recent: number; repeated: boolean }[]>`
      SELECT count(*)::int AS recent, coalesce(bool_or(listing_id = ${listingId}), false) AS repeated FROM enquiries
      WHERE kind = 'whatsapp' AND email = ${email} AND created_at > now() - interval '1 hour'`;
    if (recent >= (user ? WHATSAPP_PER_HOUR.customer : WHATSAPP_PER_HOUR.visitors) || (user && repeated)) return;
    await tx`INSERT INTO enquiries (listing_id, property_title, area, kind, name, email, message)
      SELECT id, title, area, 'whatsapp', ${user?.name ?? 'WhatsApp visitor'}, ${email}, 'Opened WhatsApp to ask about this space. Their message and phone number are in the ROOMLY WhatsApp chat, if they sent it.'
      FROM listings WHERE id = ${listingId}`;
  });
}

const matching = (f: Omit<EnquiryFilter, 'page'>) => {
  const sql = db();
  return sql`WHERE true
    ${f.status === 'all' ? sql`` : sql`AND status = ${f.status}`}
    ${f.kind === 'all' ? sql`` : sql`AND kind = ${f.kind}`}
    ${f.q ? sql`AND concat_ws(' ', name, email, phone, property_title, area, message, id) ILIKE ${like(f.q)}` : sql``}`;
};
async function select(where: ReturnType<typeof matching>, paging = db()``): Promise<Enquiry[]> {
  const rows = await db()<(Omit<Enquiry, 'createdAt'> & { createdAt: Date })[]>`
    SELECT id, listing_id AS "listingId", property_title AS "propertyTitle", area, kind, status, name, email, phone, message,
      created_at AS "createdAt" FROM enquiries ${where} ORDER BY created_at DESC, id ${paging}`;
  return rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString() }));
}

export async function adminEnquiries(f: EnquiryFilter): Promise<TablePage<Enquiry>> {
  const [{ n }] = await db()<{ n: number }[]>`SELECT count(*)::int AS n FROM enquiries ${matching(f)}`;
  const { total, page, pages, limit, offset } = paginate(n, f.page);
  return { items: await select(matching(f), db()`LIMIT ${limit} OFFSET ${offset}`), total, page, pages };
}
/** Every match, for the CSV file. */
export const matchingEnquiries = (f: EnquiryFilter) => select(matching(f));

export type EnquiryStats = { total: number; fresh: number; viewing: number; contacted: number };
export async function enquiryStats(): Promise<EnquiryStats> {
  const [stats] = await db()<EnquiryStats[]>`SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'New')::int AS fresh,
    count(*) FILTER (WHERE kind = 'viewing')::int AS viewing, count(*) FILTER (WHERE status = 'Contacted')::int AS contacted FROM enquiries`;
  return { ...stats };
}

export async function setEnquiryStatus(id: string, status: string) {
  return (await db()`UPDATE enquiries SET status = ${status} WHERE id = ${id}`).count > 0;
}
export async function newEnquiryCount() {
  const [{ n }] = await db()<{ n: number }[]>`SELECT count(*)::int AS n FROM enquiries WHERE status = 'New'`;
  return n;
}
