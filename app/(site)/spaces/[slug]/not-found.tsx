'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { searchHref } from '@/lib/search';
import { Frame, useSite } from '../../frame';

export default function PropertyNotFound() {
  const site = useSite(), router = useRouter();
  return <Frame site={site} page="spaces" onSmart={found => router.push(searchHref('/spaces', found))}>
    <main className="listings-section section-pad wishlist-page"><div className="empty-state"><span>⌂</span><h1 className="wishlist-title">This space is no longer listed</h1><p>It may have been taken. There are more places to explore.</p><Link className="outline-btn" href="/spaces">Explore spaces</Link></div></main>
  </Frame>;
}
