import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { absolute } from '@/lib/seo';

// The admin panel is left out on purpose: this file is public, and those pages already carry "noindex".
export default async function robots(): Promise<MetadataRoute.Robots> {
  await connection(); // the site address is only known when the server runs
  return { rules: { userAgent: '*', allow: '/', disallow: '/api/' }, sitemap: absolute('/sitemap.xml') };
}
