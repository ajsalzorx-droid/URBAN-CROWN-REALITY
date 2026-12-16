'use client';
import { use, useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { availability, imageSrc, listingHref, money, perPeriod } from '@/lib/format';
import type { Listing, ListingPage } from '@/lib/types';
import { scrollIn } from './scroll-in';
import { WhatsappLink } from './whatsapp-link';

export type CardHandlers = {
  saved: number[]; compared: number[];
  onSave: (id: number) => void; onCompare: (p: Listing) => void; onOpen: (p: Listing) => void;
  onDelete?: (id: number) => void; // wishlist page only: shows a Delete button
};

export function Card({ p, index, saved, compared, onSave, onCompare, onOpen, onDelete }: CardHandlers & { p: Listing; index: number }) {
  const [photo, setPhoto] = useState<'loading' | 'loaded' | 'failed'>(p.imageUrl ? 'loading' : 'failed');
  const isSaved = saved.includes(p.id), isCompared = compared.includes(p.id);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if ((e.key === 'Enter' || e.key === ' ') && !(e.target as Element).closest('button,a')) { e.preventDefault(); onOpen(p); }
  };
  return (
    <article className="property-card" ref={node => scrollIn(node, 'fade-up', (index % 3) * 100)} tabIndex={0} aria-label={`Open details for ${p.title}`} onClick={() => onOpen(p)} onKeyDown={onKeyDown}>
      <div className={`card-photo-wrap ${photo === 'loading' ? 'shimmer' : ''}`}>
        {p.imageUrl && photo !== 'failed' && (
          <img className="card-photo" src={imageSrc(p.imageUrl, 800)} alt={`Illustrative ${p.type} interior in ${p.area}`} loading="lazy" decoding="async"
            ref={img => { if (img?.complete && img.naturalWidth) setPhoto('loaded'); }}
            onLoad={() => setPhoto('loaded')} onError={() => setPhoto('failed')} />
        )}
        {p.status !== 'Available' ? <span className="card-badge taken">{p.status.toUpperCase()}</span> : p.verified && <span className="card-badge">✓ DETAILS CHECKED*</span>}
        {p.featured && p.status === 'Available' && <span className="card-badge featured">SAMPLE FEATURE</span>}
        <button className={`compare-btn ${isCompared ? 'added' : ''}`} onClick={e => { e.stopPropagation(); onCompare(p); }}>{isCompared ? '✓ Added' : '⊞ Compare'}</button>
        <button className={`heart-btn ${isSaved ? 'saved' : ''}`} aria-label={`${isSaved ? 'Remove saved' : 'Save'} ${p.title}`} onClick={e => { e.stopPropagation(); onSave(p.id); }}>{isSaved ? '♥' : '♡'}</button>
      </div>
      <div className="card-body">
        <div className="card-topline"><span className="card-type">{p.type} · {p.category}</span>{p.rating !== null && <span className="card-rating">★ {p.rating.toFixed(1)}</span>}</div>
        {/* A real link for search engines and "open in new tab". A normal click opens the quick view, like the rest of the card. */}
        <h3 className="card-title"><Link href={listingHref(p)} prefetch={false} tabIndex={-1} onClick={e => { if (e.metaKey || e.ctrlKey || e.shiftKey) e.stopPropagation(); }} onNavigate={e => e.preventDefault()}>{p.title}</Link></h3>
        <div className="card-location">⌖ {p.area}, Dubai</div>
        <div className="card-price-row"><span className="card-price">AED {money(p.price)} <small>/ {perPeriod(p)}</small></span><span className="card-type">{p.bills ? 'BILLS INCL.' : 'BILLS EXTRA'}</span></div>
        <div className="card-amenities">{p.facilities.join(' · ')}</div>
        <div className={`availability ${p.status === 'Available' ? '' : 'taken'}`}>● Sample · {p.status === 'Available' && `${p.available} ${p.available === 1 ? 'space' : 'spaces'} · `}{availability(p)}</div>
        <WhatsappLink p={p} className="whatsapp-card-btn" aria-label={`Send a WhatsApp enquiry about ${p.title}, listing ${p.id}`}><img src="/assets/whatsapp.webp" alt="" />WhatsApp enquiry</WhatsappLink>
        {onDelete && <button type="button" className="delete-card-btn" aria-label={`Delete ${p.title} from your wishlist`} onClick={e => { e.stopPropagation(); onDelete(p.id); }}>Delete</button>}
      </div>
    </article>
  );
}

export function Cards({ page, ...handlers }: CardHandlers & { page: Promise<ListingPage> }) {
  return use(page).items.map((p, i) => <Card key={p.id} p={p} index={i} {...handlers} />);
}

export function ShimmerCards({ count }: { count: number }) {
  return Array.from({ length: count }, (_, i) => (
    <article className="property-card" key={i} aria-hidden="true">
      <div className="card-photo-wrap shimmer" />
      <div className="card-body">
        <span className="shimmer shimmer-line" style={{ width: '45%' }} /><span className="shimmer shimmer-line" style={{ width: '85%', height: 16 }} />
        <span className="shimmer shimmer-line" style={{ width: '55%' }} /><span className="shimmer shimmer-line" style={{ width: '65%', height: 18 }} /><span className="shimmer shimmer-line" style={{ width: '75%' }} />
      </div>
    </article>
  ));
}
