import type { Metadata } from 'next';
import { JsonLd } from '@/components/json-ld';
import { LIST_SIZE } from '@/lib/constants';
import { absolute, areaHref, findArea, pageMeta } from '@/lib/seo';
import { searchSchema } from '@/lib/validation';
import { firstListings } from '../first-listings';
import { Spaces } from './spaces';

type Props = { searchParams: Promise<Record<string, unknown>> };
const areaOf = async ({ searchParams }: Props) => findArea(searchSchema.parse({ ...(await searchParams) }).location);

// Each neighbourhood is a page of its own for search engines. Other filters point back to it, so they do not count as duplicates.
export async function generateMetadata(props: Props): Promise<Metadata> {
  const area = await areaOf(props);
  return area
    ? pageMeta(`Rooms & Bed Spaces in ${area}, Dubai`, `Compare sample rooms, bed spaces, studios and apartments in ${area}, Dubai. See prices, bills, deposits and facilities on ROOMLY.`, areaHref(area))
    : pageMeta('All Rooms, Bed Spaces & Studios in Dubai', 'Browse every sample room, bed space, studio and apartment on ROOMLY. Filter by Dubai neighbourhood, budget, bills and move-in date.', '/spaces');
}

export default async function SpacesPage(props: Props) {
  const area = await areaOf(props);
  const trail = [['Home', '/'], ['Spaces', '/spaces'], ...(area ? [[area, areaHref(area)]] : [])];
  return <>
    <JsonLd data={{ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(path) })) }} />
    <Spaces {...firstListings(await props.searchParams, LIST_SIZE)} />
  </>;
}
