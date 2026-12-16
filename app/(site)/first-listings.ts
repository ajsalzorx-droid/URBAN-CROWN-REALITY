import { searchListings } from '@/lib/listings';
import type { ListingPage } from '@/lib/types';
import { searchSchema } from '@/lib/validation';

/** Reads the search from the address and starts loading the first cards. */
export function firstListings(params: Record<string, unknown>, size: number) {
  const search = searchSchema.parse({ ...params });
  // Not awaited: the page streams straight away and the shimmer shows until this resolves.
  const listings = searchListings(search, 0, size).catch((error): ListingPage => {
    console.error('Listing search failed', error);
    return { items: [], total: 0, failed: true };
  });
  return { initialSearch: search, initialListings: listings };
}
