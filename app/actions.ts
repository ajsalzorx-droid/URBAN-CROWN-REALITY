'use server';
// Public server actions. Arguments come from the browser, so each one is validated.
import { currentUser } from '@/lib/auth';
import { createEnquiry, recordWhatsapp } from '@/lib/enquiries';
import { listingsByIds, searchListings } from '@/lib/listings';
import type { ActionResult, ListingPage } from '@/lib/types';
import { emptySearch } from '@/lib/search';
import { WISHLIST_MAX } from '@/lib/constants';
import { enquirySchema, firstError, listingId, pageSchema, savedIds, saveSpaceSchema, searchSchema } from '@/lib/validation';
import { addToWishlist, removeFromWishlist, wishlistIds } from '@/lib/wishlist';

const failedPage: ListingPage = { items: [], total: 0, failed: true };

export async function findListings(search: unknown, offset: unknown, limit: unknown): Promise<ListingPage> {
  const page = pageSchema.safeParse({ offset, limit });
  if (!page.success) return failedPage;
  try { return await searchListings(searchSchema.safeParse(search).data ?? emptySearch, page.data.offset, page.data.limit); } catch (error) {
    console.error('Listing search failed', error);
    return failedPage;
  }
}

export async function findSaved(ids: unknown): Promise<ListingPage> {
  const parsed = savedIds.safeParse(ids);
  if (!parsed.success) return failedPage;
  try { return await listingsByIds(parsed.data); } catch (error) {
    console.error('Saved listings failed', error);
    return failedPage;
  }
}

/** Moves spaces saved before signing in to the account, and returns the whole wishlist. */
export async function mergeWishlist(ids: unknown): Promise<{ ok: true; ids: number[] } | { ok: false }> {
  const user = await currentUser(), parsed = savedIds.safeParse(ids);
  if (!user || !parsed.success) return { ok: false };
  try {
    await addToWishlist(user.email, parsed.data);
    return { ok: true, ids: await wishlistIds(user.email) };
  } catch (error) {
    console.error('Wishlist could not be loaded', error);
    return { ok: false };
  }
}

/** Adds one space to the signed-in person's wishlist, or removes it. */
export async function saveSpace(id: unknown, on: unknown): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Your session has ended. Log in again to change your wishlist.' };
  const parsed = saveSpaceSchema.safeParse({ id, on });
  if (!parsed.success) return { ok: false, error: 'Invalid request' };
  try {
    if (!parsed.data.on) { await removeFromWishlist(user.email, parsed.data.id); return { ok: true }; }
    await addToWishlist(user.email, [parsed.data.id]);
    const saved = await wishlistIds(user.email);
    if (saved.includes(parsed.data.id)) return { ok: true };
    return { ok: false, error: saved.length >= WISHLIST_MAX ? `Your wishlist is full (${WISHLIST_MAX} spaces). Remove one first.` : 'This space is no longer listed.' };
  } catch (error) {
    console.error('Wishlist could not be saved', error);
    return { ok: false, error: 'We could not update your wishlist. Please try again.' };
  }
}

/** Called when a logged-in person opens WhatsApp from a listing, so the admin sees it in the dashboard. */
export async function noteWhatsapp(id: unknown): Promise<void> {
  const user = await currentUser(), parsed = listingId.safeParse(id);
  if (!user || !parsed.success) return;
  try { await recordWhatsapp(parsed.data, user); } catch (error) { console.error('WhatsApp enquiry could not be noted', error); }
}

/** Only for people who are logged in. */
export async function sendEnquiry(input: unknown): Promise<ActionResult> {
  const user = await currentUser();
  if (!user) return { ok: false, error: 'Log in to send an enquiry.' };
  const parsed = enquirySchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstError(parsed.error) };
  try {
    const result = await createEnquiry(parsed.data, user.email);
    if (result === 'limited') return { ok: false, error: 'Too many messages from your account. Please try again in an hour.' };
    if (result === 'no-listing') return { ok: false, error: 'This space is no longer listed.' };
    return { ok: true };
  } catch (error) {
    console.error('Enquiry failed', error);
    return { ok: false, error: 'We could not send your message. Please try again.' };
  }
}
