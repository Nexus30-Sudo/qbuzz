'use client';

import type { PlayOutcome, PlayView } from '@qbuzz/contracts';
import { Alert, Button, Logo, Skeleton } from '@qbuzz/ui';
import { PlayStage, rotationFor, wheelThemeFor, type StageResult } from '@qbuzz/ui/spin-wheel';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { playApi, toPlayError, type PlayError } from '../../../lib/play-api';

const AVAILABILITY_MESSAGES = {
  not_started: 'This campaign has not started yet. Come back soon!',
  paused: 'This campaign is paused right now. Please try again a little later.',
  ended: 'This campaign has ended. Thanks for playing!',
} as const;

const DEMO_NOTICE = 'Demo campaign: prizes are for testing and can’t be redeemed yet.';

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

function toResult(outcome: PlayOutcome, view: PlayView): StageResult {
  const slice = view.game.slices.find((item) => item.id === outcome.sliceId);
  if (outcome.isPrize) {
    return {
      sliceIndex: outcome.sliceIndex,
      isPrize: true,
      title: outcome.prizeName ?? slice?.label ?? 'A prize',
      note: outcome.demo ? 'This is a demo campaign, so the prize can’t be redeemed yet.' : '',
    };
  }
  return {
    sliceIndex: outcome.sliceIndex,
    isPrize: false,
    title: slice?.label ?? 'No prize',
    note: 'Come back tomorrow for another spin.',
  };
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
          const { style, brand } = loaded.appearance;
          const pointer = wheelThemeFor(style, brand).pointerAngle;
          setOutcome(stored);
          setRotation(rotationFor(stored.sliceIndex, loaded.game.slices.length, 0, 0, pointer));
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
      const count = current.game.slices.length;
      const pointer = wheelThemeFor(
        current.appearance.style,
        current.appearance.brand,
      ).pointerAngle;
      // Stop somewhere inside the chosen slice rather than always dead centre (looks natural).
      const offset = (Math.random() - 0.5) * 0.5 * (360 / count);
      setOutcome(result);
      setRotation((from) => rotationFor(result.sliceIndex, count, from, 5, pointer + offset));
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
  return (
    <main>
      <PlayStage
        appearance={view.appearance}
        businessLine={`${view.business.name} · ${view.location.name}`}
        title={view.campaign.name}
        slices={view.game.slices}
        spinDurationMs={view.game.spinDurationMs}
        phase={phase}
        rotation={rotation}
        result={outcome === null ? null : toResult(outcome, view)}
        canSpin={live}
        busy={busy}
        onSpin={() => void spin(view)}
        onSpinEnd={() => setPhase('done')}
        {...(view.campaign.demoMode ? { notice: DEMO_NOTICE } : {})}
      >
        {!live && outcome === null ? (
          <Alert tone="info" title="Not open right now">
            {
              AVAILABILITY_MESSAGES[
                view.campaign.availability as keyof typeof AVAILABILITY_MESSAGES
              ]
            }
          </Alert>
        ) : null}
        {spinError !== null ? (
          <Problem error={spinError} onRetry={() => setSpinError(null)} />
        ) : null}
      </PlayStage>
    </main>
  );
}
