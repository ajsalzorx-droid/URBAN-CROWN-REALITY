'use client';
import { useEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import { Pagination, ShimmerRows, SearchHint, TableError, useTable } from '@/components/table';
import { confirmDelete } from '@/components/confirm-delete';
import { useToast } from '@/components/toast';
import { statuses } from '@/lib/constants';
import type { EnquiriesData } from '@/lib/admin-tables';
import { formatDate } from '@/lib/format';
import type { Enquiry } from '@/lib/types';
import type { EnquiryFilter } from '@/lib/validation';
import { exportEnquiries, removeEnquiry, updateEnquiryStatus } from '../actions';

const slug = (v: string) => v.toLowerCase().replace(/[^a-z]+/g, '-');

const kinds: Record<Enquiry['kind'], string> = { enquiry: 'Property enquiry', viewing: 'Viewing request', whatsapp: 'WhatsApp enquiry' };

export function Enquiries({ initial }: { initial: EnquiriesData }) {
  const { data, filter, loading, failed, query, search, tooShort, applyFilter, open, refresh, reload, href } = useTable('enquiries', '/admin', initial);
  const { table, stats } = data, { items, total } = table;
  const { toast, element: toastElement } = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const selected = items.find(x => x.id === selectedId);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectedId(null); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const exportCsv = () => startTransition(async () => {
    const result = await exportEnquiries(filter).catch(() => ({ ok: false as const, error: 'No connection. Please try again.' }));
    if (!result.ok) return toast(result.error, 'error');
    const url = URL.createObjectURL(new Blob(['\ufeff', result.csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'roomly-customer-enquiries.csv'; a.click();
    URL.revokeObjectURL(url);
  });
  const changeStatus = (id: string, next: string) => startTransition(async () => {
    const result = await updateEnquiryStatus(id, next).catch(() => ({ ok: false as const, error: 'No connection. Please try again.' }));
    if (result.ok) toast(next === 'Cancelled' ? 'Enquiry cancelled' : `Enquiry status: ${next}`); else toast(result.error, 'error');
    if (result.ok) reload();
  });
  async function remove(x: Enquiry) {
    const done = await confirmDelete('Delete this enquiry?', `${x.name}, about "${x.propertyTitle}". This cannot be undone.`, () => removeEnquiry(x.id)).catch(() => null);
    if (done === null) toast('The question could not be opened. Please try again.', 'error');
    if (done) { setSelectedId(null); reload(); }
  }

  return <>
    <div className="demo-warning"><span>ⓘ</span><div><b>Customer information is private</b><small>Only admins can open this panel. Enquiries come from the public website.</small></div></div>
    <div className="page-heading"><div><div className="eyebrow">CUSTOMER CARE <span>·</span> INBOX</div><h1>Customer enquiries</h1><p>Keep track of people interested in a room, viewing or property.</p></div><button id="exportCsv" className="export-btn" disabled={pending} onClick={exportCsv}>↓ <span>Export CSV</span></button></div>
    <section className="stats" aria-label="Enquiry overview">
      <article><div className="stat-top"><span>Total enquiries</span><i className="stat-icon">▤</i></div><b id="totalStat">{stats.total}</b><small>All time</small></article>
      <article><div className="stat-top"><span>New enquiries</span><i className="stat-icon green">✳</i></div><b id="newStat">{stats.fresh}</b><small>Need a first response</small></article>
      <article><div className="stat-top"><span>Viewing requests</span><i className="stat-icon tan">⌖</i></div><b id="viewingStat">{stats.viewing}</b><small>Customer viewing interest</small></article>
      <article><div className="stat-top"><span>Contacted</span><i className="stat-icon blue">✓</i></div><b id="contactedStat">{stats.contacted}</b><small>Marked as followed up</small></article>
    </section>
    <section className="inbox">
      <div className="inbox-head"><div><h2>Enquiry inbox</h2><p id="inboxSummary">{stats.total ? `${stats.total} message${stats.total === 1 ? '' : 's'} from interested customers` : 'Your latest customer messages'}</p></div><button id="refreshBtn" className="refresh-btn" title="Refresh enquiries" disabled={loading} onClick={refresh}>↻ <span>{loading ? 'Loading…' : 'Refresh'}</span></button></div>
      <div className="toolbar">
        <label className="search-box"><span>⌕</span><input id="searchInput" type="search" placeholder="Search property name (2+ letters)…" value={query} maxLength={100} onChange={e => search(e.target.value)} /><SearchHint show={tooShort} /></label>
        <label className="status-filter"><span>Status</span><select id="statusFilter" value={filter.status} onChange={e => applyFilter({ status: e.target.value as EnquiryFilter['status'] })}><option value="all">All enquiries</option>{statuses.map(s => <option key={s}>{s}</option>)}</select></label>
        <label className="kind-filter"><span>Type</span><select id="kindFilter" value={filter.kind} onChange={e => applyFilter({ kind: e.target.value as EnquiryFilter['kind'] })}><option value="all">All types</option>{Object.entries(kinds).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</select></label>
      </div>
      {failed && <TableError onRetry={refresh} />}
      <div className="table-wrap">
        <table><thead><tr><th>CUSTOMER</th><th>PROPERTY</th><th>TYPE</th><th>RECEIVED</th><th>STATUS</th><th></th></tr></thead><tbody id="enquiryRows" aria-busy={loading}>{loading ? <ShimmerRows rows={items.length} columns={6} /> : items.map(x => (
          <tr key={x.id} tabIndex={0} onClick={() => setSelectedId(x.id)} onKeyDown={e => { if (e.key === 'Enter') setSelectedId(x.id); }}>
            <td><div className="customer-cell"><span className="customer-avatar">{x.name.charAt(0).toUpperCase()}</span><span><b>{x.name}</b><small>{x.email || 'Not logged in'}</small></span></div></td>
            <td><div className="property-cell"><b>{x.propertyTitle}</b><small>{x.area}{x.listingId ? ` · #${x.listingId}` : ''}</small></div></td>
            <td><span className={`type-pill ${x.kind}`}>{kinds[x.kind]}</span></td>
            <td>{formatDate(x.createdAt)}</td><td><span className={`status-pill ${slug(x.status)}`}>{x.status}</span></td><td><span className="row-arrow">›</span></td>
          </tr>))}</tbody></table>
        {!items.length && !loading && <div className="empty" id="emptyState"><span className="empty-icon">✉</span><h3 id="emptyTitle">{stats.total ? 'No matching enquiries' : 'No customer enquiries yet'}</h3><p id="emptyCopy">{stats.total ? 'Try a different search or status filter.' : 'When a customer asks about a room, requests a viewing or opens WhatsApp, it will appear here.'}</p><Link href="/" className="empty-cta">Browse sample rooms <span>↗</span></Link></div>}
      </div>
      <Pagination page={table.page} pages={table.pages} href={href} open={open} />
      <div className="table-footer"><span id="showingText">{items.length} of {total} enquiries · Page {table.page} of {table.pages}</span><span>Stored in the ROOMLY database</span></div>
    </section>
    <footer className="admin-footer">ROOMLY · CUSTOMER INFORMATION IS VISIBLE TO ADMINS ONLY</footer>

    <div className={`drawer-scrim ${selected ? 'open' : ''}`} id="drawerScrim" onClick={() => setSelectedId(null)}></div>
    <aside data-lenis-prevent className={`detail-drawer ${selected ? 'open' : ''}`} id="detailDrawer" aria-label="Enquiry details" aria-hidden={!selected} inert={!selected}>
      <button className="drawer-close" id="drawerClose" aria-label="Close details" onClick={() => setSelectedId(null)}>×</button>
      {selected && <div id="detailContent">
        <span className="drawer-kicker">{kinds[selected.kind].toUpperCase()} · {selected.id.slice(0, 8).toUpperCase()}</span>
        <h2>{selected.propertyTitle}</h2>
        <p className="drawer-sub">{selected.area}{selected.listingId ? ` · Sample listing #${selected.listingId}` : ''}<br />Received {formatDate(selected.createdAt)}</p>
        <section className="drawer-section"><h3>Customer</h3><p><b>{selected.name}</b></p><p>{selected.email || 'Not logged in, so no email address'}</p>{selected.accountEmail && selected.accountEmail !== selected.email && <p>Logged in as {selected.accountEmail}</p>}<p>{selected.phone || (selected.kind === 'whatsapp' ? 'Phone number: see the WhatsApp chat' : 'No phone provided')}</p></section>
        <section className="drawer-section"><h3>Message</h3><p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected.message}</p></section>
        <section className="drawer-section drawer-status"><label htmlFor="detailStatus">Enquiry status</label><select id="detailStatus" value={selected.status} disabled={pending} onChange={e => changeStatus(selected.id, e.target.value)}>{statuses.map(s => <option key={s}>{s}</option>)}</select></section>
        <section className="drawer-section"><h3>Follow up</h3><div className="contact-actions">{selected.kind === 'whatsapp' && <a href="https://web.whatsapp.com/" target="_blank" rel="noopener noreferrer">Open WhatsApp</a>}{selected.email && <a href={`mailto:${encodeURIComponent(selected.email)}`}>✉ Email customer</a>}{selected.phone && <a href={`tel:${selected.phone.replace(/[^\d+]/g, '')}`}>☎ Call customer</a>}</div><p style={{ fontSize: 9, color: '#899087' }}>Contact links open your mail or phone app.</p></section>
        <section className="drawer-section"><div className="form-actions"><button type="button" disabled={pending || selected.status === 'Cancelled'} onClick={() => changeStatus(selected.id, 'Cancelled')}>{selected.status === 'Cancelled' ? 'Cancelled' : 'Cancel enquiry'}</button><button type="button" className="delete" disabled={pending} onClick={() => void remove(selected)}>Delete enquiry</button></div></section>
      </div>}
    </aside>
    {toastElement}
  </>;
}
