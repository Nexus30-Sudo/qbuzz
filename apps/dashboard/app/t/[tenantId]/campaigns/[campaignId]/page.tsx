'use client';

import {
  roleHasPermission,
  type CampaignAction,
  type Location,
  type QrCode,
} from '@qbuzz/contracts';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Skeleton,
  TextField,
} from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import {
  SHINE_INFO,
  sliceSwatch,
  SpinWheel,
  stageThemeFor,
  STYLE_INFO,
  wheelThemeFor,
} from '@qbuzz/ui/spin-wheel';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { LookAndFeelRow } from '../../../../../components/game-setup';
import { BudgetStatusCard } from '../../../../../components/prize-budget';
import { formatMoney } from '../../../../../lib/money';
import { describeEffects } from '../../../../../components/wheel-style-picker';
import {
  customerUrl,
  formatPercent,
  GAME_NAMES,
  oddsOf,
  STATUS_LABELS,
  STATUS_TONES,
  type Campaign,
  type Page,
} from '../../../../../lib/campaigns';

const ACTIONS: { action: CampaignAction; label: string; when: Campaign['status'][] }[] = [
  { action: 'publish', label: 'Publish', when: ['draft'] },
  { action: 'pause', label: 'Pause', when: ['published'] },
  { action: 'resume', label: 'Resume', when: ['paused'] },
  { action: 'end', label: 'End campaign', when: ['published', 'paused'] },
];

