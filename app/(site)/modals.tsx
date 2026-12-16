'use client';
import { useState, type FormEvent, type ReactNode } from 'react';
import Link from 'next/link';
import { sendEnquiry } from '@/app/actions';
import { availability, imageSrc, listingHref, loginHref, money, moveInCost, parseSmartSearch, perPeriod } from '@/lib/format';
import type { Toast } from '@/components/toast';
import type { Listing } from '@/lib/types';
import { useUser } from './user';

export type ModalState =
  | { kind: 'details'; p: Listing } | { kind: 'enquiry'; p: Listing; ask: 'enquiry' | 'viewing' } | { kind: 'compare'; items: Listing[] }
  | { kind: 'share' } | { kind: 'smart' } | { kind: 'menu' };

type Props = {
  modal: ModalState; home: boolean; saved: number[]; toast: Toast;
  open: (modal: ModalState | null) => void; onSave: (id: number) => void; onClearCompare: () => void;
  onSmart: (found: ReturnType<typeof parseSmartSearch>) => void;
};
const Eyebrow = ({ children }: { children: ReactNode }) => <span className="eyebrow"><i></i> {children}</span>;
const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div className="modal-fact"><dt>{label}</dt><dd>{children}</dd></div>;
const Cost = ({ label, amount, total }: { label: string; amount: number; total?: boolean }) => <div className={`cost-row ${total ? 'total' : ''}`}><span>{label}</span><b>AED {money(amount)}</b></div>;

export const Facts = ({ p, facilities = true }: { p: Listing; facilities?: boolean }) => <dl className="modal-facts">
  <Fact label="Space type">{p.type}</Fact><Fact label="Sample availability">{availability(p)}</Fact>
  <Fact label="Deposit shown">{p.deposit ? `AED ${money(p.deposit)}` : 'No deposit*'}</Fact><Fact label="Utilities">{p.bills ? 'Bills included*' : 'Ask operator'}</Fact>
  <Fact label="Available sample spaces">{p.available}</Fact>{facilities && <Fact label="Facilities">{p.facilities.slice(0, 2).join(', ')}</Fact>}
</dl>;

export function CostBox({ p, heading: Heading = 'h3' }: { p: Listing; heading?: 'h2' | 'h3' }) {
  const cost = moveInCost(p);
  return <div className="cost-box"><Heading>Sample move-in cost estimate</Heading>
    <Cost label={`First ${perPeriod(p)} rent`} amount={p.price} /><Cost label="Refundable deposit" amount={p.deposit} /><Cost label="Estimated one-time fee*" amount={cost.fee} />
    <Cost label="Estimated monthly utilities" amount={cost.utility} /><Cost label="Estimated move-in total" amount={cost.total} total />
    <p style={{ fontSize: 9, margin: '8px 0 0' }}>*Illustrative estimates only, not an operator quote. Confirm all charges and refund terms before committing.</p>
  </div>;
}

function Details({ p, saved, open, onSave }: Props & { p: Listing }) {
  return <>
    <Eyebrow>SAMPLE LISTING · {p.verified ? 'DETAILS CHECKED*' : 'DEMO CONTENT'}</Eyebrow>
    {p.imageUrl && <img className="modal-image shimmer" src={imageSrc(p.imageUrl, 1200)} alt={`Sample ${p.type}`} onLoad={e => e.currentTarget.classList.remove('shimmer')} onError={e => e.currentTarget.classList.remove('shimmer')} />}
    <h2 id="modalTitle">{p.title}</h2>
    <p>⌖ {p.area}, Dubai · {p.category} accommodation</p>
    <div className="modal-price">AED {money(p.price)} <small>/ {perPeriod(p)}</small></div>
    <Facts p={p} />
    <p>{p.description}</p>
    <CostBox p={p} />
    <div className="modal-actions">
      <button className="primary-btn" onClick={() => open({ kind: 'enquiry', p, ask: 'enquiry' })}>Ask about this space</button>
      <button className="secondary-btn" onClick={() => open({ kind: 'enquiry', p, ask: 'viewing' })}>Request a viewing</button>
      <button className="secondary-btn" onClick={() => onSave(p.id)}>{saved.includes(p.id) ? '♥ Saved' : '♡ Save space'}</button>
      <Link className="secondary-btn" href={listingHref(p)} onClick={() => open(null)}>Full page ↗</Link>
    </div>
    <p style={{ fontSize: 9, marginTop: 12 }}>*Illustrative demonstration data only. “Details checked” is a UI sample and is not a real verification claim. No bookings or payments are made here.</p>
  </>;
}

