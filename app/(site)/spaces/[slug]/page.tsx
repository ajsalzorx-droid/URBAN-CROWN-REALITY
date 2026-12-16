import { cache } from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { JsonLd } from '@/components/json-ld';
import { imageSrc, listingHref, listingId, money, perPeriod } from '@/lib/format';
import { listingsByIds, similarListings } from '@/lib/listings';
import { absolute, areaHref, pageMeta } from '@/lib/seo';
import type { Listing } from '@/lib/types';
import { Property } from './property';

type Props = { params: Promise<{ slug: string }> };
// Cached for one request, because the page and its metadata both need the listing.
const load = cache(async (slug: string): Promise<Listing | undefined> => {
  const id = listingId(slug);
  return id ? (await listingsByIds([id])).items[0] : undefined;
});
const shorten = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 1).replace(/\s+\S*$/, '')}…`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await load((await params).slug);
  if (!p) return { title: 'Space not found' };
  const rent = `AED ${money(p.price)}/${perPeriod(p)}`;
  const place = p.title.toLowerCase().includes(p.area.toLowerCase()) ? p.title : `${p.title} in ${p.area}`;
  return pageMeta(`${place}, ${rent}`,
    shorten(`Sample ${p.type} in ${p.area}, Dubai for ${rent}, ${p.bills ? 'bills included' : 'bills extra'}. ${p.description}`.replace(/\s+/g, ' '), 158),
    listingHref(p), p.imageUrl ? { url: imageSrc(p.imageUrl, 1200), alt: `${p.type} in ${p.area}, Dubai` } : undefined);
}

export default async function PropertyPage({ params }: Props) {
  const { slug } = await params, p = await load(slug);
  if (!p) notFound();
  // One address per property: an old title or a short link moves to the current address.
  if (`/spaces/${slug}` !== listingHref(p)) permanentRedirect(listingHref(p));
  const similar = await similarListings(p, 4).catch((error): Listing[] => { console.error('Similar listings failed', error); return []; });
  const trail = [['Home', '/'], ['Spaces', '/spaces'], [p.area, areaHref(p.area)], [p.title, listingHref(p)]];
  return <>
    <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(path) })) }} />
    <Property key={p.id} p={p} similar={similar} />
  </>;
}
