'use client';

import type { CustomerVoucher, PlayOutcome, PlayView } from '@qbuzz/contracts';
import { Alert, Button, Logo, Skeleton } from '@qbuzz/ui';
import {
  PlayStage,
  prefersReducedMotion,
  RewardStage,
  rotationFor,
  VouchersStage,
  wheelThemeFor,
  type StageResult,
  type TodaysSpin,
} from '@qbuzz/ui/spin-wheel';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { playApi, toPlayError, type PlayError } from '../../../lib/play-api';

const AVAILABILITY_MESSAGES = {
  not_started: 'This campaign has not started yet. Come back soon!',
  paused: 'This campaign is paused right now. Please try again a little later.',
  ended: 'This campaign has ended. Thanks for playing!',
} as const;

const DEMO_NOTICE = 'Demo campaign: vouchers are for practice, not real rewards.';

/** How long the wheel and confetti stay up after a win before the voucher is shown. */
const VOUCHER_DELAY_MS = 1800;

type Phase = 'idle' | 'spinning' | 'done';

/** A campaign that plays Spin & Win. */
type SpinView = PlayView & { game: Extract<PlayView['game'], { type: 'spin-win' }> };
const isSpin = (view: PlayView): view is SpinView => view.game.type === 'spin-win';

/**
 * wheel: the Spin & Win stage; reward: "You won" with today's voucher; home: coming back another
 * day (today's spin and every voucher); voucher: one voucher opened from the list.
 */
type Screen =
  { kind: 'wheel' } | { kind: 'reward' } | { kind: 'home' } | { kind: 'voucher'; index: number };

/** The first screen for a visit, from what the server knows about this phone. */
function firstScreen(view: PlayView): Screen {
  if ((view.play?.outcome?.voucher ?? null) !== null) return { kind: 'reward' };
  return view.vouchers.length > 0 ? { kind: 'home' } : { kind: 'wheel' };
}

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

