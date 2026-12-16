import { WISHLIST_MAX } from './constants.ts';
import { db } from './db.ts';

// The email always comes from the verified session, never from the browser.

/** Saved listing ids, oldest first. */
export async function wishlistIds(email: string) {
  const rows = await db()<{ id: number }[]>`SELECT listing_id AS id FROM wishlist_items WHERE user_email = ${email.toLowerCase()} ORDER BY created_at, listing_id`;
  return rows.map(r => r.id);
}

/** Adds listings in the given order. Skips ones already saved or no longer listed, and stops at the limit. */
export async function addToWishlist(email: string, ids: number[]) {
  if (!ids.length) return;
  const user = email.toLowerCase();
  await db().begin(async sql => {
    await sql`SELECT pg_advisory_xact_lock(hashtext(${`wishlist:${user}`}))`; // one change at a time per person, so the limit holds
    await sql`
      INSERT INTO wishlist_items (user_email, listing_id, created_at)
      SELECT ${user}, l.id, now() + min(wanted.position) * interval '1 microsecond'
      FROM unnest(${ids}::int[]) WITH ORDINALITY AS wanted (id, position) JOIN listings l ON l.id = wanted.id
      WHERE NOT EXISTS (SELECT 1 FROM wishlist_items w WHERE w.user_email = ${user} AND w.listing_id = l.id)
      GROUP BY l.id ORDER BY min(wanted.position)
      LIMIT greatest(0, ${WISHLIST_MAX} - (SELECT count(*) FROM wishlist_items WHERE user_email = ${user}))`;
  });
}

export async function removeFromWishlist(email: string, id: number) {
  await db()`DELETE FROM wishlist_items WHERE user_email = ${email.toLowerCase()} AND listing_id = ${id}`;
}
