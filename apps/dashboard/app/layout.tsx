import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/600.css';
// Wheel styles: each loads only when a page uses it.
import '@fontsource/anton/400.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/playfair-display/700-italic.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/unbounded/800.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'QBUZZ Business', template: '%s · QBUZZ Business' },
  description: 'QBUZZ Business dashboard.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#5634e6',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
