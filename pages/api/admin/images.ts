// Multer needs the raw Node.js request, which only pages/api gives (App Router handlers do not).
import multer from 'multer';
import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerSession } from 'next-auth';
import sharp from 'sharp';
import { isAdminToken } from '@/lib/admins';
import { adminAuthOptions } from '@/lib/auth';
import { MAX_IMAGE_BYTES } from '@/lib/constants';
import { photoInUse } from '@/lib/listings';
import { isOurImage, removeImage, storageReady, uploadImage } from '@/lib/storage';

export const config = { api: { bodyParser: false } };

const receive = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 0, parts: 2 },
}).single('image');

export default async function handler(req: NextApiRequest & { file?: Express.Multer.File }, res: NextApiResponse) {
  const fail = (status: number, error: string) => res.status(status).json({ error });
  if (req.method !== 'POST' && req.method !== 'DELETE') { res.setHeader('Allow', 'POST, DELETE'); return fail(405, 'Method not allowed'); }
  const session = await getServerSession(req, res, adminAuthOptions);
  if (!await isAdminToken({ admin: session?.admin, email: session?.user?.email })) return fail(401, 'Sign in as an admin first');
  if (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') return fail(403, 'Cross-site upload blocked');
  if (!storageReady()) return fail(503, 'Photos cannot be uploaded: CLOUDINARY_URL is missing or not complete. It needs the API key, API secret and cloud name. You can save without a photo');

  if (req.method === 'DELETE') { // a photo that was uploaded, but not saved with a property
    const { url } = req.query;
    if (typeof url !== 'string' || !isOurImage(url)) return fail(400, 'Invalid photo');
    if (await photoInUse(url)) return fail(409, 'A property uses this photo');
    await removeImage(url);
    return res.status(204).end();
  }

  try {
    await new Promise<void>((resolve, reject) => receive(req as never, res as never, err => (err ? reject(err) : resolve())));
  } catch (error) {
    const tooBig = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
    return tooBig ? fail(413, 'The image must be 4 MB or smaller') : fail(400, 'The upload could not be read');
  }
  if (!req.file) return fail(400, 'Choose an image');

  let webp: Buffer;
  try {
    // The real content decides the type, not the file name. Re-encoding also drops EXIF data such as GPS.
    const image = sharp(req.file.buffer, { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format ?? '')) return fail(415, 'Use a JPG, PNG or WebP image');
    webp = await image.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch { return fail(415, 'Use a JPG, PNG or WebP image'); }

  try { return res.status(201).json({ url: await uploadImage(webp) }); } catch (error) {
    console.error('Image upload failed', error);
    return fail(502, 'Cloudinary did not accept the image. Try again');
  }
}
