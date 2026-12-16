import type { Metadata } from 'next';
import { JsonLd } from '@/components/json-ld';
import { HERO_WIDTH, HOME_SIZE } from '@/lib/constants';
import { absolute, pageMeta } from '@/lib/seo';
import { preload } from 'react-dom';
import { imageSrc } from '@/lib/format';
import { sitePhotos } from '@/lib/site-photos';
import { firstListings } from './first-listings';
import { Home } from './home';

export const generateMetadata = (): Metadata => pageMeta('Rooms, Bed Spaces & Studios in Dubai',
  'Explore sample rooms, bed spaces, studios and apartments across 24 Dubai neighbourhoods. Filter by area, budget and property type with ROOMLY.', '/');

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, unknown>> }) {
  const url = absolute('/'), list = firstListings(await searchParams, HOME_SIZE), photos = await sitePhotos();
  if (photos.hero) preload(imageSrc(photos.hero, HERO_WIDTH), { as: 'image', fetchPriority: 'high' });
  return <>
    <JsonLd data={{ '@context': 'https://schema.org', '@graph': [
      { '@type': 'Organization', '@id': `${url}#organization`, name: 'ROOMLY', url, logo: absolute('/icons/icon-512.png') },
      { '@type': 'WebSite', '@id': `${url}#website`, name: 'ROOMLY', url, inLanguage: 'en', publisher: { '@id': `${url}#organization` } },
    ] }} />
    <Home {...list} photos={photos} />
  </>;
}
