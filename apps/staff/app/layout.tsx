import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/noto-sans-tamil/400.css';
import '@fontsource/noto-sans-tamil/600.css';
import '@fontsource/space-grotesk/700.css';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { Providers } from './providers';

export const metadata: Metadata = {
  title: { default: 'QBUZZ Counter', template: '%s · QBUZZ Counter' },
  description: 'Check and redeem QBUZZ vouchers at your branch.',
  robots: { index: false, follow: false },
  // Installed from Safari on iPhone: opens full screen with this name under the icon.
  appleWebApp: { capable: true, title: 'Counter', statusBarStyle: 'default' },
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
