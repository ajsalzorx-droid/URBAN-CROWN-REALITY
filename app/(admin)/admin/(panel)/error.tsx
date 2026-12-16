'use client';
export default function PanelError({ reset }: { reset: () => void }) {
  return <div className="empty"><span className="empty-icon">!</span><h3>This page could not be loaded</h3><p>The database may be unavailable. Please try again.</p><button className="export-btn" onClick={reset}>Try again</button></div>;
}
