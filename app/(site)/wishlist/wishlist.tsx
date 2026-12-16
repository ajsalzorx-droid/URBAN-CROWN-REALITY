'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { findSaved } from '@/app/actions';
import { scrollToTarget } from '@/components/smooth-scroll';
import { Pagination } from '@/components/table';
import { PAGE_SIZE } from '@/lib/constants';
import { paginate, tableHref } from '@/lib/pagination';
import { searchHref } from '@/lib/search';
import type { Listing } from '@/lib/types';
import { Card, ShimmerCards } from '../cards';
import { Frame, useSite } from '../frame';
import { useUser } from '../user';

export function Wishlist() {
  const site = useSite(), router = useRouter();
  const { saved, ready, forget } = site, user = useUser();
  const [known, setKnown] = useState<Record<number, Listing>>({}); // loaded so far, so going back is instant
  const [cardsFailed, setFailed] = useState(false);
  const failed = cardsFailed || site.broken;

  const { page, pages, offset } = paginate(saved.length, Number.parseInt(useSearchParams()?.get('page') ?? '1', 10) || 1, PAGE_SIZE);
  const ids = saved.toReversed().slice(offset, offset + PAGE_SIZE); // last saved first
  const missing = ids.filter(id => !known[id]), missingKey = missing.join();

  useEffect(() => {
    if (!ready || failed || !missingKey) return;
    const wanted = missingKey.split(',').map(Number);
    let current = true;
    findSaved(wanted).catch(() => null).then(result => {
      if (!current) return;
      if (!result || result.failed) return setFailed(true);
      setKnown(k => ({ ...k, ...Object.fromEntries(result.items.map(p => [p.id, p])) }));
      // Forget saved spaces that are no longer listed, so the count stays right.
      const gone = wanted.filter(id => !result.items.some(p => p.id === id));
      if (gone.length) forget(gone);
    });
    return () => { current = false; };
  }, [ready, missingKey, failed, saved]);

  const loading = !failed && (!ready || missing.length > 0);
  const shown = ids.flatMap(id => known[id] ?? []);
  // Next.js keeps useSearchParams in step with pushState, so this needs no request to the server.
  const openPage = (href: string) => { window.history.pushState(null, '', href); scrollToTarget('#wishlist'); };
  return <Frame site={site} page="wishlist" onSmart={found => router.push(searchHref('/spaces', found))}>
    <main id="wishlist"><section className="listings-section section-pad wishlist-page">
      <div className="section-head listing-head"><div><div className="eyebrow"><i></i> SAVED FOR LATER</div><h1 className="wishlist-title">Your wishlist</h1><p className="section-sub">The spaces you loved, all in one place. {user ? 'They are saved in your account, so you see them on every device.' : <>They are saved in this browser. <Link href="/login">Log in</Link> to keep them in your account.</>}</p></div>
        <Link href="/spaces" className="text-link">Explore more spaces <span>↗</span></Link></div>
      <div className="results-meta"><span role="status">{loading ? 'Loading your spaces…' : failed ? '' : `${saved.length} saved ${saved.length === 1 ? 'space' : 'spaces'}${pages > 1 ? ` · Page ${page} of ${pages}` : ''}`}</span><span className="demo-label">SAMPLE LISTINGS · AED</span></div>
      {shown.length > 0 && <h2 className="sr-only">Saved spaces</h2>}
      <div className="property-grid">{loading ? <ShimmerCards count={ids.length || 3} /> : shown.map((p, i) => <Card key={p.id} p={p} index={i} saved={saved} compared={site.compared.map(c => c.id)} onSave={site.toggleSave} onDelete={site.toggleSave} onCompare={site.toggleCompare} onOpen={listing => site.setModal({ kind: 'details', p: listing })} />)}</div>
      {!failed && <Pagination page={page} pages={pages} href={n => tableHref('/wishlist', { page: n })} open={openPage} />}
      {failed && <div className="empty-state"><span>⌂</span><h2>We could not load your wishlist</h2><p>Please check your connection and try again.</p><button className="outline-btn" onClick={() => { setFailed(false); if (site.broken) site.reload(); }}>Try again</button></div>}
      {ready && !saved.length && <div className="empty-state"><span>♡</span><h2>Your saved spaces will live here</h2><p>Tap the heart on any home to keep it close.</p><Link className="outline-btn" href="/spaces">Explore spaces</Link></div>}
    </section></main>
  </Frame>;
}
