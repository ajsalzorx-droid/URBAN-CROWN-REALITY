'use client';
import { LIST_SIZE } from '@/lib/constants';
import type { Search } from '@/lib/search';
import type { ListingPage } from '@/lib/types';
import { Frame, useSite } from '../frame';
import { ListingsSection, useListings } from '../listings-section';

export function Spaces({ initialSearch, initialListings }: { initialSearch: Search; initialListings: Promise<ListingPage> }) {
  const site = useSite(), list = useListings(initialSearch, initialListings, LIST_SIZE);
  return <Frame site={site} page="spaces" onSmart={list.smartSearch(site)}><main><ListingsSection list={list} site={site} /></main></Frame>;
}
