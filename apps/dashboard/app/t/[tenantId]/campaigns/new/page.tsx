'use client';

import {
  DEFAULT_APPEARANCE,
  DEFAULT_BOX_COUNT,
  DEFAULT_REVEAL_PERCENT,
  DEFAULT_SPIN_DURATION_MS,
  type Campaign,
  type CampaignAppearance,
  type GameType,
  type Location,
} from '@qbuzz/contracts';
import { Alert, Button, Card, CardHeader, PageHeader, SelectField, TextField } from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import {
  sliceSwatch,
  SpinWheel,
  stageThemeFor,
  STYLE_INFO,
  wheelThemeFor,
} from '@qbuzz/ui/spin-wheel';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ChanceEditor } from '../../../../../components/chance-editor';
import { PrizeBudgetCard } from '../../../../../components/prize-budget';
import {
  BoxCountField,
  GAME_STYLE_MOODS,
  GamePicker,
  GameThumb,
  LookAndFeelRow,
  RevealChoices,
} from '../../../../../components/game-setup';
import { PhonePreview, type PreviewGame } from '../../../../../components/phone-preview';
import {
  BrandColorFields,
  CelebrationChoices,
  ShineChoices,
  WheelStyleChoices,
  withStyle,
} from '../../../../../components/wheel-style-picker';
import {
  defaultResults,
  defaultSlices,
  DEMO_NOTICE,
  fallbackOf,
  MAX_RESULTS,
  MIN_RESULTS,
  previewChances,
  toResultsSetup,
  toSpinWinSetup,
  totalOf,
  type Page,
  type SliceDraft,
} from '../../../../../lib/campaigns';
import { budgetProblem, costProblem, parseMoney } from '../../../../../lib/money';

const MIN_SLICES = 4;
const MAX_SLICES = 12;

/** Where each game's settings go in the request, and where its errors come back. */
const FIELD: Record<GameType, 'spinWin' | 'scratchWin' | 'mysteryBox'> = {
  'spin-win': 'spinWin',
  'scratch-win': 'scratchWin',
  'mystery-box': 'mysteryBox',
};

