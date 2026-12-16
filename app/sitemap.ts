import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { listingHref } from '@/lib/format';
import { listedAreas, listedPages } from '@/lib/listings';
import { absolute, areaHref, findArea } from '@/lib/seo';

/** The home page, the full list, each neighbourhood that has spaces, and each property. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const [found, properties] = await Promise.all([listedAreas(), listedPages()]); // on a database error search engines keep the last copy
  return [
    { url: absolute('/') }, { url: absolute('/spaces') },
    ...found.filter(a => findArea(a.area)).map(a => ({ url: absolute(areaHref(a.area)), lastModified: a.updatedAt })),
    ...properties.map(p => ({ url: absolute(listingHref(p)), lastModified: p.updatedAt })),
  ];
}
