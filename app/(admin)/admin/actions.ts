'use server';
// Admin server actions. proxy.ts is only the first gate: an action can be called from any URL,
// so each one checks the login itself. Open pages reload through the database's change events.
import { currentAdmin } from '@/lib/auth';
import { deleteEnquiry, matchingEnquiries, setEnquiryStatus } from '@/lib/enquiries';
import { enquiriesCsv } from '@/lib/format';
import { createListing, deleteListing, listingImage, setListingStatus, updateListing } from '@/lib/listings';
import { isOurImage, removeImage } from '@/lib/storage';
import type { ActionResult } from '@/lib/types';
import { enquiryFilterSchema, enquiryId, firstError, listingFromForm, listingId, listingStatusSchema, statusSchema } from '@/lib/validation';

const fail = (error: string): ActionResult => ({ ok: false, error });
const signedOut = fail('Your session has ended. Sign in again.');

async function attempt(work: () => Promise<ActionResult>): Promise<ActionResult> {
  try { return await work(); } catch (error) {
    console.error('Admin action failed', error);
    return fail('Something went wrong. Please try again.');
  }
}

export async function updateEnquiryStatus(id: unknown, status: unknown): Promise<ActionResult> {
  if (!(await currentAdmin())) return signedOut;
  const parsed = statusSchema.safeParse({ id, status });
  if (!parsed.success) return fail('Choose a valid status');
  return attempt(async () => {
    if (!(await setEnquiryStatus(parsed.data.id, parsed.data.status))) return fail('This enquiry no longer exists');
    return { ok: true };
  });
}

export async function removeEnquiry(id: unknown): Promise<ActionResult> {
  if (!(await currentAdmin())) return signedOut;
  const target = enquiryId.safeParse(id);
  if (!target.success) return fail('Invalid request');
  return attempt(async () => (await deleteEnquiry(target.data) ? { ok: true } : fail('This enquiry no longer exists')));
}

/** Exports every enquiry that matches the filters, not only the page on screen. */
export async function exportEnquiries(filter: unknown): Promise<{ ok: true; csv: string } | { ok: false; error: string }> {
  if (!(await currentAdmin())) return { ok: false, error: 'Your session has ended. Sign in again.' };
  const parsed = enquiryFilterSchema.safeParse(filter);
  if (!parsed.success) return { ok: false, error: 'Invalid request' };
  try {
    const rows = await matchingEnquiries(parsed.data);
    return rows.length ? { ok: true, csv: enquiriesCsv(rows) } : { ok: false, error: 'No enquiries to export' };
  } catch (error) {
    console.error('Export failed', error);
    return { ok: false, error: 'Something went wrong. Please try again.' };
  }
}

/** id === null adds a listing; a number updates that one. */
export async function saveListing(id: unknown, form: FormData): Promise<ActionResult> {
  const admin = await currentAdmin();
  if (!admin) return signedOut;
  const target = listingId.nullable().safeParse(id === null ? null : Number(id));
  if (!target.success || !(form instanceof FormData)) return fail('Invalid request');
  const parsed = listingFromForm(form);
  if (!parsed.success) return fail(firstError(parsed.error));
  const listing = parsed.data;
  return attempt(async () => {
    const before = target.data === null ? null : await listingImage(target.data);
    if (before === undefined) return fail('This property no longer exists');
    const imageChanged = listing.imageUrl !== (before?.imageUrl ?? '');
    if (listing.imageUrl && imageChanged && !isOurImage(listing.imageUrl)) return fail('Upload the image again');
    if (target.data === null) await createListing(listing, admin.email);
    else if (!(await updateListing(target.data, listing))) return fail('This property no longer exists');
    if (imageChanged) await removeImage(before?.imageUrl);
    return { ok: true };
  });
}

export async function updateListingStatus(id: unknown, status: unknown): Promise<ActionResult> {
  if (!(await currentAdmin())) return signedOut;
  const parsed = listingStatusSchema.safeParse({ id, status });
  if (!parsed.success) return fail('Choose a valid status');
  return attempt(async () => (await setListingStatus(parsed.data.id, parsed.data.status) ? { ok: true } : fail('This property no longer exists')));
}

export async function removeListing(id: unknown): Promise<ActionResult> {
  if (!(await currentAdmin())) return signedOut;
  const target = listingId.safeParse(id);
  if (!target.success) return fail('Invalid request');
  return attempt(async () => {
    const before = await listingImage(target.data);
    if (!(await deleteListing(target.data))) return fail('This property no longer exists');
    await removeImage(before?.imageUrl);
    return { ok: true };
  });
}
