import type { CSSProperties } from 'react';
import { areas, types } from './constants.ts';
import type { Enquiry, Listing } from './types.ts';

const number = new Intl.NumberFormat('en-AE', { maximumFractionDigits: 0 });
export const money = (n: number) => number.format(n);
export const perPeriod = (p: Pick<Listing, 'period'>) => (p.period === 'Weekly' ? 'week' : 'month');

const dateTime = new Intl.DateTimeFormat('en-AE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Dubai' });
export const formatDate = (iso: string) => dateTime.format(new Date(iso));

/** The photo in the size that is needed, so phones do not download the full one. Cloudinary makes the sizes. */
export const imageSrc = (url: string, width: number) => url.replace('/image/upload/roomly/', `/image/upload/c_limit,w_${width},q_auto/roomly/`);
/** For CSS backgrounds that use var(--photo). */
export const photoStyle = (url: string | undefined, width: number) => (url ? { '--photo': `url(${JSON.stringify(imageSrc(url, width))})` } as CSSProperties : undefined);

/** The login page, and back to the property afterwards. */
export const loginHref = (p: Pick<Listing, 'id' | 'title'>) => `/login?next=${encodeURIComponent(listingHref(p))}`;

/** "Ready now" only counts while nobody has booked the space. */
export const availability = (p: Pick<Listing, 'status' | 'ready'>) => (p.status !== 'Available' ? p.status : p.ready ? 'Ready now' : 'Coming soon');

/** Address of a property's own page: the number finds it, the words are for people and search engines. */
export function listingHref(p: Pick<Listing, 'id' | 'title'>) {
  const words = p.title.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f'’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `/spaces/${p.id}${words && `-${words}`}`;
}
/** The property number in such an address, or undefined. */
export const listingId = (slug: string) => Number(/^([1-9]\d{0,8})(?:-|$)/.exec(slug)?.[1]) || undefined;

export function moveInCost(p: Pick<Listing, 'price' | 'deposit' | 'bills'>) {
  const fee = Math.round(p.price * 0.05);
  return { fee, utility: p.bills ? 0 : 250, total: p.price + p.deposit + fee };
}

export function whatsappUrl(p: Pick<Listing, 'id' | 'title' | 'area'>) {
  const message = `Hi ROOMLY, I’m interested in ${p.title} (listing #${p.id}) in ${p.area}, Dubai. Please share more details.`;
  return `https://wa.me/971543962660?text=${encodeURIComponent(message)}`;
}

export function parseSmartSearch(input: string) {
  const text = input.toLowerCase();
  const budget = text.match(/(?:under|below|max(?:imum)?)\s*(?:aed\s*)?(\d[\d,]*)/);
  return {
    location: areas.find(a => text.includes(a.toLowerCase())) ?? '',
    type: types.find(t => text.includes(t.toLowerCase())) ?? ('' as const),
    budget: budget ? budget[1].replace(/,/g, '') : '',
  };
}

const csvColumns = ['id', 'createdAt', 'status', 'kind', 'name', 'email', 'accountEmail', 'phone', 'listingId', 'propertyTitle', 'area', 'message'] as const;
// A leading = + - @ tab or CR would run as a formula in Excel, so it gets a quote prefix.
const csvCell = (v: unknown) => `"${String(v ?? '').replace(/^(?=[=+\-@\t\r])/, "'").replace(/"/g, '""')}"`;
export const enquiriesCsv = (rows: Enquiry[]) =>
  [csvColumns.join(','), ...rows.map(r => csvColumns.map(c => csvCell(r[c])).join(','))].join('\r\n');