function QrImage({ code, label }: { code: string; label: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    void QRCode.toString(customerUrl(code), {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
    }).then((markup) => {
      if (!cancelled) setSvg(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`);
    });
    return () => {
      cancelled = true;
    };
  }, [code]);
  if (svg === null) return <Skeleton className="size-32" />;
  return (
    <div className="flex flex-col items-start gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- data: URL made in the browser; nothing for next/image to optimise */}
      <img
        src={svg}
        alt={`QR code for ${label}`}
        className="size-32 rounded-md border border-line bg-white p-1"
      />
      <a
        href={svg}
        download={`qbuzz-${label.replace(/[^\w-]+/g, '-')}.svg`}
        className="text-sm font-medium text-brand hover:underline"
      >
        Download SVG
      </a>
    </div>
  );
}

function NewQrForm({ onCreate }: { onCreate: (label: string, key: string) => Promise<void> }) {
  const { api } = useSession();
  const [label, setLabel] = useState('Counter');
  const [key, setKey] = useState(() => api.newIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onCreate(label, key);
      setKey(api.newIdempotencyKey());
    } catch (caught) {
      setError(caught instanceof ApiError ? caught : new ApiError(0, null));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      noValidate
      className="flex flex-wrap items-end gap-3 border-t border-line p-5"
    >
      <TextField
        label="Where will it go?"
        hint="e.g. Counter, Table 4, Entrance"
        value={label}
        maxLength={80}
        error={
          error?.fieldError('body.label') ??
          (error !== null && error.status !== 422 ? error.message : undefined)
        }
        onChange={(event) => setLabel(event.target.value)}
      />
      <Button type="submit" loading={busy} disabled={label.trim() === ''}>
        Create QR code
      </Button>
    </form>
  );
}

export default function CampaignPage() {
  const { tenantId, campaignId } = useParams<{ tenantId: string; campaignId: string }>();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const can = (permission: Parameters<typeof roleHasPermission>[1]) =>
    membership !== undefined && roleHasPermission(membership.role, permission);
  const path = `/v1/tenants/${tenantId}/campaigns/${campaignId}`;
  const campaign = useResource(`campaign:${campaignId}`, () => api.get<Campaign>(path));
  const qrCodes = useResource(`qr:${campaignId}`, () =>
    api.get<{ items: QrCode[] }>(`${path}/qr-codes`),
  );
  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?limit=100`),
  );
  const [busyAction, setBusyAction] = useState<CampaignAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  async function run(action: CampaignAction, current: Campaign) {
    if (
      action === 'end' &&
      !window.confirm('End this campaign? Customers will no longer be able to play.')
    )
      return;
    setBusyAction(action);
    setActionError(null);
    try {
      await api.post(`${path}/status`, { action }, { ifMatch: current.version });
    } catch (caught) {
      setActionError(
        caught instanceof ApiError && caught.status === 412
          ? 'Someone else changed this campaign. It has been refreshed — try again.'
          : caught instanceof ApiError
            ? caught.message
            : 'Could not change the campaign.',
      );
    } finally {
      setBusyAction(null);
      campaign.reload();
    }
  }

  async function setQrStatus(qr: QrCode) {
    setActionError(null);
    try {
      await api.patch(
        `${path}/qr-codes/${qr.id}`,
        { status: qr.status === 'active' ? 'disabled' : 'active' },
        { ifMatch: qr.version },
      );
    } catch {
      setActionError('Could not change the QR code. The list has been refreshed — try again.');
    } finally {
      qrCodes.reload();
    }
  }

  if (campaign.error !== undefined) {
    return (
      <Alert tone="danger" title="Could not load this campaign">
        {campaign.error.message}
      </Alert>
    );
  }
  const data = campaign.data;
  if (data === undefined) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-12" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  const location = locations.data?.items.find((item) => item.id === data.locationId);
  const prizeById = new Map(data.prizes.map((prize) => [prize.id, prize]));
  // The cost column shows once any prize has a cost (QB-111).
  const costed = data.prizes.some((prize) => prize.unitCostMinor !== null);
  const odds = oddsOf(data);
  // Wheel colours belong to Spin & Win; the other games get their look with their screens.
  const wheel = data.gameType === 'spin-win' ? data.spinWin : null;
  const actions = can('campaign.publish')
    ? ACTIONS.filter((item) => item.when.includes(data.status))
    : [];

  return (
    <>
      <PageHeader
        title={data.name}
        description={[GAME_NAMES[data.gameType], location?.name].filter(Boolean).join(' · ')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={STATUS_TONES[data.status]}>{STATUS_LABELS[data.status]}</Badge>
            {actions.map((item) => (
              <Button
                key={item.action}
                variant={
                  item.action === 'publish' || item.action === 'resume' ? 'primary' : 'secondary'
                }
                loading={busyAction === item.action}
                disabled={busyAction !== null}
                onClick={() => void run(item.action, data)}
              >
                {item.label}
              </Button>
            ))}
          </div>
        }
      />
      <p className="-mt-4 mb-6 text-sm">
        <Link href={`/t/${tenantId}/campaigns`} className="font-medium text-brand hover:underline">
          Back to campaigns
        </Link>
      </p>
      {data.demoMode ? (
        <Alert tone="info" title="Demo campaign" className="mb-6">
          Prize stock is simulated. Wins give practice vouchers that your staff can redeem in the
          QBUZZ Counter app, to rehearse before going live. Real rewards need customer verification,
          which comes in a later release.
        </Alert>
      ) : null}
      {actionError === null ? null : (
        <Alert tone="warning" title="Not changed" className="mb-6">
          {actionError}
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader
              title="Odds and prizes"
              description={
                wheel === null
                  ? 'Customers see these chances before they play.'
                  : 'Customers see these chances before they spin.'
              }
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-y border-line bg-surface-sunken text-ink-muted">
                  <tr>
                    <th scope="col" className="px-5 py-2 font-semibold">
                      {odds.heading}
                    </th>
                    <th scope="col" className="px-5 py-2 font-semibold">
                      Chance
                    </th>
                    <th scope="col" className="px-5 py-2 font-semibold">
                      Prize
                    </th>
                    <th scope="col" className="px-5 py-2 font-semibold">
                      Stock left
                    </th>
                    {costed ? (
                      <th scope="col" className="px-5 py-2 font-semibold">
                        Cost each
                      </th>
                    ) : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {odds.rows.map((slice, index) => {
                    const prize = slice.prizeId === null ? undefined : prizeById.get(slice.prizeId);
                    return (
                      <tr key={slice.id}>
                        <td className="px-5 py-3">
                          <span className="flex items-center gap-2 font-medium text-ink">
                            {wheel === null ? null : (
                              <span
                                aria-hidden="true"
                                className="size-3 rounded-full"
                                style={{
                                  backgroundColor: sliceSwatch(
                                    wheelThemeFor(data.appearance.style, data.appearance.brand),
                                    index,
                                    wheel.slices.length,
                                  ),
                                }}
                              />
                            )}
                            {slice.label}
                            {slice.id === odds.fallbackId ? (
                              <Badge tone="neutral">Fallback</Badge>
                            ) : null}
                          </span>
                        </td>
                        <td className="px-5 py-3 tabular-nums">
                          {formatPercent(slice.weightBasisPoints)}
                        </td>
                        <td className="px-5 py-3">
                          {prize?.name ?? <span className="text-ink-muted">No prize</span>}
                        </td>
                        <td className="px-5 py-3 tabular-nums">
                          {prize === undefined
                            ? '—'
                            : `${prize.stockRemaining} of ${prize.stockTotal}`}
                        </td>
                        {costed ? (
                          <td className="px-5 py-3 tabular-nums">
                            {prize?.unitCostMinor === null || prize === undefined
                              ? '—'
                              : formatMoney(prize.unitCostMinor, data.budget?.currency)}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="QR codes"
              description="Print one for each spot where customers will scan."
            />
            {qrCodes.data === undefined ? (
              <div className="p-5">
                <Skeleton className="h-32" />
              </div>
            ) : qrCodes.data.items.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  title="No QR codes yet"
                  description={
                    data.status === 'draft'
                      ? 'You can create codes now; they start working when you publish.'
                      : 'Create a code to let customers play.'
                  }
                />
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {qrCodes.data.items.map((qr) => (
                  <li key={qr.id} className="flex flex-wrap items-start gap-5 px-5 py-4">
                    <QrImage code={qr.code} label={qr.label} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 font-semibold text-ink">
                        {qr.label}
                        <Badge tone={qr.status === 'active' ? 'success' : 'neutral'}>
                          {qr.status === 'active' ? 'Active' : 'Disabled'}
                        </Badge>
                      </p>
                      <p className="mt-1 break-all font-mono text-xs text-ink-muted">
                        {customerUrl(qr.code)}
                      </p>
                    </div>
                    {can('qr.manage') ? (
                      <Button variant="secondary" size="sm" onClick={() => void setQrStatus(qr)}>
                        {qr.status === 'active' ? 'Disable' : 'Enable'}
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {can('qr.manage') && data.status !== 'ended' ? (
              <NewQrForm
                onCreate={async (label, key) => {
                  await api.post(`${path}/qr-codes`, { label }, { idempotencyKey: key });
                  qrCodes.reload();
                }}
              />
            ) : null}
          </Card>
        </div>

        <aside className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Results" />
            <dl className="grid grid-cols-2 gap-4 p-5">
              <div>
                <dt className="text-sm text-ink-muted">Plays</dt>
                <dd className="text-2xl font-bold tabular-nums text-ink">{data.stats.plays}</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-muted">Prizes won</dt>
                <dd className="text-2xl font-bold tabular-nums text-ink">{data.stats.wins}</dd>
              </div>
            </dl>
          </Card>
          {data.budget === null ? null : (
            <BudgetStatusCard budget={data.budget} prizes={data.prizes} />
          )}
          {wheel === null ? (
            data.gameType === 'spin-win' ? null : (
              <Card>
                <CardHeader title="Look and feel" />
                <div className="p-5">
                  <LookAndFeelRow
                    game={data.gameType}
                    appearance={data.appearance}
                    action={
                      can('campaign.edit') && data.status !== 'ended' ? (
                        <Link
                          href={`/t/${tenantId}/campaigns/${campaignId}/style`}
                          className="text-sm font-medium text-brand hover:underline"
                        >
                          Change style
                        </Link>
                      ) : undefined
                    }
                  />
                </div>
              </Card>
            )
          ) : (
            <Card>
              <CardHeader title="Wheel style" />
              <div className="flex flex-col gap-3 p-5">
                <div
                  className="flex items-center justify-center rounded-xl p-4"
                  style={{
                    background: stageThemeFor(data.appearance.style, data.appearance.brand)
                      .background,
                  }}
                >
                  <SpinWheel
                    wheelStyle={data.appearance.style}
                    {...(data.appearance.brand === undefined
                      ? {}
                      : { brandColors: data.appearance.brand })}
                    shine={data.appearance.shine ?? 'glossy'}
                    label="Campaign wheel"
                    rotation={0}
                    spinning={false}
                    durationMs={wheel.spinDurationMs}
                    slices={wheel.slices}
                  />
                </div>
                <div>
                  <p className="font-semibold text-ink">
                    {STYLE_INFO[data.appearance.style].name} ·{' '}
                    {SHINE_INFO[data.appearance.shine ?? 'glossy'].name}
                  </p>
                  <p className="text-sm text-ink-muted">
                    {describeEffects(data.appearance.effects)}
                  </p>
                </div>
                {can('campaign.edit') && data.status !== 'ended' ? (
                  <Link
                    href={`/t/${tenantId}/campaigns/${campaignId}/style`}
                    className="text-sm font-medium text-brand hover:underline"
                  >
                    Change style
                  </Link>
                ) : null}
              </div>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
