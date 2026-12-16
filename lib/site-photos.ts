import { db } from './db.ts';

export type SitePhotos = Partial<Record<'hero' | 'deira' | 'business-bay' | 'marina' | 'list-property', string>>;

/** The photos of the home page, from the site_photos table. The page also works without them. */
export async function sitePhotos(): Promise<SitePhotos> {
  try {
    const rows = await db()<{ name: string; url: string }[]>`SELECT name, url FROM site_photos`;
    return Object.fromEntries(rows.map(r => [r.name, r.url]));
  } catch (error) {
    console.error('Site photos failed', error);
    return {};
  }
}