function toResult(outcome: PlayOutcome, view: SpinView): StageResult {
  const slice = view.game.slices.find((item) => item.id === outcome.resultId);
  if (outcome.isPrize) {
    return {
      sliceIndex: outcome.resultIndex,
      isPrize: true,
      title: outcome.prizeName ?? slice?.label ?? 'A prize',
      note: outcome.voucher === null ? '' : 'Your voucher is coming up…',
    };
  }
  return {
    sliceIndex: outcome.resultIndex,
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
  const [vouchers, setVouchers] = useState<CustomerVoucher[]>([]);
  const [screen, setScreen] = useState<Screen>({ kind: 'wheel' });
  /** True once the page has switched screens itself: the new screen's heading takes focus. */
  const [moved, setMoved] = useState(false);
  const outcomeRef = useRef<PlayOutcome | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function go(next: Screen) {
    setMoved(true);
    setScreen(next);
  }

  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );

  useEffect(() => {
    let cancelled = false;
    playApi.view(code).then(
      (loaded) => {
        if (cancelled) return;
        setView(loaded);
        setLoadError(null);
        setVouchers(loaded.vouchers);
        setScreen(firstScreen(loaded));
        const stored = loaded.play?.outcome ?? null;
        if (stored !== null && isSpin(loaded)) {
          // Already played today: show the stored result where the wheel stopped.
          const { style, brand } = loaded.appearance;
          const pointer = wheelThemeFor(style, brand).pointerAngle;
          setOutcome(stored);
          outcomeRef.current = stored;
          setRotation(rotationFor(stored.resultIndex, loaded.game.slices.length, 0, 0, pointer));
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

  async function spin(current: SpinView) {
    setBusy(true);
    setSpinError(null);
    try {
      // The server decides first; the wheel then turns to the slice it chose.
      const session = current.play ?? (await playApi.start(code));
      const result = session.outcome ?? (await playApi.complete(code, session.sessionId));
      const count = current.game.slices.length;
      const pointer = wheelThemeFor(
        current.appearance.style,
        current.appearance.brand,
      ).pointerAngle;
      // Stop somewhere inside the chosen slice rather than always dead centre (looks natural).
      const offset = (Math.random() - 0.5) * 0.5 * (360 / count);
      setOutcome(result);
      outcomeRef.current = result;
      const won = result.voucher;
      if (won !== null) {
        setVouchers((list) => [won, ...list.filter((item) => item.issuedAt !== won.issuedAt)]);
      }
      setRotation((from) => rotationFor(result.resultIndex, count, from, 5, pointer + offset));
      setPhase('spinning');
    } catch (error) {
      setSpinError(toPlayError(error));
    } finally {
      setBusy(false);
    }
  }

  function spinEnded() {
    setPhase('done');
    if (outcomeRef.current?.voucher === null || outcomeRef.current === null) return;
    // Let the wheel and confetti have their moment, then show the voucher.
    const delay = prefersReducedMotion() ? 0 : VOUCHER_DELAY_MS;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(() => go({ kind: 'reward' }), delay);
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

  if (!isSpin(view)) {
    // Scratch & Win and Mystery Box screens come after their designs are approved (QB-114).
    return (
      <Shell>
        <Alert tone="info" title="This game opens soon">
          {view.campaign.name} is being set up. Please check back a little later.
        </Alert>
      </Shell>
    );
  }

  const live = view.campaign.availability === 'live';
  const businessLine = `${view.business.name} · ${view.location.name}`;
  const shared = {
    appearance: view.appearance,
    businessLine,
    campaignName: view.campaign.name,
    timeZone: view.location.timeZone,
    slices: view.game.slices,
    focusHeading: moved,
  };
  const spinAlert =
    spinError === null ? null : <Problem error={spinError} onRetry={() => setSpinError(null)} />;

  if (screen.kind === 'reward' && outcome?.voucher !== null && outcome?.voucher !== undefined) {
    return (
      <main>
        <RewardStage
          {...shared}
          businessName={view.business.name}
          voucher={outcome.voucher}
          variant="won"
          otherVouchers={vouchers.length - 1}
          onShowAll={() => go({ kind: 'home' })}
        />
      </main>
    );
  }
  const opened = screen.kind === 'voucher' ? vouchers[screen.index] : undefined;
  if (opened !== undefined) {
    return (
      <main>
        <RewardStage
          {...shared}
          businessName={view.business.name}
          voucher={opened}
          variant="saved"
          onBack={() => go({ kind: 'home' })}
        />
      </main>
    );
  }
  if (screen.kind === 'home' || screen.kind === 'voucher') {
    const todaysSpin: TodaysSpin = !live
      ? {
          state: 'closed',
          message:
            AVAILABILITY_MESSAGES[view.campaign.availability as keyof typeof AVAILABILITY_MESSAGES],
        }
      : outcome !== null
        ? { state: 'used' }
        : { state: 'ready' };
    return (
      <main>
        <VouchersStage
          {...shared}
          vouchers={vouchers}
          spin={todaysSpin}
          busy={busy}
          onSpin={() => {
            // The wheel is on screen before the server answers, so it turns from the start.
            go({ kind: 'wheel' });
            void spin(view);
          }}
          onShow={(index) => go({ kind: 'voucher', index })}
          {...(view.campaign.demoMode ? { notice: DEMO_NOTICE } : {})}
        >
          {spinAlert}
        </VouchersStage>
      </main>
    );
  }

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
        onSpinEnd={spinEnded}
        {...(phase === 'done' && vouchers.length > 0
          ? {
              footerAction: {
                label: `Your vouchers (${vouchers.length})`,
                onClick: () => go({ kind: 'home' }),
              },
            }
          : {})}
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
        {spinAlert}
        {phase === 'done' && outcome !== null && outcome.voucher === null && vouchers.length > 0 ? (
          <Button variant="secondary" onClick={() => go({ kind: 'home' })}>
            Your vouchers ({vouchers.length})
          </Button>
        ) : null}
      </PlayStage>
    </main>
  );
}
