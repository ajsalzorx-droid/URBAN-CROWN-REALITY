'use client';
import { MAX_IMAGE_BYTES } from '@/lib/constants';

const SIDE = 1600; // the size the server keeps (pages/api/admin/images.ts)

/** A phone photo of several MB becomes a few hundred KB before it is sent. A photo the browser cannot read is sent as it is, and the server decides. */
async function shrink(file: File): Promise<Blob> {
  try {
    const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, SIDE / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const small = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/webp', 0.9)); // Safari makes a PNG instead
    return small && small.size < file.size ? small : file;
  } catch { return file; }
}

export async function uploadPhoto(file: File): Promise<string> {
  const photo = await shrink(file);
  if (photo.size > MAX_IMAGE_BYTES) throw new Error('This photo is too large. Choose one of 4 MB or smaller');
  const body = new FormData();
  body.append('image', photo, 'photo');
  const res = await fetch('/api/admin/images', { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'The image could not be uploaded');
  return data.url;
}

/** Deletes an uploaded photo that was not saved with a property. The server keeps it when a property uses it. */
export const discardPhoto = (url: string) => fetch(`/api/admin/images?url=${encodeURIComponent(url)}`, { method: 'DELETE', keepalive: true });
