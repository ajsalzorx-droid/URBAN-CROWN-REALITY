'use client';
// The searchable list of spaces: 4 cards on the home page, the full list on /spaces.
import { Suspense, use, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { findListings } from '@/app/actions';
import { scrollToTarget } from '@/components/smooth-scroll';
import { areas, LIST_SIZE, types } from '@/lib/constants';
import type { parseSmartSearch } from '@/lib/format';
import { emptySearch, readSearch, searchHref, type Search } from '@/lib/search';
import type { ListingPage } from '@/lib/types';
import { Cards, ShimmerCards } from './cards';
import type { Site } from './frame';

type Loaded = { key: number; page: Promise<ListingPage>; limit: number };
type Bar = { location: string; category: string; budget: string; type: string };
const barOf = (s: Search): Bar => ({ location: s.location, category: s.category, budget: s.budget, type: s.type });
const failed: ListingPage = { items: [], total: 0, failed: true };
const scrollToListings = () => scrollToTarget('#explore');

export function useListings(initialSearch: Search, initialListings: Promise<ListingPage>, size: number) {
  const [search, setSearch] = useState(initialSearch);
  const [draft, setDraft] = useState<Bar>(() => barOf(initialSearch)); // what is typed but not searched yet
  const [pages, setPages] = useState<Loaded[]>([{ key: 0, page: initialListings, limit: size }]);
  const nextKey = useRef(1), budgetTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const loaded = pages.reduce((sum, p) => sum + p.limit, 0);
  useEffect(() => {
    // After the Back button Next.js shows the page as first loaded. Use the filters that are in the address.
    const fromAddress = readSearch(location.search);
    if (searchHref('', fromAddress) !== searchHref('', initialSearch)) run(fromAddress);
    return () => clearTimeout(budgetTimer.current);
  }, []); // only when the page opens

  const fetchPage = (s: Search, offset: number, limit: number): Loaded =>
    ({ key: nextKey.current++, limit, page: findListings(s, offset, limit).catch(() => failed) });
  function run(next: Search) {
    clearTimeout(budgetTimer.current);
    setSearch(next); setDraft(barOf(next));
    setPages([fetchPage(next, 0, size)]);
    history.replaceState(null, '', searchHref(location.pathname, next) + location.hash);
  }
  const change = (part: Partial<Bar>) => run({ ...search, ...part } as Search);
  const edit = (part: Partial<Bar>) => setDraft(d => ({ ...d, ...part }));
  const commitLocation = () => { if (draft.location.trim() !== search.location) change({ ...draft, location: draft.location.trim() }); };
  function jump(part: Partial<Bar>) { change({ ...draft, location: draft.location.trim(), ...part }); scrollToListings(); }
  const onEnter = (e: KeyboardEvent) => { if (e.key === 'Enter') jump({}); };
  function typeBudget(budget: string) {
    edit({ budget });
    clearTimeout(budgetTimer.current);
    budgetTimer.current = setTimeout(() => change({ budget }), 350);
  }
  const reset = () => run(emptySearch);
  const showMore = () => { const next = fetchPage(search, loaded, LIST_SIZE); setPages(p => [...p, next]); };
  const showLess = () => { setPages(p => p.slice(0, 1)); scrollToListings(); };
  const smartSearch = (site: Site) => (found: ReturnType<typeof parseSmartSearch>) => { site.setModal(null); run({ ...emptySearch, ...found }); scrollToListings(); };
  return { search, draft, pages, loaded, run, change, edit, commitLocation, jump, onEnter, typeBudget, reset, showMore, showLess, smartSearch };
}

function ResultCount({ page, area }: { page: Promise<ListingPage>; area?: string }) {
  const { total } = use(page), word = total === 1 ? 'space' : 'spaces';
  return `${total} sample ${word}${area ? ` in ${area}` : ''} found`;
}

function EmptyState({ page, onReset }: { page: Promise<ListingPage>; onReset: () => void }) {
  const result = use(page);
  if (result.items.length) return null;
  const [title, copy] = result.failed ? ['We could not load the spaces', 'Please check your connection and try again.']
    : ['No spaces found just yet', 'Try a wider budget or a nearby neighbourhood.'];
  return <div className="empty-state" id="emptyState"><span>⌂</span><h3>{title}</h3><p>{copy}</p><button className="outline-btn" id="emptyReset" onClick={onReset}>{result.failed ? 'Try again' : 'Clear your search'}</button></div>;
}

function ViewMoreLink({ page, href }: { page: Promise<ListingPage>; href: string }) {
  const { items, total } = use(page);
  return total > items.length ? <Link className="outline-btn" id="viewMore" href={href}>View more <span>→</span></Link> : null;
}

function MoreOrLess({ page, loaded, expanded, onMore, onLess }: { page: Promise<ListingPage>; loaded: number; expanded: boolean; onMore: () => void; onLess: () => void }) {
  const { total } = use(page);
  if (!total) return null;
  return <>
    <p className="showing" role="status">Showing {Math.min(loaded, total)} of {total}</p>
    {total > loaded && <button className="outline-btn" id="viewMore" onClick={onMore}>View more <span>↓</span></button>}
    {expanded && <button className="outline-btn" id="showLess" onClick={onLess}>Show less <span>↑</span></button>}
  </>;
}

export function ListingsSection({ list, site, preview = false }: { list: ReturnType<typeof useListings>; site: Site; preview?: boolean }) {
  const { search, draft, pages, loaded, run, change, typeBudget, reset, showMore, showLess } = list;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const area = areas.find(a => a.toLowerCase() === search.location.toLowerCase());
  const filterCount = [search.location, search.category, search.budget, search.type, search.quick !== 'all'].filter(Boolean).length;
  const chip = (quick: Search['quick']) => `chip ${search.quick === quick ? 'selected' : ''}`;
  const allHref = searchHref('/spaces', search); // keeps the filters chosen on the home page

  return (
<section className="listings-section section-pad four-cards" id="explore" aria-labelledby="listingTitle"><div className="section-head listing-head"><div><div className="eyebrow"><i></i> GOOD PLACES, GOOD PRICES</div>
{preview ? <h2 id="listingTitle">{area ? `Spaces in ${area}` : 'Find your kind of home.'}</h2> : <h1 className="wishlist-title" id="listingTitle">{area ? `Rooms and bed spaces in ${area}` : 'Rooms, bed spaces and studios in Dubai'}</h1>}
<p className="section-sub">Thoughtful spaces across the city, for wherever life takes you.</p></div>
{preview && <Link id="viewAll" href={allHref} className="text-link">View all spaces <span>↗</span></Link>}
</div><div className="chips" id="quickFilters">
<button className={chip('all')} onClick={() => run({ ...search, quick: 'all' })}>✦ For you</button>
<button className={chip('metro')} onClick={() => run({ ...search, quick: 'metro' })}>⌁ Near metro</button>
<button className={chip('bills')} onClick={() => run({ ...search, quick: 'bills' })}>♧ Bills included</button>
<button className={chip('nodeposit')} onClick={() => run({ ...search, quick: 'nodeposit' })}>◇ No deposit</button>
<button className={chip('ready')} onClick={() => run({ ...search, quick: 'ready' })}>◷ Ready to move</button>
<button className={chip('verified')} onClick={() => run({ ...search, quick: 'verified' })}>✓ Verified</button>
<button className="chip filter-button" id="filterToggle" onClick={() => setFiltersOpen(true)}>☷ Filters <span className="filter-count">{filterCount ? ` (${filterCount})` : ''}</span></button>
<label className="sort-control">Sort by <select id="sort" value={search.sort} onChange={e => run({ ...search, sort: e.target.value as Search['sort'] })}><option value="recommended">Recommended</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="newest">Recently added</option></select></label>
</div>
<button id="filterScrim" className={`filter-scrim ${filtersOpen ? 'open' : ''}`} onClick={() => setFiltersOpen(false)} aria-label="Close filters"></button>
<div className={`filter-panel ${filtersOpen ? 'open' : ''}`} id="filterPanel"><div className="filter-sheet-head"><span>Refine your search</span>
<button id="closeFilters" onClick={() => setFiltersOpen(false)} aria-label="Close filters">×</button>
</div>
<label>Area<select id="filterLocation" value={area ?? ''} onChange={e => change({ location: e.target.value })}><option value="">All Dubai areas</option>{areas.map(a => <option key={a}>{a}</option>)}</select></label>
<label>Property type<select id="filterType" value={search.type} onChange={e => change({ type: e.target.value })}><option value="">Any type</option>{types.map(t => <option key={t}>{t}</option>)}</select></label>
<label>Max asking price<div className="budget-input"><b>AED</b><input id="filterBudget" value={draft.budget} onChange={e => typeBudget(e.target.value)} type="number" placeholder="No limit" /></div>
</label>
<label>Payment period<select id="period" value={search.period || 'Monthly'} onChange={e => run({ ...search, period: e.target.value as Search['period'] })}><option value="Monthly">Monthly</option><option value="Weekly">Weekly</option></select></label>
<label>Move-in<select id="moveIn" value={search.quick === 'ready' ? 'ready' : ''} onChange={e => run({ ...search, quick: e.target.value ? 'ready' : 'all' })}><option value="">Any time</option><option value="ready">Ready now</option></select></label>
<button id="clearFilters" onClick={reset}>Clear filters</button>
<button id="applyFilters" onClick={() => { setFiltersOpen(false); scrollToListings(); }} className="filter-apply">Show matching spaces</button>
</div><div className="results-meta"><span id="resultCount"><Suspense key={pages[0].key} fallback="Showing homes…"><ResultCount page={pages[0].page} area={area} /></Suspense></span><span className="demo-label">SAMPLE LISTINGS · AED / MONTH</span></div>
{!preview && <h2 className="sr-only">Matching spaces</h2>}
<div className="property-grid" id="propertyGrid">{pages.map(({ key, page, limit }) => <Suspense key={key} fallback={<ShimmerCards count={Math.min(limit, 12)} />}><Cards page={page} saved={site.saved} compared={site.compared.map(p => p.id)} onSave={site.toggleSave} onCompare={site.toggleCompare} onOpen={p => site.setModal({ kind: 'details', p })} /></Suspense>)}</div>
<Suspense key={`empty-${pages[0].key}`}><EmptyState page={pages[0].page} onReset={reset} /></Suspense><div className="load-more-wrap"><Suspense key={pages[0].key}>{preview ? <ViewMoreLink page={pages[0].page} href={allHref} /> : <MoreOrLess page={pages[0].page} loaded={loaded} expanded={pages.length > 1} onMore={showMore} onLess={showLess} />}</Suspense></div>
</section>
  );
}
