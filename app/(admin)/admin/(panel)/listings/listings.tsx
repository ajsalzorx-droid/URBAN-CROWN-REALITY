'use client';
import { useEffect, useState, useTransition } from 'react';
import { Pagination, ShimmerRows, SearchHint, TableError, useTable } from '@/components/table';
import { useToast } from '@/components/toast';
import { areas, listingStatuses } from '@/lib/constants';
import { imageSrc, money, perPeriod } from '@/lib/format';
import type { ListingsData } from '@/lib/admin-tables';
import type { Listing } from '@/lib/types';
import type { ListingFilter } from '@/lib/validation';
import { updateListingStatus } from '../../actions';
import { ListingForm } from './listing-form';

const statusTone: Record<Listing['status'], string> = { Available: 'contacted', Booked: 'new', 'Not available': 'closed' };

export function Listings({ initial }: { initial: ListingsData }) {
  const { toast, element: toastElement } = useToast();
  const { data, filter, loading, failed, query, search, tooShort, applyFilter, open: openPage, refresh, reload, href } = useTable('listings', '/admin/listings', initial);
  const { table, stats } = data, { items, total } = table;
  const [editing, setEditing] = useState<{ key: number; listing: Listing | null } | null>(null);
  const open = (listing: Listing | null) => setEditing(e => ({ key: (e?.key ?? 0) + 1, listing }));
  const close = () => setEditing(null);
  const [pending, startTransition] = useTransition();
  const changeStatus = (p: Listing, next: string) => startTransition(async () => {
    const result = await updateListingStatus(p.id, next).catch(() => ({ ok: false as const, error: 'No connection. Please try again.' }));
    if (result.ok) toast(`${p.title}: ${next}`); else toast(result.error, 'error');
    if (result.ok) reload();
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setEditing(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const stat = (label: string, icon: string, tone: string, value: number, note: string) => <article><div className="stat-top"><span>{label}</span><i className={`stat-icon ${tone}`}>{icon}</i></div><b>{value}</b><small>{note}</small></article>;

  return <>
    <div className="page-heading"><div><div className="eyebrow">CATALOGUE <span>·</span> PROPERTIES</div><h1>Properties</h1><p>Add and manage the spaces shown on the public website.</p></div><button className="export-btn" aria-label="Add property" onClick={() => open(null)}>+ <span>Add property</span></button></div>
    <section className="stats" aria-label="Property overview">
      {stat('Total properties', '▤', '', stats.total, 'On the website')}{stat('Ready to move', '✓', 'green', stats.ready, 'Available now')}
      {stat('Verified', '✳', 'tan', stats.verified, 'Marked as checked')}{stat('Without a photo', '▦', 'blue', stats.noPhoto, 'Add an image')}
    </section>
    <section className="inbox">
      <div className="inbox-head"><div><h2>All properties</h2><p>Select a property to edit or delete it. Change its status in the list.</p></div></div>
      <div className="toolbar">
        <label className="search-box"><span>⌕</span><input type="search" placeholder="Search property name (2+ letters)…" value={query} maxLength={100} onChange={e => search(e.target.value)} /><SearchHint show={tooShort} /></label>
        <label className="status-filter"><span>Area</span><select value={filter.area} onChange={e => applyFilter({ area: e.target.value as ListingFilter['area'] })}><option value="all">All areas</option>{areas.map(a => <option key={a}>{a}</option>)}</select></label>
      </div>
      {failed && <TableError onRetry={refresh} />}
      <div className="table-wrap">
        <table className="listings-table"><thead><tr><th>PROPERTY</th><th>AREA</th><th>TYPE</th><th>PRICE</th><th>STATUS</th><th></th></tr></thead><tbody aria-busy={loading}>{loading ? <ShimmerRows rows={items.length} columns={6} /> : items.map(p => (
          <tr key={p.id} tabIndex={0} onClick={() => open(p)} onKeyDown={e => { if (e.key === 'Enter' && e.target === e.currentTarget) open(p); }}>
            <td><div className="customer-cell">{p.imageUrl ? <img className="listing-thumb shimmer" src={imageSrc(p.imageUrl, 120)} alt="" loading="lazy" decoding="async" onLoad={e => e.currentTarget.classList.remove('shimmer')} onError={e => e.currentTarget.classList.remove('shimmer')} ref={img => { if (img?.complete) img.classList.remove('shimmer'); }} /> : <span className="listing-thumb" />}<span><b>{p.title}</b><small>#{p.id}</small></span></div></td>
            <td><div className="property-cell"><b>{p.area}</b><small>{p.category}</small></div></td><td><span className="type-pill">{p.type}</span></td>
            <td>AED {money(p.price)} / {perPeriod(p)}</td><td onClick={e => e.stopPropagation()}><select className={`status-pill status-select ${statusTone[p.status]}`} aria-label={`Status of ${p.title}`} value={p.status} disabled={pending} onChange={e => changeStatus(p, e.target.value)}>{listingStatuses.map(s => <option key={s}>{s}</option>)}</select></td><td><span className="row-arrow">›</span></td>
          </tr>))}</tbody></table>
        {!items.length && !loading && <div className="empty"><span className="empty-icon">⌂</span><h3>{stats.total ? 'No matching properties' : 'No properties yet'}</h3><p>{stats.total ? 'Try a different search or area.' : 'Add your first property to show it on the website.'}</p></div>}
      </div>
      <Pagination page={table.page} pages={table.pages} href={href} open={openPage} />
      <div className="table-footer"><span>{items.length} of {total} properties · Page {table.page} of {table.pages}</span><span>Stored in the ROOMLY database</span></div>
    </section>

    <div className={`drawer-scrim ${editing ? 'open' : ''}`} onClick={close}></div>
    <aside data-lenis-prevent className={`detail-drawer ${editing ? 'open' : ''}`} aria-label="Property details" aria-hidden={!editing} inert={!editing}>
      <button className="drawer-close" aria-label="Close details" onClick={close}>×</button>
      {editing && <ListingForm key={editing.key} listing={editing.listing} toast={toast} onDone={message => { close(); if (message) toast(message); reload(); }} />}
    </aside>
    {toastElement}
  </>;
}
