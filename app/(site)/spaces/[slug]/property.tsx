'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { imageSrc, money, perPeriod } from '@/lib/format';
import { searchHref } from '@/lib/search';
import type { Listing } from '@/lib/types';
import { Card } from '../../cards';
import { Frame, useSite } from '../../frame';
import { CostBox, Facts } from '../../modals';
import { WhatsappLink } from '../../whatsapp-link';

/** The page of one property. */
export function Property({ p, similar }: { p: Listing; similar: Listing[] }) {
  const site = useSite(), router = useRouter();
  const areaLink = searchHref('/spaces', { location: p.area });
  return <Frame site={site} page="spaces" onSmart={found => router.push(searchHref('/spaces', found))}>
    <main>
      <article className="property-page section-pad" aria-labelledby="propertyTitle">
        <nav className="breadcrumb" aria-label="Breadcrumb"><ol>
          <li><Link href="/">Home</Link></li><li><Link href="/spaces">Spaces</Link></li><li><Link href={areaLink}>{p.area}</Link></li><li aria-current="page">{p.title}</li>
        </ol></nav>
        <header>
          <div className="eyebrow"><i></i> SAMPLE LISTING · {p.verified ? 'DETAILS CHECKED*' : 'DEMO CONTENT'}</div>
          <h1 id="propertyTitle" className="wishlist-title">{p.title}</h1>
          <p className="section-sub">⌖ {p.area}, Dubai · {p.category} accommodation{p.rating !== null && ` · ★ ${p.rating.toFixed(1)}`}</p>
        </header>
        <div className="property-columns">
          <div>
            {p.imageUrl && <figure><img src={imageSrc(p.imageUrl, 1200)} alt={`Illustrative ${p.type} interior in ${p.area}, Dubai`} fetchPriority="high" /><figcaption>Illustrative photo</figcaption></figure>}
            <section><h2>About this space</h2><p>{p.description}</p></section>
            {p.facilities.length > 0 && <section><h2>Facilities</h2><ul className="facility-list">{p.facilities.map(f => <li key={f}>{f}</li>)}</ul></section>}
          </div>
          <aside aria-label="Price and contact">
            <p className="modal-price">AED {money(p.price)} <small>/ {perPeriod(p)}</small></p>
            <Facts p={p} facilities={false} />
            <CostBox p={p} heading="h2" />
            <div className="modal-actions property-actions">
              <button className="primary-btn" onClick={() => site.setModal({ kind: 'enquiry', p, ask: 'enquiry' })}>Ask about this space</button>
              <button className="secondary-btn" onClick={() => site.setModal({ kind: 'enquiry', p, ask: 'viewing' })}>Request a viewing</button>
              <WhatsappLink p={p} className="secondary-btn">WhatsApp enquiry</WhatsappLink>
              <button className="secondary-btn" onClick={() => site.toggleSave(p.id)}>{site.saved.includes(p.id) ? '♥ Saved' : '♡ Save space'}</button>
            </div>
          </aside>
        </div>
        <footer className="property-note">*Illustrative demonstration data only. “Details checked” is a UI sample and is not a real verification claim. No bookings or payments are made here.</footer>
      </article>
      {similar.length > 0 && <section className="listings-section section-pad four-cards" aria-labelledby="similarTitle">
        <div className="section-head listing-head"><h2 id="similarTitle">More spaces you may like</h2><Link href={areaLink} className="text-link">All spaces in {p.area} <span>↗</span></Link></div>
        <div className="property-grid">{similar.map((s, i) => <Card key={s.id} p={s} index={i} saved={site.saved} compared={site.compared.map(c => c.id)} onSave={site.toggleSave} onCompare={site.toggleCompare} onOpen={listing => site.setModal({ kind: 'details', p: listing })} />)}</div>
      </section>}
    </main>
  </Frame>;
}
