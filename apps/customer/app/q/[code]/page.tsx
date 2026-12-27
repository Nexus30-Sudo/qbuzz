'use client';

import type { CustomerFeedback, CustomerVoucher, PlayOutcome, PlayView } from '@qbuzz/contracts';
import { Alert, Button, Logo, Skeleton } from '@qbuzz/ui';
import {
  BoxStage,
  ScratchStage,
  VisitFeedback,
  type FeedbackAnswers,
  type GameOutcome,
} from '@qbuzz/ui/games';
import {
  GAME_COPY,
  PlayStage,
  prefersReducedMotion,
  RewardStage,
  rotationFor,
  VouchersStage,
  wheelThemeFor,
  type ChanceRow,
  type StageResult,
  type TodaysSpin,
} from '@qbuzz/ui/spin-wheel';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { feedbackProblem, playApi, toPlayError, type PlayError } from '../../../lib/play-api';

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
 * game: the campaign's game (wheel, scratch card or boxes); reward: "You won" with today's voucher;
 * home: coming back another day (today's game and every voucher); voucher: one voucher opened from
 * the list.
 */
type Screen =
  { kind: 'game' } | { kind: 'reward' } | { kind: 'home' } | { kind: 'voucher'; index: number };

/** The first screen for a visit, from what the server knows about this phone. */
function firstScreen(view: PlayView): Screen {
  if ((view.play?.outcome?.voucher ?? null) !== null) return { kind: 'reward' };
  return view.vouchers.length > 0 ? { kind: 'home' } : { kind: 'game' };
}

/** Every slice's or result's chance, for Chances & rules. */
function chancesOf(view: PlayView): readonly ChanceRow[] {
  return view.game.type === 'spin-win' ? view.game.slices : view.game.results;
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
    note: GAME_COPY['spin-win'].tomorrow,
  };
}

/** What a scratch card or a box shows for the server's outcome. */
function toGameOutcome(outcome: PlayOutcome, view: PlayView): GameOutcome {
  const label =
    view.game.type === 'spin-win'
      ? undefined
      : view.game.results.find((item) => item.id === outcome.resultId)?.label;
  return outcome.isPrize
    ? { isPrize: true, title: outcome.prizeName ?? label ?? 'A prize', note: '' }
    : { isPrize: false, title: label ?? 'No prize', note: GAME_COPY[view.game.type].tomorrow };
}

