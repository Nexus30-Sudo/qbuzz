import { Logo } from '@qbuzz/ui';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-5 text-center">
      <div className="max-w-sm">
        <Logo size="lg" />
        <h1 className="mt-8 text-2xl font-bold text-ink">This link is not active</h1>
        <p className="mt-2 text-sm text-ink-muted">
          The campaign may have ended or the code may be mistyped. Ask the staff for a fresh code.
        </p>
        <Link href="/" className="mt-6 inline-block font-semibold text-brand hover:underline">
          Go to QBUZZ
        </Link>
      </div>
    </main>
  );
}
