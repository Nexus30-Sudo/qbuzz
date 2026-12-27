'use client';

import {
  roleHasPermission,
  type BrandColors,
  type CampaignAppearance,
  type Location,
} from '@qbuzz/contracts';
import { Alert, Button, Card, PageHeader, Skeleton } from '@qbuzz/ui';
import { ApiError } from '@qbuzz/ui/api';
import { useResource, useSession } from '@qbuzz/ui/session';
import { STYLE_INFO } from '@qbuzz/ui/spin-wheel';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { GAME_STYLE_MOODS, GameThumb } from '../../../../../../components/game-setup';
import { PhonePreview, type PreviewGame } from '../../../../../../components/phone-preview';
import {
  BrandColorFields,
  CelebrationChoices,
  ShineChoices,
  WheelStyleChoices,
  withStyle,
} from '../../../../../../components/wheel-style-picker';
import { DEMO_NOTICE, oddsOf, type Campaign, type Page } from '../../../../../../lib/campaigns';

const EFFECT_KEYS = ['lights', 'confetti', 'sound', 'vibration'] as const;

const COLOR_KEYS = ['main', 'second', 'highlight'] as const;

function sameBrand(a: BrandColors | undefined, b: BrandColors | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  return COLOR_KEYS.every((key) => a[key].toLowerCase() === b[key].toLowerCase());
}

function sameAppearance(a: CampaignAppearance, b: CampaignAppearance): boolean {
  return (
    a.style === b.style &&
    (a.shine ?? 'glossy') === (b.shine ?? 'glossy') &&
    EFFECT_KEYS.every((key) => a.effects[key] === b.effects[key]) &&
    sameBrand(a.brand, b.brand)
  );
}

function saveProblem(caught: unknown): string {
  if (caught instanceof ApiError && caught.status === 412)
    return 'Someone else changed this campaign. It has been refreshed: check the style and save again.';
  if (caught instanceof ApiError && caught.status === 409)
    return 'This campaign has ended, so its style can no longer change.';
  return caught instanceof ApiError ? caught.message : 'Could not save the style. Try again.';
}

/** What the phone preview plays for a campaign. */
function previewGameOf(campaign: Campaign): PreviewGame {
  switch (campaign.gameType) {
    case 'spin-win':
      return { type: campaign.gameType, spinDurationMs: campaign.spinWin.spinDurationMs };
    case 'scratch-win':
      return { type: campaign.gameType, revealPercent: campaign.scratchWin.revealPercent };
    case 'mystery-box':
      return { type: campaign.gameType, boxCount: campaign.mysteryBox.boxCount };
  }
}

/**
 * Pick how a campaign's game looks and feels: the wheel, the scratch card or the boxes. Odds and
 * prizes are not touched.
 */
