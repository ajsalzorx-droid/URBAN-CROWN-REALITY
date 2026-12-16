import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: 'ROOMLY — Your Space. Your Budget.', short_name: 'ROOMLY',
    description: 'Find rooms, bed spaces and studios across Dubai.',
    start_url: '/', scope: '/', display: 'standalone', background_color: '#f5f3ed', theme_color: '#142d27', lang: 'en', categories: ['lifestyle', 'travel'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [{ name: 'Explore spaces', url: '/spaces' }, { name: 'Wishlist', url: '/wishlist' }],
  };
}
