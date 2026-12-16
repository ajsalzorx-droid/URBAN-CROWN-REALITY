'use client';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { areas, categories, facilities, listingStatuses, periods, types } from '@/lib/constants';
import { imageSrc } from '@/lib/format';
import { confirmDelete } from '@/components/confirm-delete';
import { discardPhoto, uploadPhoto } from '@/components/photo';
import type { Toast } from '@/components/toast';
import type { Listing } from '@/lib/types';
import { removeListing, saveListing } from '../../actions';

const flags = [['ready', 'Ready to move in'], ['bills', 'Bills included'], ['metro', 'Near metro'], ['verified', 'Details verified'], ['featured', 'Featured']] as const;

export function ListingForm({ listing, toast, onDone }: { listing: Listing | null; toast: Toast; onDone: (message?: string) => void }) {
  const [busy, setBusy] = useState<'' | 'save' | 'delete'>('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  const [photoNote, setPhotoNote] = useState('');
  const upload = useRef<Promise<string> | null>(null); // the chosen photo, until it is saved; kept if saving has to be retried
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => discard, []);

  /** Deletes a photo that was uploaded but will not be saved. */
  function discard() {
    upload.current?.then(discardPhoto).catch(() => {});
    upload.current = null;
  }
  /** The upload begins when the photo is chosen, so it is usually done before the form is filled in. */
  function send(photo: File) {
    const mine = upload.current = uploadPhoto(photo);
    setPhotoNote('Uploading photo…');
    mine.then(() => { if (upload.current === mine) setPhotoNote('✓ Photo uploaded'); }, (error: Error) => {
      if (upload.current === mine) { upload.current = null; setPhotoNote(`${error.message}.`); } // saving tries it again
    });
    return mine;
  }
  function choose(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0] ?? null;
    discard();
    setFile(next); setPreview(next ? URL.createObjectURL(next) : ''); setPhotoNote('');
    if (next) void send(next).catch(() => {});
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setBusy('save');
    let photo = file ? upload.current ?? send(file) : null;
    upload.current = null; // closing the form now must not delete the photo that is being saved
    try {
      let imageUrl = listing?.imageUrl ?? '';
      if (photo) imageUrl = await photo.catch(error => { photo = null; throw error; });
      form.set('imageUrl', imageUrl);
      const result = await saveListing(listing?.id ?? null, form);
      if (result.ok) return onDone(`${listing ? 'Property updated' : 'Property added'}: ${form.get('title')}`);
      toast(result.error, 'error');
    } catch (error) { toast(error instanceof Error ? error.message : 'Something went wrong', 'error'); }
    upload.current = photo; setPhotoNote(photo ? '✓ Photo uploaded' : '');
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
      <label className="field wide">Photo (JPG, PNG or WebP)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy !== ''} onChange={choose} /><small className="photo-note" role="status">{photoNote}</small></label>
      <div className="form-actions wide"><button className="save" type="submit" disabled={busy !== ''}>{busy === 'save' ? 'Saving…' : listing ? 'Save changes' : 'Add property'}</button>{listing && <button className="delete" type="button" disabled={busy !== ''} onClick={remove}>{busy === 'delete' ? 'Deleting…' : 'Delete'}</button>}</div>
    </form>
  </>;
}
