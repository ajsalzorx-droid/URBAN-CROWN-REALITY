// Server-side validation. Everything a browser sends goes through one of these first.
import { z } from 'zod';
import { areas, categories, facilities, listingStatuses, periods, quickFilters, sorts, statuses, types, WISHLIST_MAX } from './constants.ts';
import type { Search } from './search.ts';

const text = (label: string, max: number) =>
  // PostgreSQL text cannot hold NUL bytes.
  z.string().trim().min(1, `${label} is required`).max(max, `${label} must be at most ${max} characters`)
    .refine(v => !v.includes('\0'), `${label} contains an invalid character`);
const MAX_INT = 2_147_483_647;

export const listingId = z.coerce.number().int().positive().max(MAX_INT);

export const searchSchema: z.ZodType<Search> = z.object({
  location: z.string().trim().max(60).refine(v => !v.includes('\0')).catch(''),
  category: z.enum(['', ...categories]).catch(''),
  type: z.enum(['', ...types]).catch(''),
  budget: z.string().regex(/^\d{1,8}$/).catch(''),
  quick: z.enum(quickFilters).catch('all'),
  sort: z.enum(sorts).catch('recommended'),
  // '' shows each listing in its own period; otherwise prices are converted.
  period: z.enum(['', ...periods]).catch(''),
});

export const pageSchema = z.object({
  offset: z.number().int().min(0).max(1_000_000),
  limit: z.number().int().min(1).max(100),
});
export const savedIds = z.array(z.number().int().positive().max(MAX_INT)).max(WISHLIST_MAX);
export const saveSpaceSchema = z.object({ id: z.number().int().positive().max(MAX_INT), on: z.boolean() });

const tablePage = z.coerce.number().int().min(1).max(1_000_000).catch(1);
const tableQuery = z.string().trim().max(100).refine(v => !v.includes('\0')).catch('');
export const enquiryFilterSchema = z.object({
  q: tableQuery, page: tablePage, status: z.enum(['all', ...statuses]).catch('all'), kind: z.enum(['all', 'enquiry', 'viewing', 'whatsapp']).catch('all'),
});
export const listingFilterSchema = z.object({ q: tableQuery, page: tablePage, area: z.enum(['all', ...areas]).catch('all') });
export type EnquiryFilter = z.infer<typeof enquiryFilterSchema>;
export type ListingFilter = z.infer<typeof listingFilterSchema>;

/** Where to go after login: only a property's own page, never an address from outside. */
export const afterLogin = z.string().regex(/^\/spaces\/\d+[a-z0-9-]*$/).catch('/');

export const enquirySchema = z.object({
  listingId: listingId.nullable(),
  kind: z.enum(['enquiry', 'viewing']),
  name: text('Name', 100),
  email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email address').max(254)), // for the reply; the login is stored too
  phone: z.string().trim().regex(/^$|^\+?[\d\s()-]{6,25}$/, 'Enter a valid phone number'),
  message: text('Message', 2000),
});

export const statusSchema = z.object({ id: z.uuid(), status: z.enum(statuses) });

export const enquiryId = z.uuid();
export const listingStatusSchema = z.object({ id: listingId, status: z.enum(listingStatuses) });

const amount = (label: string, min: number) =>
  z.coerce.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`).max(10_000_000, `${label} is too large`);

export const listingSchema = z.object({
  title: text('Title', 120),
  area: z.enum(areas, { error: 'Choose an area' }),
  type: z.enum(types, { error: 'Choose a property type' }),
  category: z.enum(categories, { error: 'Choose who the space is for' }),
  price: amount('Price', 1),
  period: z.enum(periods, { error: 'Choose a payment period' }),
  deposit: amount('Deposit', 0),
  available: amount('Available spaces', 0),
  status: z.enum(listingStatuses, { error: 'Choose a status' }),
  description: text('Description', 2000),
  facilities: z.array(z.enum(facilities)).max(facilities.length),
  imageUrl: z.string().max(500),
  bills: z.boolean(), metro: z.boolean(), ready: z.boolean(), verified: z.boolean(), featured: z.boolean(),
});
export type ListingInput = z.infer<typeof listingSchema>;

export function listingFromForm(form: FormData) {
  return listingSchema.safeParse({
    ...Object.fromEntries(['title', 'area', 'type', 'category', 'price', 'period', 'deposit', 'available', 'status', 'description'].map(k => [k, form.get(k) ?? ''])),
    imageUrl: form.get('imageUrl') ?? '',
    facilities: form.getAll('facilities'),
    ...Object.fromEntries(['bills', 'metro', 'ready', 'verified', 'featured'].map(k => [k, form.get(k) === 'on'])),
  });
}
export const firstError = (error: z.ZodError) => error.issues[0]?.message ?? 'Check the details and try again';
