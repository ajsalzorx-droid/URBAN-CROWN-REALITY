// Photos are kept in Cloudinary; the database stores only their address (listings.image_url).
import { createHash } from 'node:crypto';
import { setDefaultAutoSelectFamilyAttemptTimeout } from 'node:net';

// Node gives up on an address after 250 ms, but Cloudinary's server in the USA can need longer to answer from Asia.
setDefaultAutoSelectFamilyAttemptTimeout(3000);

/** CLOUDINARY_URL is the one value Cloudinary gives: cloudinary://<API key>:<API secret>@<cloud name> */
function config() {
  const [, key, secret, cloud] = /^cloudinary:\/\/([\w-]+):([\w-]+)@([\w-]+)$/.exec(process.env.CLOUDINARY_URL?.trim() ?? '') ?? [];
  if (!cloud) return null;
  return {
    key, secret,
    api: `${process.env.CLOUDINARY_API || 'https://api.cloudinary.com'}/v1_1/${cloud}/image`, // the tests use their own server
    photos: `${process.env.CLOUDINARY_PHOTOS || 'https://res.cloudinary.com'}/${cloud}/image/upload/`,
  };
}
export const storageReady = () => config() !== null;
/** Where browsers may load photos from, for the Content-Security-Policy. The sample photos need Cloudinary even before CLOUDINARY_URL is set. */
export const photoAddress = () => ['https://res.cloudinary.com', process.env.CLOUDINARY_PHOTOS].filter(Boolean).join(' ');

const ID = /^(roomly\/listings\/[0-9a-f-]{36})\.webp$/;
function idOf(url: string) {
  const photos = config()?.photos;
  return photos && url.startsWith(photos) ? ID.exec(url.slice(photos.length))?.[1] ?? null : null;
}
export const isOurImage = (url: string) => idOf(url) !== null;

/** A call signed with the API secret. The secret itself is never sent. */
async function call(action: 'upload' | 'destroy', params: Record<string, string>, file?: Buffer) {
  const c = config();
  if (!c) throw new Error('Cloudinary is not set up');
  const signed: Record<string, string> = { ...params, timestamp: String(Math.floor(Date.now() / 1000)) };
  const text = Object.keys(signed).sort().map(k => `${k}=${signed[k]}`).join('&');
  const body = new FormData();
  for (const [k, v] of Object.entries({ ...signed, api_key: c.key, signature: createHash('sha1').update(text + c.secret).digest('hex') })) body.set(k, v);
  if (file) body.set('file', new Blob([new Uint8Array(file)], { type: 'image/webp' }), 'photo.webp');
  const res = await fetch(`${c.api}/${action}`, { method: 'POST', body, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Cloudinary ${action} failed with status ${res.status}: ${res.headers.get('x-cld-error') ?? ''}`);
  return c;
}

export async function uploadImage(webp: Buffer) {
  const id = `roomly/listings/${crypto.randomUUID()}`;
  const { photos } = await call('upload', { public_id: id }, webp);
  return `${photos}${id}.webp`;
}

// Best effort: a leftover file must not block changing or deleting a listing.
export async function removeImage(url: string | null | undefined) {
  const id = url ? idOf(url) : null;
  if (!id) return;
  try { await call('destroy', { public_id: id, invalidate: 'true' }); } catch (error) { console.error(`Photo ${id} was not deleted`, error); }
}
