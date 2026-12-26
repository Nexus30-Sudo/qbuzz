'use client';

import {
  DEFAULT_APPEARANCE,
  DEFAULT_SPIN_DURATION_MS,
  type Campaign,
  type CampaignAppearance,
  type Location,
} from '@qbuzz/contracts';
import { Alert, Button, Card, CardHeader, PageHeader, SelectField, TextField, cn } from '@qbuzz/ui';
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
import { PhonePreview } from '../../../../../components/phone-preview';
import {
  BrandColorFields,
  CelebrationChoices,
  ShineChoices,
  WheelStyleChoices,
  withStyle,
} from '../../../../../components/wheel-style-picker';
import {
  defaultSlices,
  DEMO_NOTICE,
  newSliceId,
  toBasisPoints,
  toSpinWinSetup,
  type Page,
  type SliceDraft,
} from '../../../../../lib/campaigns';

const MIN_SLICES = 4;
const MAX_SLICES = 12;

export default function NewCampaignPage() {
  const { tenantId } = useParams<{ tenantId: string }>();
  const router = useRouter();
  const { api, state } = useSession();
  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?status=active&limit=100`),
  );
  const [name, setName] = useState('');
  const [locationId, setLocationId] = useState('');
  const [slices, setSlices] = useState<SliceDraft[]>(defaultSlices);
  const [fallbackId, setFallbackId] = useState('');
  const [appearance, setAppearance] = useState<CampaignAppearance>(() => ({
    style: DEFAULT_APPEARANCE.style,
    effects: { ...DEFAULT_APPEARANCE.effects },
    shine: 'glossy',
  }));
  // One key per attempt: a double-click or retry cannot create two campaigns.
  const [idempotencyKey, setIdempotencyKey] = useState(() => api.newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const activeLocations = locations.data?.items ?? [];
  const chosenLocation = locationId || activeLocations[0]?.id || '';
  const noPrizeSlices = slices.filter((slice) => slice.prizeName.trim() === '');
  const fallback = noPrizeSlices.some((slice) => slice.id === fallbackId)
    ? fallbackId
    : (noPrizeSlices[0]?.id ?? '');
  const total = slices.reduce((sum, slice) => sum + (toBasisPoints(slice.chance) || 0), 0);
  const totalOk = total === 10_000;
  const wheelTheme = wheelThemeFor(appearance.style, appearance.brand);
  const wheelSlices = slices.map((slice) => ({ id: slice.id, label: slice.label || '…' }));
  const tenantName =
    state.status === 'signed-in'
      ? (state.session.memberships.find((m) => m.tenantId === tenantId)?.tenantName ?? '')
      : '';
  const locationName = activeLocations.find((item) => item.id === chosenLocation)?.name ?? '';

  function update(id: string, change: Partial<SliceDraft>) {
    setSlices((current) =>
      current.map((slice) => (slice.id === id ? { ...slice, ...change } : slice)),
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const campaign = await api.post<Campaign>(
        `/v1/tenants/${tenantId}/campaigns`,
        {
          name,
          locationId: chosenLocation,
          gameType: 'spin-win',
          spinWin: toSpinWinSetup(slices, fallback),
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

  const wheelErrors =
    error?.problem?.errors?.filter((item) => item.path.startsWith('body.spinWin')) ?? [];

  return (
    <>
      <PageHeader
        title="New Spin & Win campaign"
        description="Set the wheel, the odds and the demo prizes. Customers see every chance before they spin."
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

          <Card>
            <CardHeader
              title="Wheel"
              description="4 to 12 slices. Leave the prize empty for a no-prize slice."
            />
            <div className="flex flex-col gap-3 p-5">
              {wheelErrors.length > 0 ? (
                <Alert tone="danger" title="Check the wheel">
                  <ul className="list-disc pl-5">
                    {wheelErrors.map((item) => (
                      <li key={`${item.path}:${item.message}`}>{item.message}</li>
                    ))}
                  </ul>
                </Alert>
              ) : null}
              <ol className="flex flex-col gap-3">
                {slices.map((slice, index) => {
                  const hasPrize = slice.prizeName.trim() !== '';
                  return (
                    <li
                      key={slice.id}
                      className="grid grid-cols-2 items-end gap-3 rounded-lg border border-line p-3 sm:grid-cols-[1.4fr_0.7fr_1.4fr_0.7fr_auto]"
                    >
                      <TextField
                        label={`Slice ${index + 1} label`}
                        value={slice.label}
                        maxLength={40}
                        onChange={(event) => update(slice.id, { label: event.target.value })}
                      />
                      <TextField
                        label="Chance %"
                        inputMode="decimal"
                        value={slice.chance}
                        onChange={(event) => update(slice.id, { chance: event.target.value })}
                      />
                      <TextField
                        label="Prize (demo)"
                        placeholder="No prize"
                        value={slice.prizeName}
                        maxLength={80}
                        onChange={(event) => update(slice.id, { prizeName: event.target.value })}
                      />
                      <TextField
                        label="Stock"
                        inputMode="numeric"
                        disabled={!hasPrize}
                        value={hasPrize ? slice.stock : ''}
                        onChange={(event) => update(slice.id, { stock: event.target.value })}
                      />
                      <div className="flex items-center gap-2 pb-1">
                        <span
                          aria-hidden="true"
                          className="size-5 rounded-full border border-line"
                          style={{
                            backgroundColor: sliceSwatch(wheelTheme, index, slices.length),
                          }}
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={slices.length <= MIN_SLICES}
                          aria-label={`Remove slice ${index + 1}`}
                          onClick={() =>
                            setSlices((current) => current.filter((item) => item.id !== slice.id))
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ol>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={slices.length >= MAX_SLICES}
                  onClick={() =>
                    setSlices((current) => [
                      ...current,
                      {
                        id: newSliceId(),
                        label: 'Try again',
                        chance: '0',
                        prizeName: '',
                        stock: '',
                      },
                    ])
                  }
                >
                  Add slice
                </Button>
                <p
                  role="status"
                  className={cn('text-sm font-semibold', totalOk ? 'text-success' : 'text-danger')}
                >
                  Chances total {(total / 100).toFixed(2)}%
                  {totalOk ? '' : ' (must be exactly 100%)'}
                </p>
              </div>
              <SelectField
                label="When a prize runs out, land on"
                hint="Must be a no-prize slice. The wheel never re-spins."
                value={fallback}
                error={error?.fieldError('body.spinWin.fallbackSliceId')}
                onChange={(event) => setFallbackId(event.target.value)}
                options={noPrizeSlices.map((slice) => ({
                  value: slice.id,
                  label: slice.label || 'Unnamed slice',
                }))}
              />
            </div>
          </Card>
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
              {appearance.style === 'brand' && appearance.brand !== undefined ? (
                <div className="border-t border-line pt-5">
                  <h3 className="mb-1 text-base font-bold text-ink">Your brand colours</h3>
                  <BrandColorFields
                    value={appearance.brand}
                    onChange={(brand) => setAppearance((current) => ({ ...current, brand }))}
                  />
                </div>
              ) : null}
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
              <div className="border-t border-line pt-5">
                <h3 className="text-base font-bold text-ink">Celebration</h3>
                <p className="mt-1 mb-3 text-sm text-ink-muted">
                  What happens around the spin. Customers who prefer less motion always get a calm
                  version.
                </p>
                <CelebrationChoices
                  value={appearance.effects}
                  onChange={(effects) => setAppearance((current) => ({ ...current, effects }))}
                />
              </div>
            </div>
          </Card>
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
                className="flex items-center justify-center rounded-xl p-5"
                style={{ background: stageThemeFor(appearance.style, appearance.brand).background }}
              >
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
              </div>
              <p className="text-sm text-ink-muted">
                Style:{' '}
                <span className="font-semibold text-ink">{STYLE_INFO[appearance.style].name}</span>
              </p>
              <PhonePreview
                appearance={appearance}
                businessLine={[tenantName, locationName].filter(Boolean).join(' · ')}
                title={name.trim() || 'Your campaign'}
                slices={slices.map((slice) => ({
                  id: slice.id,
                  label: slice.label || '…',
                  oddsPercent: (toBasisPoints(slice.chance) || 0) / 100,
                  prizeName: slice.prizeName.trim() === '' ? null : slice.prizeName.trim(),
                }))}
                spinDurationMs={DEFAULT_SPIN_DURATION_MS}
                notice={DEMO_NOTICE}
              />
            </div>
          </Card>
        </aside>
      </form>
    </>
  );
}
