// Wardrobe photos: checked by their bytes (not the name or the client's content type), re-encoded to JPEG with every bit of
// metadata (EXIF, GPS, ICC) dropped, and stored under a random name. Storage is a local directory (a mounted volume) or any
// S3-compatible bucket. Files are only ever served through the API, after an ownership check: no public URLs.
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import sharp from 'sharp';
import { DeleteObjectsCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import type { Config } from './config.js';
import { AppError } from './http.js';

export interface Storage {
  put(key: string, body: Buffer, type: string): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  delete(keys: string[]): Promise<void>;
}

const ALLOWED = new Set(['jpeg', 'png', 'webp']);

/** Returns a clean JPEG, or throws 415 for anything that isn't a real JPEG, PNG or WebP image. */
export async function sanitise(input: Buffer): Promise<Buffer> {
  const refuse = () => new AppError(415, 'unsupported_media', 'Upload a JPEG, PNG or WebP photo.');
  let format: string | undefined;
  try { format = (await sharp(input, { limitInputPixels: 40e6 }).metadata()).format; } catch { /* not an image */ }
  if (!format || !ALLOWED.has(format)) throw refuse();
  return sharp(input, { limitInputPixels: 40e6 })
    .rotate() // apply the EXIF orientation before it is dropped
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 85, mozjpeg: true }) // sharp writes no metadata unless asked (no withMetadata())
    .toBuffer()
    .catch(() => { throw refuse(); }); // a real header with a broken or cut-off image behind it
}

export const photoKey = (uid: string) => `${uid}/${randomUUID()}.jpg`;

export function diskStorage(dir: string): Storage {
  const root = resolve(dir);
  const path = (key: string) => {
    const p = resolve(root, key);
    if (!p.startsWith(root + sep)) throw new Error('bad storage key'); // keys are made here, but never trust a path
    return p;
  };
  return {
    async put(key, body) { await mkdir(dirname(path(key)), { recursive: true }); await writeFile(path(key), body); },
    async get(key) { try { return await readFile(path(key)); } catch { return null; } },
    async delete(keys) { await Promise.all(keys.map(k => rm(path(k), { force: true }))); },
  };
}

export function s3Storage(c: Config): Storage {
  const s3 = new S3Client({ region: c.S3_REGION, ...(c.S3_ENDPOINT ? { endpoint: c.S3_ENDPOINT } : {}), forcePathStyle: c.S3_FORCE_PATH_STYLE,
    ...(c.S3_ACCESS_KEY_ID ? { credentials: { accessKeyId: c.S3_ACCESS_KEY_ID, secretAccessKey: c.S3_SECRET_ACCESS_KEY ?? '' } } : {}) });
  const Bucket = c.S3_BUCKET!;
  return {
    async put(Key, Body, ContentType) { await s3.send(new PutObjectCommand({ Bucket, Key, Body, ContentType })); },
    async get(Key) {
      try { return Buffer.from(await (await s3.send(new GetObjectCommand({ Bucket, Key }))).Body!.transformToByteArray()); }
      catch (e) { if ((e as { name?: string }).name === 'NoSuchKey') return null; throw e; }
    },
    async delete(keys) {
      for (let i = 0; i < keys.length; i += 1000) {
        await s3.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.slice(i, i + 1000).map(Key => ({ Key })) } }));
      }
    },
  };
}

export const createStorage = (c: Config): Storage => (c.STORAGE_DRIVER === 's3' ? s3Storage(c) : diskStorage(c.UPLOAD_DIR));
