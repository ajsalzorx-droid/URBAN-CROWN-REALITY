import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Wishlist } from './wishlist';

export const metadata: Metadata = { title: 'Wishlist', robots: { index: false } };

export default async function WishlistPage() {
  await connection(); // rendered per request, because the security policy needs a fresh nonce
  return <Wishlist />;
}
