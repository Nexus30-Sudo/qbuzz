'use client';

import type { PlayOutcome, PlayView } from '@qbuzz/contracts';
import { Alert, Button, Logo, Skeleton } from '@qbuzz/ui';
import { rotationFor, SpinWheel } from '@qbuzz/ui/spin-wheel';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { playApi, toPlayError, type PlayError } from '../../../lib/play-api';

const AVAILABILITY_MESSAGES = {
  not_started: 'This campaign has not started yet. Come back soon!',
  paused: 'This campaign is paused right now. Please try again a little later.',
  ended: 'This campaign has ended. Thanks for playing!',
} as const;

type Phase = 'idle' | 'spinning' | 'done';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col gap-5 bg-canvas px-4 pt-5 pb-10">
      <Logo className="self-start" />
      {children}
    </main>
  );
}

function Problem({ error, onRetry }: { error: PlayError; onRetry: () => void }) {
  if (error.status === 404 || error.status === 410) {
    return (
      <Alert
        tone="warning"
        title={error.status === 404 ? 'We could not find this code' : 'This code is not active'}
      >
        {error.status === 404
          ? 'Check that you scanned the whole QR code, or ask the staff for help.'
          : 'This QR code is no longer in use. Ask the staff for a current one.'}
      </Alert>
    );
  }
  return (
    <Alert tone="danger" title="Something went wrong">
      <p>{error.message}</p>
      <Button className="mt-3" variant="secondary" size="sm" onClick={onRetry}>
        Try again
      </Button>
    </Alert>
  );
}

function Result({ outcome, view }: { outcome: PlayOutcome; view: PlayView }) {
  if (outcome.isPrize) {
    return (
      <div className="rounded-xl border border-success/30 bg-success-soft p-5 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-success">You won</p>
        <p className="mt-1 text-2xl font-bold text-ink">{outcome.prizeName}</p>
        {outcome.demo ? (
          <p className="mt-2 text-sm text-ink-muted">
            This is a demo campaign, so the prize can&apos;t be redeemed yet.
          </p>
        ) : null}
      </div>
    );
  }
  const slice = view.game.slices.find((item) => item.id === outcome.sliceId);
  return (
    <div className="rounded-xl border border-line bg-surface p-5 text-center">
      <p className="text-xl font-bold text-ink">{slice?.label ?? 'No prize'}</p>
      <p className="mt-1 text-ink-muted">
        No prize this time. Come back tomorrow for another spin!
      </p>
    </div>
  );
}

/** Customers land here from a campaign QR code: /q/{code}. */
export default function PlayPage() {
  const { code } = useParams<{ code: string }>();
  const [view, setView] = useState<PlayView | null>(null);
  const [loadError, setLoadError] = useState<PlayError | null>(null);
  const [spinError, setSpinError] = useState<PlayError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [rotation, setRotation] = useState(0);
  const [outcome, setOutcome] = useState<PlayOutcome | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    playApi.view(code).then(
      (loaded) => {
        if (cancelled) return;
        setView(loaded);
        setLoadError(null);
        const stored = loaded.play?.outcome ?? null;
        if (stored !== null) {
          // Already played today: show the stored result where the wheel stopped.
          setOutcome(stored);
          setRotation(rotationFor(stored.sliceIndex, loaded.game.slices.length, 0, 0));
          setPhase('done');
        }
      },
      (error: unknown) => {
        if (!cancelled) setLoadError(toPlayError(error));
      },
    );
    return () => {
      cancelled = true;
    };
  }, [code, attempt]);

  async function spin(current: PlayView) {
    setBusy(true);
    setSpinError(null);
    try {
      // The server decides first; the wheel then turns to the slice it chose.
      const session = current.play ?? (await playApi.start(code));
      const result = session.outcome ?? (await playApi.spin(code, session.sessionId));
      setOutcome(result);
      setRotation((from) => rotationFor(result.sliceIndex, current.game.slices.length, from));
      setPhase('spinning');
    } catch (error) {
      setSpinError(toPlayError(error));
    } finally {
      setBusy(false);
    }
  }

  if (loadError !== null) {
    return (
      <Shell>
        <Problem error={loadError} onRetry={() => setAttempt((value) => value + 1)} />
      </Shell>
    );
  }
  if (view === null) {
    return (
      <Shell>
        <Skeleton className="h-16" />
        <Skeleton className="aspect-square w-full" />
      </Shell>
    );
  }

  const live = view.campaign.availability === 'live';
  const status =
    phase === 'spinning'
      ? 'Spinning…'
      : phase === 'done' && outcome !== null
        ? outcome.isPrize
          ? `You won ${outcome.prizeName ?? 'a prize'}.`
          : (view.game.slices.find((slice) => slice.id === outcome.sliceId)?.accessibleLabel ??
            'No prize this time.')
        : '';

  return (
    <Shell>
      <header>
        <p className="text-sm font-semibold text-brand">
          {view.business.name} · {view.location.name}
        </p>
        <h1 className="mt-1 text-2xl font-bold text-ink">{view.campaign.name}</h1>
      </header>

      {view.campaign.demoMode ? (
        <p className="rounded-lg bg-honey-100 px-3 py-2 text-sm text-ink">
          Demo campaign: prizes are for testing and can&apos;t be redeemed yet.
        </p>
      ) : null}
      {!live && outcome === null ? (
        <Alert tone="info" title="Not open right now">
          {AVAILABILITY_MESSAGES[view.campaign.availability as keyof typeof AVAILABILITY_MESSAGES]}
        </Alert>
      ) : null}

      {view.game.slices.length > 0 ? (
        <SpinWheel
          label="Prize wheel"
          slices={view.game.slices}
          rotation={rotation}
          spinning={phase === 'spinning'}
          durationMs={view.game.spinDurationMs}
          onSpinEnd={() => setPhase('done')}
        />
      ) : null}

      <p role="status" aria-live="polite" className="sr-only">
        {status}
      </p>
      {spinError !== null ? <Problem error={spinError} onRetry={() => setSpinError(null)} /> : null}
      {phase === 'done' && outcome !== null ? <Result outcome={outcome} view={view} /> : null}
      {live && phase === 'idle' ? (
        <Button size="lg" className="w-full" loading={busy} onClick={() => void spin(view)}>
          Spin the wheel
        </Button>
      ) : null}

      {view.game.slices.length > 0 ? (
        <details className="rounded-lg border border-line bg-surface p-4 text-sm text-ink-muted">
          <summary className="cursor-pointer font-semibold text-ink">Chances and rules</summary>
          <table className="mt-3 w-full">
            <caption className="sr-only">Chance of landing on each slice</caption>
            <tbody>
              {view.game.slices.map((slice) => (
                <tr key={slice.id} className="border-b border-line last:border-0">
                  <th scope="row" className="py-1.5 text-left font-medium text-ink">
                    {slice.label}
                  </th>
                  <td className="py-1.5 text-right tabular-nums">
                    {slice.oddsPercent.toLocaleString('en-IN', { maximumFractionDigits: 2 })}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3">
            Free promotional game: no purchase, payment or bet is needed, and nothing can be cashed
            out. One spin per phone per day. Our server decides the result when you tap Spin; when a
            prize runs out, the wheel lands on a no-prize slice instead.
          </p>
        </details>
      ) : null}
    </Shell>
  );
}
