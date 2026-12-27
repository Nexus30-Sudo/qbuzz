'use client';

import type { CampaignAppearance, CustomerVoucher } from '@qbuzz/contracts';
import { useEffect, useRef, type ReactNode } from 'react';
import { GAME_COPY, type ChanceRow, type GameCopy } from './copy';
import {
  ChancesSheet,
  openStageSheet,
  StageBackdrop,
  stageChipStyle,
  stageTitleFont,
} from './play-stage';
import { stageThemeFor } from './themes';
import { VoucherList, VoucherTicket } from './vouchers';

interface SharedProps {
  appearance: CampaignAppearance;
  /** "Business · Location", shown at the top. */
  businessLine: string;
  campaignName: string;
  /** The branch's time zone: dates are shown as the shop sees them. */
  timeZone: string;
  /** Every slice's or result's chance, for Chances & rules. */
  slices: readonly ChanceRow[];
  /** The campaign's game: its words for today's play and its rules. Spin & Win by default. */
  copy?: GameCopy;
  /** Move focus to the heading, after the page switched to this screen. */
  focusHeading?: boolean;
  frame?: 'page' | 'phone';
  now?: Date;
}

function useHeadingFocus(focus: boolean | undefined) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus === true) heading.current?.focus();
  }, [focus]);
  return heading;
}

const BACK_ICON = 'M15 18l-6-6 6-6';
const SHIELD_ICON = 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z';

export interface RewardStageProps extends SharedProps {
  businessName: string;
  voucher: CustomerVoucher;
  /** won: straight after a win ("You won"); saved: opened from Your vouchers. */
  variant: 'won' | 'saved';
  /** How many other vouchers this phone has; with onShowAll, offers the full list. */
  otherVouchers?: number;
  onShowAll?: () => void;
  onBack?: () => void;
  /** Shown under the voucher, above Chances & rules: the visit feedback. */
  after?: ReactNode;
}

