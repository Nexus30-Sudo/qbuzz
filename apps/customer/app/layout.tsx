import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/600.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'QBUZZ', template: '%s · QBUZZ' },
  description: 'QBUZZ Customer app.',
};

export const viewport: Viewport = {
  themeColor: '#5634e6',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
