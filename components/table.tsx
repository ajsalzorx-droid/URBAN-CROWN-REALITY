'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { pageNumbers, tableHref } from '@/lib/pagination';
import type { DataSource } from '@/lib/query-cache';
import { useLive } from './live';

const DEBOUNCE = 300, TIMEOUT = 10_000, MIN_LETTERS = 2;
/** What is searched for the typed text: nothing until there are two letters. */
const wanted = (text: string) => (text.trim().length >= MIN_LETTERS ? text.trim() : '');

type TableData = { filter: { q: string; page: number }; table: { page: number }; version: number };

/** An admin table that searches on the server.
    The address bar holds the search, filters and page, so Back, refresh and shared links work.
    Typing waits 300 ms and needs two letters, a new search cancels the one before it, and a change in the database reloads the rows. */
export function useTable<D extends TableData>(name: DataSource, path: string, initial: D) {
  type Filter = D['filter'];
  const params = useSearchParams(), address = params?.toString() ?? '';
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const shown = useRef(tableHref('', { ...initial.filter, page: initial.table.page }).slice(1)); // address of the rows on screen
  const request = useRef<AbortController>(undefined), timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // What the address asks for. The selects follow it at once, before the rows arrive.
  const filter = Object.fromEntries(Object.keys(data.filter).map(key => [key, key === 'page' ? data.table.page : params?.get(key) ?? (key === 'q' ? '' : 'all')])) as Filter;
  const [query, setQuery] = useState(filter.q);
  // Follow Back/Forward, but never overwrite what is being typed.
  const [seen, setSeen] = useState(filter.q);
  if (seen !== filter.q) { setSeen(filter.q); if (query.trim() === seen) setQuery(filter.q); }

  /** quiet: keep the rows on screen while new ones load. */
  async function load(quiet = false) {
    request.current?.abort();
    const mine = request.current = new AbortController();
    if (!quiet) setLoading(true);
    try {
      const res = await fetch(`/api/admin/table/${name}?${address}`, { signal: AbortSignal.any([mine.signal, AbortSignal.timeout(TIMEOUT)]) });
      if (res.status === 401) return window.location.assign('/admin/login');
      if (!res.ok) throw new Error(`Status ${res.status}`);
      const next = await res.json() as D;
      if (mine.signal.aborted) return;
      shown.current = address;
      setData(next); setFailed(false);
    } catch {
      if (mine.signal.aborted) return; // replaced by a newer search
      setFailed(true); // no connection, or no answer in time
    }
    setLoading(false);
  }
  useEffect(() => {
    if (address !== shown.current) void load();
    else { request.current?.abort(); setLoading(false); } // back to the rows already on screen
  }, [address]);
  const changed = useLive()?.versions[name] ?? 0;
  useEffect(() => { if (changed > data.version) void load(true); }, [changed, data.version]);
  useEffect(() => () => { clearTimeout(timer.current); request.current?.abort(); }, []);

  // Next.js keeps useSearchParams in step with these, so the effect above does the loading.
  const open = (href: string, push = true) => { clearTimeout(timer.current); window.history[push ? 'pushState' : 'replaceState'](null, '', href); };
  const latest = useRef(filter);
  useEffect(() => { latest.current = filter; });
  function search(text: string) {
    setQuery(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (wanted(text) !== latest.current.q) open(tableHref(path, { ...latest.current, q: wanted(text), page: 1 }), false); }, DEBOUNCE);
  }
  return {
    data, filter, loading, failed, query, search, open, tooShort: query.trim().length === 1, refresh: () => void load(),
    /** After this admin changed something: the event does the same, but this also works without a connection for events. */
    reload: () => void load(true),
    applyFilter: (change: Partial<Filter>) => open(tableHref(path, { ...latest.current, q: wanted(query), ...change, page: 1 })),
    href: (page: number) => tableHref(path, { ...filter, page }),
  };
}

/** Shown after one letter, because the rows on screen are not filtered yet. */
export const SearchHint = ({ show }: { show: boolean }) => <small className="type-more" role="status">{show && 'Type 1 more letter'}</small>;

export function TableError({ onRetry }: { onRetry: () => void }) {
  return <div className="table-error" role="alert">The latest rows could not be loaded. <button type="button" onClick={onRetry}>Try again</button></div>;
}

export function Pagination({ page, pages, href, open }: { page: number; pages: number; href: (page: number) => string; open: (href: string) => void }) {
  if (pages <= 1) return null;
  const link = (to: number, label: string, text: string) => (
    <Link href={href(to)} scroll={false} prefetch={false} aria-label={label} aria-current={to === page ? 'page' : undefined} className={to === page ? 'current' : ''}
      onNavigate={e => { e.preventDefault(); if (to !== page) open(href(to)); }}>{text}</Link>
  );
  return <nav className="pagination" aria-label="Table pages">
    {page > 1 ? link(page - 1, 'Previous page', '‹') : <span aria-hidden="true">‹</span>}
    {pageNumbers(page, pages).map((n, i) => <span className="slot" key={n ?? `gap-${i}`}>{n === null ? '…' : link(n, `Page ${n}`, String(n))}</span>)}
    {page < pages ? link(page + 1, 'Next page', '›') : <span aria-hidden="true">›</span>}
  </nav>;
}

export function ShimmerRows({ rows, columns }: { rows: number; columns: number }) {
  return Array.from({ length: Math.max(rows, 1) }, (_, r) => <tr key={r} aria-hidden="true">{Array.from({ length: columns }, (_, c) => <td key={c}>{c < columns - 1 && <span className="shimmer shimmer-line" style={{ width: c ? 90 : 170, maxWidth: '100%', height: c ? 11 : 20 }} />}</td>)}</tr>);
}
