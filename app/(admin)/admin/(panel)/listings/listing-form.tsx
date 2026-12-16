'use client';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { areas, categories, facilities, listingStatuses, MAX_IMAGE_BYTES, periods, types } from '@/lib/constants';
import { imageSrc } from '@/lib/format';
import { confirmDelete } from '@/components/confirm-delete';
import type { Toast } from '@/components/toast';
import type { Listing } from '@/lib/types';
import { removeListing, saveListing } from '../../actions';

const flags = [['ready', 'Ready to move in'], ['bills', 'Bills included'], ['metro', 'Near metro'], ['verified', 'Details verified'], ['featured', 'Featured']] as const;

async function uploadPhoto(file: File): Promise<string> {
  const body = new FormData();
  body.append('image', file);
  const res = await fetch('/api/admin/images', { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'The image could not be uploaded');
  return data.url;
}

export function ListingForm({ listing, toast, onDone }: { listing: Listing | null; toast: Toast; onDone: (message?: string) => void }) {
  const [busy, setBusy] = useState<'' | 'save' | 'delete'>('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const uploaded = useRef<{ file: File; url: string } | null>(null); // reused if saving has to be retried
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  function choose(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0] ?? null;
    if (next && next.size > MAX_IMAGE_BYTES) { e.target.value = ''; toast('The image must be 4 MB or smaller', 'error'); return; }
    setFile(next); setPreview(next ? URL.createObjectURL(next) : '');
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy('save');
    try {
      let imageUrl = listing?.imageUrl ?? '';
      if (file) {
        if (uploaded.current?.file !== file) uploaded.current = { file, url: await uploadPhoto(file) };
        imageUrl = uploaded.current.url;
      }
      form.set('imageUrl', imageUrl);
      const result = await saveListing(listing?.id ?? null, form);
      if (result.ok) return onDone(`${listing ? 'Property updated' : 'Property added'}: ${form.get('title')}`);
      toast(result.error, 'error');
    } catch (error) { toast(error instanceof Error ? error.message : 'Something went wrong', 'error'); }
    setBusy('');
  }
  async function remove() {
    if (!listing) return;
    setBusy('delete');
    const done = await confirmDelete('Delete this property?', `${listing.title} (#${listing.id}). This cannot be undone.`, () => removeListing(listing.id)).catch(() => null);
    if (done) return onDone();
    if (done === null) toast('The question could not be opened. Please try again.', 'error');
    setBusy('');
  }
  const select = (name: string, label: string, options: readonly string[], value?: string) => <label className="field">{label}<select name={name} required defaultValue={value ?? ''}><option value="" disabled>Choose…</option>{options.map(o => <option key={o}>{o}</option>)}</select></label>;
  const number = (name: string, label: string, min: number, value?: number) => <label className="field">{label}<input name={name} type="number" required min={min} max={10_000_000} step={1} defaultValue={value} /></label>;
  const photo = preview || (listing?.imageUrl ? imageSrc(listing.imageUrl, 800) : '');

  return <>
    <span className="drawer-kicker">{listing ? `PROPERTY · #${listing.id}` : 'NEW PROPERTY'}</span>
    <h2>{listing ? 'Edit property' : 'Add a property'}</h2>
    <form className="listing-form" onSubmit={submit}>
      <label className="field wide">Title<input name="title" required maxLength={120} defaultValue={listing?.title} placeholder="Bright private room in Deira" /></label>
      {select('area', 'Area', areas, listing?.area)}{select('type', 'Property type', types, listing?.type)}
      {select('category', 'Space for', categories, listing?.category)}{select('period', 'Payment period', periods, listing?.period ?? 'Monthly')}
      {number('price', 'Price (AED)', 1, listing?.price)}{number('deposit', 'Deposit (AED)', 0, listing?.deposit ?? 0)}
      {number('available', 'Available spaces', 0, listing?.available ?? 1)}{select('status', 'Status', listingStatuses, listing?.status ?? 'Available')}
      <label className="field wide">Description<textarea name="description" required maxLength={2000} rows={4} defaultValue={listing?.description} /></label>
      <fieldset className="wide"><legend>Details</legend>{flags.map(([name, label]) => <label key={name}><input type="checkbox" name={name} defaultChecked={listing?.[name] ?? false} />{label}</label>)}</fieldset>
      <fieldset className="wide"><legend>Facilities</legend>{facilities.map(f => <label key={f}><input type="checkbox" name="facilities" value={f} defaultChecked={listing?.facilities.includes(f) ?? false} />{f}</label>)}</fieldset>
      {photo && <img className="photo-preview wide" src={photo} alt="Property photo" />}
      <label className="field wide">Photo (JPG, PNG or WebP, up to 4 MB)<input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} /></label>
      <div className="form-actions wide"><button className="save" type="submit" disabled={busy !== ''}>{busy === 'save' ? 'Saving…' : listing ? 'Save changes' : 'Add property'}</button>{listing && <button className="delete" type="button" disabled={busy !== ''} onClick={remove}>{busy === 'delete' ? 'Deleting…' : 'Delete'}</button>}</div>
    </form>
  </>;
}
