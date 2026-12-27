import type { MetadataRoute } from 'next';

/**
 * Lets staff put the counter on a phone's home screen, where it opens full screen like an app.
 * Browsers offer this only over HTTPS (or on localhost), so it works once the counter is hosted.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'QBUZZ Counter',
    short_name: 'Counter',
    description: 'Check and redeem QBUZZ vouchers at your branch.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7f6fb',
    theme_color: '#5634e6',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
