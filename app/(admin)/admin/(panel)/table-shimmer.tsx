/** Placeholder with the same shape as the admin pages. */
export function TableShimmer() {
  const bar = (width: string | number, height = 11) => <span className="shimmer shimmer-line" style={{ width, height }} />;
  return <div aria-busy="true" aria-label="Loading">
    <div className="page-heading"><div>{bar(130, 8)}{bar(240, 28)}{bar(300)}</div></div>
    <section className="stats">{[0, 1, 2, 3].map(i => <article key={i}>{bar('60%')}{bar(44, 24)}{bar('45%', 8)}</article>)}</section>
    <section className="inbox">
      <div className="inbox-head"><div>{bar(130, 14)}</div></div>
      <div className="toolbar"><span className="shimmer" style={{ flex: 1, maxWidth: 340, height: 34, borderRadius: 5 }} /></div>
      <div style={{ padding: '4px 18px 18px' }}>{Array.from({ length: 7 }, (_, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '9px 0' }}>
          <span className="shimmer" style={{ width: 31, height: 31, borderRadius: '50%', flex: 'none' }} /><div style={{ flex: 1 }}>{bar('55%')}</div><div style={{ flex: 1 }}>{bar('70%')}</div>{bar(70, 18)}
        </div>))}</div>
    </section>
  </div>;
}