function Enquiry({ p, ask, open, toast }: Props & { p: Listing; ask: 'enquiry' | 'viewing' }) {
  const [busy, setBusy] = useState(false), user = useUser();
  const viewing = ask === 'viewing';
  // onSubmit rather than <form action>, so what was typed stays there if the server rejects it.
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const result = await sendEnquiry({ ...values, listingId: p.id, kind: ask }).catch(() => ({ ok: false as const, error: 'No connection. Please try again.' }));
    setBusy(false);
    if (!result.ok) return toast(result.error, 'error');
    open(null);
    toast(`${viewing ? 'Viewing request' : 'Enquiry'} sent: ${p.title}`);
  }
  return <>
    <Eyebrow>{viewing ? 'VIEWING REQUEST' : 'PROPERTY ENQUIRY'}</Eyebrow>
    <h2 id="modalTitle">{viewing ? 'Request a viewing' : 'Ask about this space'}</h2>
    <p>{p.title} · {p.area}, Dubai</p>
    {!user ? <>
      <p>Log in first, so the ROOMLY team knows who is asking and can reply to you.</p>
      <div className="modal-actions"><Link className="primary-btn" href={loginHref(p)} onClick={() => open(null)}>Log in to continue</Link></div>
    </> : <>
    <form id="enquiryForm" className="enquiry-form" onSubmit={submit}>
      <label>Your name<input name="name" required maxLength={100} autoComplete="name" placeholder="Full name" defaultValue={user.name} /></label>
      <label>Email address<input name="email" type="email" required maxLength={254} autoComplete="email" placeholder="you@example.com" defaultValue={user.email} /></label>
      <label>Phone number <small>(optional)</small><input name="phone" type="tel" maxLength={25} autoComplete="tel" placeholder="+971 …" /></label>
      <label>Your message<textarea name="message" required maxLength={2000} rows={3} placeholder="Tell us what you would like to know" /></label>
      <button className="primary-btn" type="submit" disabled={busy}>{busy ? 'Sending…' : `Send ${viewing ? 'viewing request' : 'enquiry'}`}</button>
    </form>
    <p style={{ fontSize: 9 }}>Your name, contact details and message are stored by ROOMLY so the team can reply.</p>
    </>}
  </>;
}

const compareRows: [string, (p: Listing) => string][] = [
  ['Space', p => p.type], ['Accommodation for', p => p.category], ['Rent', p => `AED ${money(p.price)} / ${perPeriod(p)}`],
  ['Deposit', p => (p.deposit ? `AED ${money(p.deposit)}` : 'None shown')], ['Utilities', p => (p.bills ? 'Included*' : 'Ask operator')],
  ['Availability', availability], ['Facilities', p => p.facilities.join(', ')], ['Sample rating', p => (p.rating === null ? '—' : `★ ${p.rating.toFixed(1)}`)],
];
function Compare({ items, onClearCompare }: Props & { items: Listing[] }) {
  const head = { textAlign: 'left', padding: 8, borderBottom: '1px solid #ddd' } as const, cell = { padding: 9, borderBottom: '1px solid #eee' };
  return <>
    <Eyebrow>SIDE BY SIDE</Eyebrow><h2 id="modalTitle">Compare spaces</h2><p>Sample listing data · Rent amounts are monthly unless marked weekly.</p>
    <div style={{ overflow: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10 }}>
      <thead><tr><th style={head}>Details</th>{items.map(p => <th key={p.id} style={{ ...head, minWidth: 100 }}>{p.area}</th>)}</tr></thead>
      <tbody>{compareRows.map(([label, value]) => <tr key={label}><td style={{ ...cell, color: '#697168' }}>{label}</td>{items.map(p => <td key={p.id} style={cell}>{value(p)}</td>)}</tr>)}</tbody>
    </table></div>
    <div className="modal-actions"><button className="secondary-btn" onClick={onClearCompare}>Clear comparison</button></div>
    <p style={{ fontSize: 9 }}>*Demo data only. Confirm pricing and availability directly with the operator.</p>
  </>;
}

function Share() {
  return <>
    <Eyebrow>HAVE A SPACE TO SHARE?</Eyebrow><h2 id="modalTitle">List your property</h2>
    <p>Owners cannot add listings on the website yet. Message the ROOMLY team on WhatsApp with the area, the type of space and your price.</p>
    <div className="modal-actions"><a className="primary-btn" href={`https://wa.me/971543962660?text=${encodeURIComponent('Hi ROOMLY, I would like to list my property.')}`} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a></div>
  </>;
}

function Smart({ onSmart }: Props) {
  const [text, setText] = useState('');
  return <>
    <Eyebrow>SMART SPACE SEARCH</Eyebrow><h2 id="modalTitle">Tell us what feels right.</h2><p>Describe what you are looking for. We’ll match it to these sample listings.</p>
    <textarea id="smartText" rows={3} value={text} onChange={e => setText(e.target.value)} placeholder="A private room near Deira under AED 1500 monthly" style={{ width: '100%', padding: 12, border: '1px solid #ddd', borderRadius: 5, resize: 'vertical', font: '12px var(--sans)' }} />
    <div className="modal-actions"><button className="primary-btn" onClick={() => onSmart(parseSmartSearch(text))}>Find matching spaces</button></div>
    <p style={{ fontSize: 9 }}>This demo uses simple local keyword matching; no AI service is connected.</p>
  </>;
}

function Menu({ open, home }: Props) {
  const links = [['#categories', 'Accommodation'], ['#explore', 'Explore spaces'], ['#locations', 'Locations']];
  return <>
    <Eyebrow>ROOMLY</Eyebrow><h2 id="modalTitle">Find your next space.</h2>
    <div className="modal-actions" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      {links.map(([href, label]) => home ? <a key={href} className="secondary-btn" href={href} onClick={() => open(null)}>{label}</a> : <Link key={href} className="secondary-btn" href={`/${href}`}>{label}</Link>)}
      <Link className="secondary-btn" href="/wishlist" onClick={() => open(null)}>Wishlist</Link>
      <Link className="primary-btn" href="/login" onClick={() => open(null)}>{useUser() ? 'My account' : 'Log in'}</Link>
    </div>
  </>;
}

export function ModalContent(props: Props) {
  const { modal } = props;
  switch (modal.kind) {
    case 'details': return <Details {...props} p={modal.p} />;
    case 'enquiry': return <Enquiry {...props} p={modal.p} ask={modal.ask} />;
    case 'compare': return <Compare {...props} items={modal.items} />;
    case 'share': return <Share />;
    case 'smart': return <Smart {...props} />;
    case 'menu': return <Menu {...props} />;
  }
}