/** Customers land here from a campaign QR code: /q/{code}. */
export default function PlayPage() {
  const { code } = useParams<{ code: string }>();
  const [view, setView] = useState<PlayView | null>(null);
  const [loadError, setLoadError] = useState<PlayError | null>(null);
  const [playError, setPlayError] = useState<PlayError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('idle');
  const [rotation, setRotation] = useState(0);
  const [outcome, setOutcome] = useState<PlayOutcome | null>(null);
  /** Today's game was played on an earlier visit: the card or box shows its result at once. */
  const [playedBefore, setPlayedBefore] = useState(false);
  /** The scratch card has cleared, or the box has opened, on this visit. */
  const [finished, setFinished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [vouchers, setVouchers] = useState<CustomerVoucher[]>([]);
  /** Today's session on this phone, once started: feedback is about this visit. */
  const [sessionId, setSessionId] = useState<string | null>(null);
  /** What this phone said about today's visit (private feedback, once per visit). */
  const [feedback, setFeedback] = useState<CustomerFeedback | null>(null);
  const [screen, setScreen] = useState<Screen>({ kind: 'game' });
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
        setSessionId(loaded.play?.sessionId ?? null);
        setFeedback(loaded.play?.feedback ?? null);
        setScreen(firstScreen(loaded));
        const stored = loaded.play?.outcome ?? null;
        if (stored !== null) {
          setOutcome(stored);
          outcomeRef.current = stored;
          setPlayedBefore(true);
          setPhase('done');
          if (isSpin(loaded)) {
            // Already played today: show the stored result where the wheel stopped.
            const { style, brand } = loaded.appearance;
            const pointer = wheelThemeFor(style, brand).pointerAngle;
            setRotation(rotationFor(stored.resultIndex, loaded.game.slices.length, 0, 0, pointer));
          }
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

  /** Asks the server to decide today's result (once: a retry gets the same one). */
  async function play(current: PlayView, choice?: number): Promise<PlayOutcome | null> {
    setBusy(true);
    setPlayError(null);
    try {
      const session = current.play ?? (await playApi.start(code));
      setSessionId(session.sessionId);
      const result = session.outcome ?? (await playApi.complete(code, session.sessionId, choice));
      setOutcome(result);
      outcomeRef.current = result;
      const won = result.voucher;
      if (won !== null) {
        setVouchers((list) => [won, ...list.filter((item) => item.issuedAt !== won.issuedAt)]);
      }
      return result;
    } catch (error) {
      setPlayError(toPlayError(error));
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function spin(current: SpinView) {
    // The server decides first; the wheel then turns to the slice it chose.
    const result = await play(current);
    if (result === null) return;
    const count = current.game.slices.length;
    const pointer = wheelThemeFor(current.appearance.style, current.appearance.brand).pointerAngle;
    // Stop somewhere inside the chosen slice rather than always dead centre (looks natural).
    const offset = (Math.random() - 0.5) * 0.5 * (360 / count);
    setRotation((from) => rotationFor(result.resultIndex, count, from, 5, pointer + offset));
    setPhase('spinning');
  }

  /** Sends the private feedback; the card shows the customer's own words once stored. */
  async function sendFeedback(answers: FeedbackAnswers) {
    if (sessionId === null) throw new Error(feedbackProblem(toPlayError(null)));
    try {
      setFeedback(await playApi.feedback(code, sessionId, answers));
    } catch (error) {
      throw new Error(feedbackProblem(toPlayError(error)));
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

  const live = view.campaign.availability === 'live';
  const copy = GAME_COPY[view.game.type];
  const businessLine = `${view.business.name} · ${view.location.name}`;
  const shared = {
    appearance: view.appearance,
    businessLine,
    campaignName: view.campaign.name,
    timeZone: view.location.timeZone,
    slices: chancesOf(view),
    copy,
    focusHeading: moved,
  };
  const playAlert =
    playError === null ? null : <Problem error={playError} onRetry={() => setPlayError(null)} />;
  const closedAlert =
    !live && outcome === null ? (
      <Alert tone="info" title="Not open right now">
        {AVAILABILITY_MESSAGES[view.campaign.availability as keyof typeof AVAILABILITY_MESSAGES]}
      </Alert>
    ) : null;
  const vouchersAction =
    vouchers.length > 0
      ? { label: `Your vouchers (${vouchers.length})`, onClick: () => go({ kind: 'home' }) }
      : undefined;
  const demo = view.campaign.demoMode ? { notice: DEMO_NOTICE } : {};
  // After the game, the same for everyone: private feedback, then the branch's review link.
  const visit =
    outcome === null || sessionId === null ? undefined : (
      <VisitFeedback
        appearance={view.appearance}
        businessName={view.business.name}
        feedback={feedback}
        reviewUrl={view.location.reviewUrl}
        onSend={sendFeedback}
      />
    );
  const afterVisit = visit === undefined ? {} : { after: visit };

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
          {...afterVisit}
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
    const today: TodaysSpin = !live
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
          spin={today}
          busy={busy}
          onSpin={() => {
            // The game is on screen before the server answers, so the wheel turns from the start.
            go({ kind: 'game' });
            if (isSpin(view)) void spin(view);
          }}
          onShow={(index) => go({ kind: 'voucher', index })}
          {...demo}
          {...afterVisit}
        >
          {playAlert}
        </VouchersStage>
      </main>
    );
  }

  const decided = outcome === null ? null : toGameOutcome(outcome, view);
  const prizeAction =
    outcome?.voucher === null || outcome?.voucher === undefined
      ? undefined
      : { label: 'Show my voucher', onClick: () => go({ kind: 'reward' }) };

  if (view.game.type === 'scratch-win') {
    return (
      <main>
        <ScratchStage
          appearance={view.appearance}
          businessLine={businessLine}
          title={view.campaign.name}
          results={view.game.results}
          revealPercent={view.game.revealPercent}
          result={decided}
          revealed={playedBefore}
          canPlay={live && (outcome === null || !playedBefore)}
          busy={busy}
          onPlay={() => void play(view)}
          onRevealed={() => setFinished(true)}
          {...(prizeAction === undefined ? {} : { prizeAction })}
          {...(finished || playedBefore ? afterVisit : {})}
          {...((finished || playedBefore) &&
          vouchersAction !== undefined &&
          prizeAction === undefined
            ? { footerAction: vouchersAction }
            : {})}
          {...demo}
        >
          {closedAlert}
          {playAlert}
        </ScratchStage>
      </main>
    );
  }

  if (view.game.type === 'mystery-box') {
    return (
      <main>
        <BoxStage
          appearance={view.appearance}
          businessLine={businessLine}
          title={view.campaign.name}
          results={view.game.results}
          boxCount={view.game.boxCount}
          choice={outcome?.choice ?? null}
          result={decided}
          opened={playedBefore}
          canPlay={live && outcome === null}
          busy={busy}
          onPick={(box) => void play(view, box)}
          onOpened={() => setFinished(true)}
          {...(prizeAction === undefined ? {} : { prizeAction })}
          {...(finished || playedBefore ? afterVisit : {})}
          {...((finished || playedBefore) &&
          vouchersAction !== undefined &&
          prizeAction === undefined
            ? { footerAction: vouchersAction }
            : {})}
          {...demo}
        >
          {closedAlert}
          {playAlert}
        </BoxStage>
      </main>
    );
  }

  const wheel: SpinView = view as SpinView;
  return (
    <main>
      <PlayStage
        appearance={wheel.appearance}
        businessLine={businessLine}
        title={wheel.campaign.name}
        slices={wheel.game.slices}
        spinDurationMs={wheel.game.spinDurationMs}
        phase={phase}
        rotation={rotation}
        result={outcome === null ? null : toResult(outcome, wheel)}
        canSpin={live}
        busy={busy}
        onSpin={() => void spin(wheel)}
        onSpinEnd={spinEnded}
        {...(phase === 'done' && vouchersAction !== undefined
          ? { footerAction: vouchersAction }
          : {})}
        {...(phase === 'done' ? afterVisit : {})}
        {...demo}
      >
        {closedAlert}
        {playAlert}
        {phase === 'done' && outcome !== null && outcome.voucher === null && vouchers.length > 0 ? (
          <Button variant="secondary" onClick={() => go({ kind: 'home' })}>
            Your vouchers ({vouchers.length})
          </Button>
        ) : null}
      </PlayStage>
    </main>
  );
}
