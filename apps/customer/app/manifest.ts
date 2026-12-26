import type { MetadataRoute } from 'next';

/** Installable PWA manifest (offline support via a service worker is a Phase 1 item). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'QBUZZ',
    short_name: 'QBUZZ',
    description: 'Play, win and claim rewards at your favourite places.',
    start_url: '/',
    display: 'standalone',
    background_color: '#f7f6fb',
    theme_color: '#5634e6',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