export default function StylePage() {
  const { tenantId, campaignId } = useParams<{ tenantId: string; campaignId: string }>();
  const { state, api } = useSession();
  const membership =
    state.status === 'signed-in'
      ? state.session.memberships.find((m) => m.tenantId === tenantId)
      : undefined;
  const canEdit = membership !== undefined && roleHasPermission(membership.role, 'campaign.edit');
  const path = `/v1/tenants/${tenantId}/campaigns/${campaignId}`;
  const campaign = useResource(`campaign:${campaignId}`, () => api.get<Campaign>(path));
  const locations = useResource(`locations:${tenantId}`, () =>
    api.get<Page<Location>>(`/v1/tenants/${tenantId}/locations?limit=100`),
  );
  const [draft, setDraft] = useState<CampaignAppearance | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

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
        <Skeleton className="h-96" />
      </div>
    );
  }

  const game = data.gameType;
  const odds = oddsOf(data);
  const slices = odds.rows.map((row) => ({ id: row.id, label: row.label }));
  const heading = game === 'spin-win' ? 'Wheel style' : 'Look and feel';
  const thing =
    game === 'spin-win'
      ? 'the wheel looks'
      : game === 'scratch-win'
        ? 'the card looks'
        : 'the boxes look';
  const ended = data.status === 'ended';
  const locked = ended || !canEdit;
  const chosen = draft ?? data.appearance;
  const dirty = draft !== null && !sameAppearance(draft, data.appearance);
  const prizeById = new Map(data.prizes.map((prize) => [prize.id, prize]));
  const locationName = locations.data?.items.find((item) => item.id === data.locationId)?.name;

  function choose(next: CampaignAppearance) {
    setDraft(next);
    setSaved('');
    setProblem(null);
  }

  async function save(current: Campaign, appearance: CampaignAppearance) {
    setSaving(true);
    setSaved('');
    setProblem(null);
    try {
      await api.put(`${path}/appearance`, appearance, { ifMatch: current.version });
      setDraft(null);
      setSaved(`Saved. Customers will see ${STYLE_INFO[appearance.style].name}.`);
    } catch (caught) {
      setProblem(saveProblem(caught));
    } finally {
      setSaving(false);
      campaign.reload();
    }
  }

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap gap-1.5 text-sm text-ink-muted">
        <Link href={`/t/${tenantId}/campaigns`} className="font-medium text-brand hover:underline">
          Campaigns
        </Link>
        <span aria-hidden="true">/</span>
        <Link
          href={`/t/${tenantId}/campaigns/${campaignId}`}
          className="font-medium text-brand hover:underline"
        >
          {data.name}
        </Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-semibold text-ink">
          {heading}
        </span>
      </nav>
      <PageHeader
        title={heading}
        description={`Pick how ${thing} and feels to your customers. Odds, prizes and stock stay exactly the same whichever style you choose.`}
      />
      {ended ? (
        <Alert tone="info" title="This campaign has ended" className="mb-6">
          Its style can no longer change.
        </Alert>
      ) : !canEdit ? (
        <Alert tone="info" title="View only" className="mb-6">
          Your role can see the style but not change it.
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[999_1_35rem]">
          <WheelStyleChoices
            value={chosen.style}
            onChange={(style) => choose(withStyle(chosen, style))}
            slices={slices}
            brand={chosen.brand}
            shine={chosen.shine ?? 'glossy'}
            disabled={locked}
            {...(game === 'spin-win'
              ? {}
              : {
                  preview: (style: CampaignAppearance['style'], colors: BrandColors) => (
                    <GameThumb game={game} style={style} brand={colors} width={200} />
                  ),
                  moods: GAME_STYLE_MOODS,
                })}
          />
        </div>

        <aside className="flex min-w-0 flex-[1_1_18.75rem] flex-col gap-4">
          {chosen.style === 'brand' && chosen.brand !== undefined ? (
            <Card className="p-5">
              <h2 className="mb-1 text-[17px] font-extrabold text-ink">Your brand colours</h2>
              <BrandColorFields
                value={chosen.brand}
                onChange={(brand) => choose({ ...chosen, brand })}
                disabled={locked}
              />
            </Card>
          ) : null}
          {game === 'spin-win' ? (
            <Card className="p-5">
              <h2 className="text-[17px] font-extrabold text-ink">Shine</h2>
              <p className="mt-1 mb-3.5 text-sm leading-normal text-ink-muted">
                How shiny the wheel looks. Words stay easy to read at every level: a thin outline
                appears only where the shine needs it.
              </p>
              <ShineChoices
                value={chosen.shine ?? 'glossy'}
                onChange={(shine) => choose({ ...chosen, shine })}
                style={chosen.style}
                brand={chosen.brand}
                slices={slices}
                disabled={locked}
              />
            </Card>
          ) : null}
          <Card className="p-5">
            <h2 className="text-[17px] font-extrabold text-ink">Celebration</h2>
            <p className="mt-1 mb-3.5 text-sm leading-normal text-ink-muted">
              What happens around the game. Customers who prefer less motion always get a calm
              version.
            </p>
            <CelebrationChoices
              game={game}
              value={chosen.effects}
              onChange={(effects) => choose({ ...chosen, effects })}
              disabled={locked}
            />
          </Card>

          <Card className="flex flex-col gap-3 p-5">
            <span className="text-[13px] font-bold tracking-[0.06em] text-ink-muted uppercase">
              Chosen style
            </span>
            <span className="text-[22px] font-extrabold text-ink">
              {STYLE_INFO[chosen.style].name}
            </span>
            <PhonePreview
              appearance={chosen}
              businessLine={[membership?.tenantName, locationName].filter(Boolean).join(' · ')}
              title={data.name}
              slices={odds.rows.map((row) => ({
                id: row.id,
                label: row.label,
                oddsPercent: row.weightBasisPoints / 100,
                prizeName: row.prizeId === null ? null : (prizeById.get(row.prizeId)?.name ?? null),
              }))}
              game={previewGameOf(data)}
              {...(data.demoMode ? { notice: DEMO_NOTICE } : {})}
            />
            {locked ? null : (
              <Button
                type="button"
                loading={saving}
                disabled={!dirty}
                onClick={() => void save(data, chosen)}
              >
                Use this style
              </Button>
            )}
            {problem === null ? null : (
              <Alert tone="warning" title="Not saved">
                {problem}
              </Alert>
            )}
            <p
              role="status"
              aria-live="polite"
              className="min-h-5 text-sm font-semibold text-success"
            >
              {saved}
            </p>
          </Card>
        </aside>
      </div>
    </>
  );
}
