'use client';
import { useEffect, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { areas, HERO_WIDTH, HOME_SIZE, types } from '@/lib/constants';
import { photoStyle } from '@/lib/format';
import { searchHref, type Search } from '@/lib/search';
import type { SitePhotos } from '@/lib/site-photos';
import type { ListingPage } from '@/lib/types';
import { Frame, useSite } from './frame';
import { ListingsSection, useListings } from './listings-section';
import { scrollIn, type Effect } from './scroll-in';

// What moves in while scrolling: selector, effect, delay between neighbours in ms.
const motion: [string, Effect, number][] = [
  ['.section-head', 'fade-up', 0], ['.category-card', 'zoom-in', 100],
  ['.location-intro', 'fade-right', 0], ['.location-card', 'fade-left', 150],
  ['.promise-heading', 'fade-right', 0], ['.promise-items article', 'fade-up', 100],
  ['.cta-content', 'fade-left', 0], ['.newsletter-section>*', 'fade-up', 100],
];

/** A real link, so search engines can follow it. On this page a normal click filters the list below instead. */
function JumpLink({ to, jump, className, style, children }: { to: Partial<Search>; jump: (part: Partial<Search>) => void; className: string; style?: CSSProperties; children: ReactNode }) {
  return <Link className={className} style={style} href={searchHref('/spaces', to)} prefetch={false} onNavigate={e => { e.preventDefault(); jump(to); }}>{children}</Link>;
}

export function Home({ initialSearch, initialListings, photos }: { initialSearch: Search; initialListings: Promise<ListingPage>; photos: SitePhotos }) {
  const site = useSite(), list = useListings(initialSearch, initialListings, HOME_SIZE);
  const { draft, edit, commitLocation, jump, onEnter } = list, { setModal, toast, listProperty } = site;
  useEffect(() => {
    for (const [selector, effect, step] of motion) document.querySelectorAll<HTMLElement>(selector).forEach((node, i) => scrollIn(node, effect, i * step));
  }, []);

  return <Frame site={site} onSmart={list.smartSearch(site)}>
<main id="home">
<section className="hero" aria-label="Find a space"><div className="hero-photo" style={photoStyle(photos.hero, HERO_WIDTH)}></div>
<div className="hero-shade"></div>
<div className="hero-copy"><div className="eyebrow light"><i></i> MADE FOR LIFE IN DUBAI</div>
<h1>Find your space.<br /><em>Live your way.</em></h1>
<p>Discover rooms, bed spaces and studios in Dubai that feel right, fit your budget, and get you where you need to go.</p><div className="hero-tags"><span>⌖ 24 Dubai neighbourhoods</span><span>✓ Verified when confirmed</span></div>
</div><div className="search-wrap"><div className="search-bar">
<label className="search-field location-field"><span>WHERE</span><input id="location" value={draft.location} onChange={e => edit({ location: e.target.value })} onBlur={commitLocation} onKeyDown={onEnter} placeholder="Area, neighbourhood…" list="locationsList" /><datalist id="locationsList">{areas.map(a => <option key={a} value={a} />)}</datalist></label>
<label className="search-field"><span>SPACE FOR</span><select id="category" value={draft.category} onChange={e => edit({ category: e.target.value })} onKeyDown={onEnter}><option value="">Anyone</option><option>Bachelor</option><option>Couple</option><option>Single</option><option>Family</option></select></label>
<label className="search-field"><span>YOUR BUDGET</span><div className="budget-input"><b>AED</b><input id="budget" value={draft.budget} onChange={e => edit({ budget: e.target.value })} onKeyDown={onEnter} type="number" min="0" placeholder="Any price" /></div>
</label>
<label className="search-field"><span>PROPERTY TYPE</span><select id="type" value={draft.type} onChange={e => edit({ type: e.target.value })} onKeyDown={onEnter}><option value="">Any type</option>{types.map(t => <option key={t}>{t}</option>)}</select></label>
<button className="search-btn" id="searchBtn" onClick={() => jump({})}><span>⌕</span> Find a space</button>
</div><div className="search-hint"><span>Try “private room in Deira under AED 1,500”</span>
<button id="smartSearch" onClick={() => setModal({ kind: 'smart' })}>✳ Try smart search</button>
</div></div>
<div className="hero-index">01 <span>—</span> FIND YOUR PLACE</div>
</section>
<section className="category-section section-pad" id="categories" aria-labelledby="categoriesTitle"><div className="section-head"><div><div className="eyebrow"><i></i> A PLACE FOR EVERY CHAPTER</div>
<h2 id="categoriesTitle">What brings you to Dubai?</h2></div>
<Link href="/spaces" className="text-link">Explore all stays <span>↗</span></Link></div>
<nav className="category-grid" aria-label="Spaces by household">
<JumpLink className="category-card" to={{ category: 'Single' }} jump={jump}><span className="cat-art art-single">◒</span><span><b>Just me</b><small>Spaces for singles</small></span><span className="cat-arrow">↗</span></JumpLink>
<JumpLink className="category-card" to={{ category: 'Bachelor' }} jump={jump}><span className="cat-art art-bachelor">▤</span><span><b>Shared living</b><small>Made for bachelors</small></span><span className="cat-arrow">↗</span></JumpLink>
<JumpLink className="category-card" to={{ category: 'Couple' }} jump={jump}><span className="cat-art art-couple">⌂</span><span><b>Together</b><small>Room for two</small></span><span className="cat-arrow">↗</span></JumpLink>
<JumpLink className="category-card" to={{ category: 'Family' }} jump={jump}><span className="cat-art art-family">⌂</span><span><b>For the family</b><small>Space to settle in</small></span><span className="cat-arrow">↗</span></JumpLink>
</nav></section>
<ListingsSection list={list} site={site} preview />
<section className="locations-section section-pad" id="locations" aria-labelledby="locationsTitle"><div className="location-intro"><div className="eyebrow light"><i></i> YOUR CITY, YOUR WAY</div>
<h2 id="locationsTitle">Find your corner<br />of <em>Dubai.</em></h2>
<p>From the old streets of Deira to the bright lights of the Marina, a neighbourhood for every kind of life.</p><Link className="location-link" href="/spaces">Explore all neighbourhoods <span>↗</span></Link></div>
<div className="location-cards">
<JumpLink className="location-card loc-deira" style={photoStyle(photos.deira, 800)} to={{ location: 'Deira' }} jump={jump}><span>OLD DUBAI</span><h3>Deira</h3><small>Rich in culture, easy on your wallet</small><i>↗</i></JumpLink>
<JumpLink className="location-card loc-bay" style={photoStyle(photos['business-bay'], 800)} to={{ location: 'Business Bay' }} jump={jump}><span>RIGHT IN THE MIX</span><h3>Business Bay</h3><small>City living, well connected</small><i>↗</i></JumpLink>
<JumpLink className="location-card loc-marina" style={photoStyle(photos.marina, 800)} to={{ location: 'Dubai Marina' }} jump={jump}><span>BY THE WATER</span><h3>Dubai Marina</h3><small>Find your waterfront rhythm</small><i>↗</i></JumpLink>
</div></section>
<section className="promise-section section-pad" id="how" aria-labelledby="howTitle"><div className="promise-heading"><div className="eyebrow"><i></i> A BETTER WAY TO FIND YOUR SPACE</div>
<h2 id="howTitle">Room to feel<br /><em>at home.</em></h2></div>
<div className="promise-items">
<article><span className="promise-icon">⌖</span><div><h3>Search on your terms</h3>
<p>Find spaces by neighbourhood, budget, and what matters to you.</p></div>
<small>01</small></article>
<article><span className="promise-icon">◈</span><div><h3>Know before you go</h3>
<p>See the costs, house rules, and details clearly in one place.</p></div>
<small>02</small></article>
<article><span className="promise-icon">♡</span><div><h3>Make it yours</h3>
<p>Save your favourites and compare places at your own pace.</p></div>
<small>03</small></article>
</div></section>
<section className="cta-section section-pad"><div className="cta-image" style={photoStyle(photos['list-property'], 1100)}></div>
<div className="cta-content"><div className="eyebrow light"><i></i> HAVE A SPACE TO SHARE?</div>
<h2>Good homes deserve<br />good people.</h2>
<p>Connect your available space with someone looking for a place to call home.</p>
<button className="cta-btn" id="listCta" onClick={listProperty}>List your property <span>↗</span></button>
<small>Demo experience · Listings here are illustrative only</small></div>
</section>
<section className="newsletter-section"><div><div className="eyebrow"><i></i> A LITTLE ROOM IN YOUR INBOX</div>
<h2>Finds worth opening.</h2>
<p>Get a thoughtful roundup of new spaces, straight from Dubai.</p></div>
<form id="newsletter" onSubmit={e => { e.preventDefault(); toast('Thanks — newsletter signup is disabled in this local demo.'); e.currentTarget.reset(); }}>
<label className="sr-only" htmlFor="email">Email address</label>
<input id="email" type="email" placeholder="Your email address" required />
<button>Keep me posted <span>↗</span></button>
</form></section>
</main>
  </Frame>;
}