/** One voucher in the campaign's style: "You won" after a win, or opened from the list. */
export function RewardStage({
  appearance,
  businessLine,
  businessName,
  campaignName,
  timeZone,
  slices,
  copy = GAME_COPY['spin-win'],
  voucher,
  variant,
  otherVouchers = 0,
  onShowAll,
  onBack,
  after,
  focusHeading,
  frame,
  now,
}: RewardStageProps) {
  const stage = stageThemeFor(appearance.style, appearance.brand);
  const chip = stageChipStyle(stage);
  const sheet = useRef<HTMLDialogElement>(null);
  const heading = useHeadingFocus(focusHeading);
  const usable = voucher.status === 'issued' && voucher.code !== null;

  return (
    <StageBackdrop
      appearance={appearance}
      {...(frame === undefined ? {} : { frame })}
      front={
        <ChancesSheet
          slices={slices}
          sheet={sheet}
          rules={copy.rules}
          caption={copy.chancesCaption}
        />
      }
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        {onBack === undefined ? (
          <p className="text-sm font-bold" style={{ color: stage.subtext }}>
            {businessLine}
          </p>
        ) : (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-full border py-1 pr-4 pl-2.5 text-sm font-bold"
            style={chip}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d={BACK_ICON}
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            Your vouchers
          </button>
        )}
      </div>

      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-4 text-center leading-[1.08] outline-none"
        style={{
          ...stageTitleFont(stage),
          fontSize: stage.titleSize + 6,
          textTransform: stage.titleUppercase ? 'uppercase' : 'none',
          letterSpacing: stage.titleLetterSpacing,
          backgroundImage: stage.titleGradient,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        {/* A win the business has since cancelled is no longer announced as a win. */}
        {variant === 'won' && voucher.status !== 'cancelled' ? 'You won' : 'Your voucher'}
      </h1>
      <p className="mt-1.5 text-center text-[26px] leading-tight font-extrabold text-balance">
        {voucher.prizeName}
      </p>
      <p className="mt-1 text-center text-sm font-semibold" style={{ color: stage.subtext }}>
        {campaignName}
      </p>

      <div className="mx-auto mt-[18px] w-full max-w-[350px]">
        <VoucherTicket
          voucher={voucher}
          businessName={businessName}
          timeZone={timeZone}
          stage={stage}
          {...(now === undefined ? {} : { now })}
        />
      </div>

      {usable ? (
        <p
          className="mx-auto mt-4 flex max-w-[330px] items-start gap-2 text-[13px] leading-normal font-semibold"
          style={{ color: stage.subtext }}
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="mt-px flex-none"
          >
            <path
              d={SHIELD_ICON}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>It stays on this page. Scan the shop’s QR code again any day to see it.</span>
        </p>
      ) : null}

      {after === undefined ? null : <div className="mt-6">{after}</div>}

      <div className="mt-auto flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 pt-6">
        {otherVouchers > 0 && onShowAll !== undefined ? (
          <button
            type="button"
            onClick={onShowAll}
            className="min-h-11 cursor-pointer rounded-full border px-5 text-sm font-bold"
            style={chip}
          >
            All your vouchers ({otherVouchers + 1})
          </button>
        ) : null}
        <button
          type="button"
          onClick={() => openStageSheet(sheet)}
          className="min-h-11 cursor-pointer rounded-full border px-5 text-sm font-bold"
          style={chip}
        >
          Chances &amp; rules
        </button>
      </div>
    </StageBackdrop>
  );
}

export type TodaysSpin =
  { state: 'ready' } | { state: 'used' } | { state: 'closed'; message: string };

export interface VouchersStageProps extends SharedProps {
  vouchers: readonly CustomerVoucher[];
  spin: TodaysSpin;
  /** Waiting for the server after Spin was tapped. */
  busy?: boolean;
  onSpin: () => void;
  onShow: (index: number) => void;
  /** A short note under the title, e.g. that this is a demo campaign. */
  notice?: string;
  /** Alerts shown above the Spin button (errors). */
  children?: ReactNode;
  /** Shown under the vouchers, above Chances & rules: the visit feedback. */
  after?: ReactNode;
}

/** Coming back another day: today's spin and every voucher this phone has won here. */
export function VouchersStage({
  appearance,
  businessLine,
  campaignName,
  timeZone,
  slices,
  copy = GAME_COPY['spin-win'],
  vouchers,
  spin,
  busy = false,
  onSpin,
  onShow,
  notice,
  children,
  after,
  focusHeading,
  frame,
  now,
}: VouchersStageProps) {
  const stage = stageThemeFor(appearance.style, appearance.brand);
  const chip = stageChipStyle(stage);
  const titleFont = stageTitleFont(stage);
  const sheet = useRef<HTMLDialogElement>(null);
  const heading = useHeadingFocus(focusHeading);
  const status =
    spin.state === 'ready' ? copy.ready : spin.state === 'used' ? copy.used : spin.message;

  return (
    <StageBackdrop
      appearance={appearance}
      {...(frame === undefined ? {} : { frame })}
      front={
        <ChancesSheet
          slices={slices}
          sheet={sheet}
          rules={copy.rules}
          caption={copy.chancesCaption}
        />
      }
    >
      <div className="flex min-h-11 items-center">
        <p className="text-sm font-bold" style={{ color: stage.subtext }}>
          {businessLine}
        </p>
      </div>
      <h1
        ref={heading}
        tabIndex={-1}
        className="mt-3.5 text-center leading-[1.08] text-balance outline-none"
        style={{
          ...titleFont,
          fontSize: stage.titleSize,
          textTransform: stage.titleUppercase ? 'uppercase' : 'none',
          letterSpacing: stage.titleLetterSpacing,
          backgroundImage: stage.titleGradient,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }}
      >
        {campaignName}
      </h1>
      <p className="mt-1.5 text-center text-sm font-semibold" style={{ color: stage.subtext }}>
        {status}
      </p>
      {notice === undefined ? null : (
        <p
          className="mx-auto mt-3 rounded-2xl border px-3 py-1.5 text-center text-[13px] font-semibold"
          style={chip}
        >
          {notice}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        {children}
        {spin.state === 'ready' ? (
          <button
            type="button"
            onClick={onSpin}
            disabled={busy}
            className="min-h-[58px] cursor-pointer rounded-2xl border-[1.5px] px-4 text-xl tracking-[0.02em] disabled:cursor-default"
            style={{
              ...titleFont,
              background: stage.cta[0],
              color: stage.cta[1],
              borderColor: stage.cta[2],
              boxShadow: stage.cta[3],
              textTransform: stage.titleUppercase ? 'uppercase' : 'none',
            }}
          >
            {busy ? 'One moment…' : copy.play}
          </button>
        ) : null}
      </div>

      <h2 className="mt-7 mb-3 text-lg font-extrabold">Your vouchers</h2>
      <VoucherList
        vouchers={vouchers}
        timeZone={timeZone}
        stage={stage}
        onShow={onShow}
        {...(now === undefined ? {} : { now })}
      />
      <p
        className="mx-0.5 mt-4 text-[13px] leading-normal font-semibold"
        style={{ color: stage.subtext }}
      >
        Codes show only while a voucher can still be used. A used, expired or cancelled voucher
        stays here as a record.
      </p>

      {after === undefined ? null : <div className="mt-6">{after}</div>}

      <div className="mt-auto flex justify-center pt-6">
        <button
          type="button"
          onClick={() => openStageSheet(sheet)}
          className="min-h-11 cursor-pointer rounded-full border px-5 text-sm font-bold"
          style={chip}
        >
          Chances &amp; rules
        </button>
      </div>
    </StageBackdrop>
  );
}