export default function NewCampaignPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const router = useRouter();
  const { api, state } = useSession();
  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?status=active&limit=100`),
  );
  const [game, setGame] = useState<GameType>('spin-win');
  const [name, setName] = useState('');
  const [locationId, setLocationId] = useState('');
  const [slices, setSlices] = useState<SliceDraft[]>(defaultSlices);
  const [sliceFallback, setSliceFallback] = useState('');
  // Scratch & Win and Mystery Box share one list, so switching between them keeps it.
  const [results, setResults] = useState<SliceDraft[]>(defaultResults);
  const [resultFallback, setResultFallback] = useState('');
  const [revealPercent, setRevealPercent] = useState(DEFAULT_REVEAL_PERCENT);
  const [boxCount, setBoxCount] = useState(DEFAULT_BOX_COUNT);
  const [appearance, setAppearance] = useState<CampaignAppearance>(() => ({
    style: DEFAULT_APPEARANCE.style,
    effects: { ...DEFAULT_APPEARANCE.effects },
    shine: 'glossy',
  }));
  const [showStyles, setShowStyles] = useState(false);
  // The prize budget (QB-111): off by default; on, every prize needs its cost.
  const [budgetOn, setBudgetOn] = useState(false);
  const [budget, setBudget] = useState('');
  /** After a try, what was typed is checked as it changes, so a fixed field clears at once. */
  const [tried, setTried] = useState(false);
  // One key per attempt: a double-click or retry cannot create two campaigns.
  const [idempotencyKey, setIdempotencyKey] = useState(() => api.newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const activeLocations = locations.data?.items ?? [];
  const chosenLocation = locationId || activeLocations[0]?.id || '';
  const wheel = game === 'spin-win';
  const rows = wheel ? slices : results;
  const totalOk = totalOf(rows) === 10_000;
  const wheelTheme = wheelThemeFor(appearance.style, appearance.brand);
  const wheelSlices = slices.map((slice) => ({ id: slice.id, label: slice.label || '…' }));
  const tenantName =
    state.status === 'signed-in'
      ? (state.session.memberships.find((m) => m.tenantId === tenantId)?.tenantName ?? '')
      : '';
  const locationName = activeLocations.find((item) => item.id === chosenLocation)?.name ?? '';
  const field = FIELD[game];
  // A prize's cost error belongs beside that prize, not in the list above the rows.
  const costPath = new RegExp(
    `^body\\.${field}\\.(?:slices|results)\\.(\\d+)\\.prize\\.unitCostMinor$`,
  );
  const gameErrors =
    error?.problem?.errors?.filter(
      (item) => item.path.startsWith(`body.${field}`) && !costPath.test(item.path),
    ) ?? [];
  const budgetMinor = parseMoney(budget);
  const costErrors = new Map<number, string>();
  for (const item of error?.problem?.errors ?? []) {
    const index = costPath.exec(item.path)?.[1];
    if (index !== undefined) costErrors.set(Number(index), item.message);
  }
  if (tried) {
    rows.forEach((row, index) => {
      if (row.prizeName.trim() === '') return;
      const typed = costProblem(row.cost, budgetOn);
      const cost = parseMoney(row.cost);
      const tooDear =
        budgetOn && budgetMinor !== null && cost !== null && cost > budgetMinor
          ? 'This prize costs more than the whole budget, so nobody could win it'
          : undefined;
      const problem = typed ?? tooDear;
      if (problem === undefined) costErrors.delete(index);
      else costErrors.set(index, problem);
    });
  }
  const budgetError = budgetOn
    ? ((tried ? budgetProblem(budget) : undefined) ?? error?.fieldError('body.prizeBudgetMinor'))
    : undefined;
  const previewGame: PreviewGame =
    game === 'spin-win'
      ? { type: game, spinDurationMs: DEFAULT_SPIN_DURATION_MS }
      : game === 'scratch-win'
        ? { type: game, revealPercent }
        : { type: game, boxCount };

  function settings() {
    if (game === 'spin-win') {
      return { gameType: game, spinWin: toSpinWinSetup(slices, fallbackOf(slices, sliceFallback)) };
    }
    const chances = toResultsSetup(results, fallbackOf(results, resultFallback));
    return game === 'scratch-win'
      ? { gameType: game, scratchWin: { ...chances, revealPercent } }
      : { gameType: game, mysteryBox: { ...chances, boxCount } };
  }

  /** What was typed for costs and the budget, checked before anything is sent. */
  function typedProblems(): boolean {
    const costs = rows.some(
      (row) =>
        row.prizeName.trim() !== '' &&
        (costProblem(row.cost, budgetOn) !== undefined ||
          (budgetOn && budgetMinor !== null && (parseMoney(row.cost) ?? 0) > budgetMinor)),
    );
    return costs || (budgetOn && budgetProblem(budget) !== undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTried(true);
    if (typedProblems()) return;
    setBusy(true);
    setError(null);
    try {
      const campaign = await api.post<Campaign>(
        `/v1/tenants/${tenantId}/campaigns`,
        {
          name,
          locationId: chosenLocation,
          ...settings(),
          ...(budgetOn && budgetMinor !== null ? { prizeBudgetMinor: budgetMinor } : {}),
          appearance,
        },
        { idempotencyKey },
      );
      router.push(`/t/${tenantId}/campaigns/${campaign.id}`);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, null));
      setIdempotencyKey(api.newIdempotencyKey());
      setBusy(false);
    }
  }

  const styleExtras = (
    <>
      {appearance.style === 'brand' && appearance.brand !== undefined ? (
        <div className="border-t border-line pt-5">
          <h3 className="mb-1 text-base font-bold text-ink">Your brand colours</h3>
          <BrandColorFields
            value={appearance.brand}
            onChange={(brand) => setAppearance((current) => ({ ...current, brand }))}
          />
        </div>
      ) : null}
      {wheel ? (
        <div className="border-t border-line pt-5">
          <h3 className="text-base font-bold text-ink">Shine</h3>
          <p className="mt-1 mb-3 text-sm text-ink-muted">
            How shiny the wheel looks. Words stay easy to read at every level: a thin outline
            appears only where the shine needs it.
          </p>
          <div className="max-w-sm">
            <ShineChoices
              value={appearance.shine ?? 'glossy'}
              onChange={(shine) => setAppearance((current) => ({ ...current, shine }))}
              style={appearance.style}
              brand={appearance.brand}
              slices={wheelSlices}
            />
          </div>
        </div>
      ) : null}
      <div className="border-t border-line pt-5">
        <h3 className="text-base font-bold text-ink">Celebration</h3>
        <p className="mt-1 mb-3 text-sm text-ink-muted">
          What happens around the game. Customers who prefer less motion always get a calm version.
        </p>
        <CelebrationChoices
          game={game}
          value={appearance.effects}
          onChange={(effects) => setAppearance((current) => ({ ...current, effects }))}
        />
      </div>
    </>
  );

  return (
    <>
      <PageHeader
        title="New campaign"
        description="Choose a game, then set its chances and demo prizes. Customers see every chance before they play."
        actions={
          <Link
            href={`/t/${tenantId}/campaigns`}
            className="text-sm font-medium text-brand hover:underline"
          >
            Back to campaigns
          </Link>
        }
      />
      <form
        onSubmit={(event) => void submit(event)}
        noValidate
        className="grid gap-6 lg:grid-cols-[1fr_22rem]"
      >
        <div className="flex min-w-0 flex-col gap-6">
          {error !== null && error.status !== 422 ? (
            <Alert tone="danger" title="Could not create the campaign">
              {error.message}
            </Alert>
          ) : null}
          {costErrors.size > 0 ? (
            <Alert tone="danger" title="Not saved yet">
              {costErrors.size === 1 ? 'One prize needs' : `${costErrors.size} prizes need`} a look.
              The budget is kept as you typed it.
            </Alert>
          ) : null}
          <Card>
            <CardHeader
              title="Choose a game"
              description="Prizes, chances, vouchers and the counter app work the same way in every game."
            />
            <div className="p-5">
              <GamePicker
                value={game}
                onChange={(next) => {
                  setGame(next);
                  setError(null);
                }}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Basics" />
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              <TextField
                label="Campaign name"
                required
                value={name}
                error={error?.fieldError('body.name')}
                onChange={(event) => setName(event.target.value)}
              />
              <SelectField
                label="Location"
                hint="The QR codes go here"
                required
                value={chosenLocation}
                error={error?.fieldError('body.locationId')}
                onChange={(event) => setLocationId(event.target.value)}
                options={activeLocations.map((location) => ({
                  value: location.id,
                  label: location.name,
                }))}
              />
            </div>
          </Card>

          {game === 'spin-win' ? (
            <Card>
              <CardHeader
                title="Wheel"
                description="4 to 12 slices. Leave the prize empty for a no-prize slice."
              />
              <div className="p-5">
                <ChanceEditor
                  rows={slices}
                  onChange={setSlices}
                  rowLabel={(index) => `Slice ${index + 1} label`}
                  noun="slice"
                  min={MIN_SLICES}
                  max={MAX_SLICES}
                  addLabel="Add slice"
                  swatch={(index) => sliceSwatch(wheelTheme, index, slices.length)}
                  fallbackId={sliceFallback}
                  onFallbackChange={setSliceFallback}
                  fallbackLabel="When a prize runs out, land on"
                  fallbackHint="Must be a no-prize slice. The wheel never re-spins."
                  fallbackError={error?.fieldError('body.spinWin.fallbackSliceId')}
                  errors={gameErrors}
                  errorTitle="Check the wheel"
                  costs={{ required: budgetOn, errors: costErrors }}
                />
              </div>
            </Card>
          ) : null}

          {game === 'mystery-box' ? (
            <Card>
              <CardHeader
                title="How many boxes"
                description="3 to 8. Customers pick one and open it."
              />
              <div className="p-5">
                <BoxCountField value={boxCount} onChange={setBoxCount} />
              </div>
            </Card>
          ) : null}

          {game === 'spin-win' ? null : (
            <Card>
              <CardHeader
                title={game === 'scratch-win' ? 'What the card can show' : 'What can be inside'}
                description={`2 to 12 results. Leave the prize empty for a no-prize result. Customers see every chance before they ${game === 'scratch-win' ? 'scratch' : 'pick'}.`}
              />
              <div className="flex flex-col gap-4 p-5">
                <ChanceEditor
                  rows={results}
                  onChange={setResults}
                  rowLabel={(index) =>
                    `Result ${index + 1} · ${game === 'scratch-win' ? 'shown on the card' : 'shown in the box'}`
                  }
                  noun="result"
                  min={MIN_RESULTS}
                  max={MAX_RESULTS}
                  addLabel="Add a result"
                  fallbackId={resultFallback}
                  onFallbackChange={setResultFallback}
                  fallbackLabel="When a prize runs out, show"
                  fallbackHint={`Must be a no-prize result. The ${game === 'scratch-win' ? 'card' : 'box'} is never drawn again.`}
                  fallbackError={error?.fieldError(`body.${field}.fallbackResultId`)}
                  errors={gameErrors}
                  errorTitle={game === 'scratch-win' ? 'Check the card' : 'Check the boxes'}
                  stacked
                  costs={{ required: budgetOn, errors: costErrors }}
                />
                {game === 'mystery-box' ? (
                  <Alert tone="info" title="Every box has the same chances">
                    The box a customer opens never changes what they get, and the other boxes are
                    never opened to show what they “had”.
                  </Alert>
                ) : null}
              </div>
            </Card>
          )}

          <PrizeBudgetCard
            on={budgetOn}
            onToggle={setBudgetOn}
            budget={budget}
            onBudgetChange={setBudget}
            error={budgetError}
            rows={rows}
          />

          {game === 'scratch-win' ? (
            <Card>
              <CardHeader
                title="When the card clears"
                description="Customers scratch this much, then the rest clears by itself. “Reveal it all” is always there for anyone who can’t scratch."
              />
              <div className="p-5">
                <RevealChoices value={revealPercent} onChange={setRevealPercent} />
              </div>
            </Card>
          ) : null}

          {game === 'spin-win' ? (
            <Card>
              <CardHeader
                title="Look and feel"
                description="How the wheel looks and feels to customers. Odds, prizes and stock stay exactly the same whichever style you choose."
              />
              <div className="flex flex-col gap-6 p-5">
                <WheelStyleChoices
                  value={appearance.style}
                  onChange={(style) => setAppearance((current) => withStyle(current, style))}
                  slices={wheelSlices}
                  brand={appearance.brand}
                  shine={appearance.shine ?? 'glossy'}
                />
                {styleExtras}
              </div>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Look and feel" />
              <div className="flex flex-col gap-6 p-5">
                <LookAndFeelRow
                  game={game}
                  appearance={appearance}
                  action={
                    <button
                      type="button"
                      aria-expanded={showStyles}
                      onClick={() => setShowStyles((value) => !value)}
                      className="self-start text-sm font-bold text-brand hover:underline"
                    >
                      {showStyles ? 'Done' : 'Change style'}
                    </button>
                  }
                />
                {showStyles ? (
                  <>
                    <WheelStyleChoices
                      value={appearance.style}
                      onChange={(style) => setAppearance((current) => withStyle(current, style))}
                      slices={wheelSlices}
                      brand={appearance.brand}
                      preview={(style, colors) => (
                        <GameThumb game={game} style={style} brand={colors} width={200} />
                      )}
                      moods={GAME_STYLE_MOODS}
                    />
                    {styleExtras}
                  </>
                ) : null}
              </div>
            </Card>
          )}
          <div>
            <Button type="submit" loading={busy} disabled={!totalOk || name.trim().length < 2}>
              Create draft
            </Button>
          </div>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <Card>
            <CardHeader title="Preview" description="What customers will see" />
            <div className="flex flex-col gap-4 p-5">
              <div
                className="flex min-h-48 items-center justify-center rounded-xl p-5"
                style={{ background: stageThemeFor(appearance.style, appearance.brand).background }}
              >
                {game === 'spin-win' ? (
                  <SpinWheel
                    wheelStyle={appearance.style}
                    {...(appearance.brand === undefined ? {} : { brandColors: appearance.brand })}
                    shine={appearance.shine ?? 'glossy'}
                    label="Wheel preview"
                    rotation={0}
                    spinning={false}
                    durationMs={4000}
                    slices={wheelSlices}
                  />
                ) : (
                  <GameThumb
                    game={game}
                    style={appearance.style}
                    brand={appearance.brand}
                    width={230}
                  />
                )}
              </div>
              <p className="text-sm text-ink-muted">
                Style:{' '}
                <span className="font-semibold text-ink">{STYLE_INFO[appearance.style].name}</span>
              </p>
              <PhonePreview
                appearance={appearance}
                businessLine={[tenantName, locationName].filter(Boolean).join(' · ')}
                title={name.trim() || 'Your campaign'}
                slices={previewChances(rows)}
                game={previewGame}
                notice={DEMO_NOTICE}
              />
            </div>
          </Card>
        </aside>
      </form>
    </>
  );
}
