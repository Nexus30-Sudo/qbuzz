'use client';

import type { CampaignAppearance, CustomerFeedback } from '@qbuzz/contracts';
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { luminance } from '../spin-wheel/color';
import { stageThemeFor, type StageTheme } from '../spin-wheel/themes';

/** The longest comment a customer can send (the API's limit). */
export const FEEDBACK_COMMENT_LIMIT = 500;

const STAR =
  'M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95L12 2.6z';
const LOCK = 'M8 11V8a4 4 0 0 1 8 0v3';
const CHECK = 'M20 6 9 17l-5-5';
const BUBBLE = 'M21 12a8 8 0 0 1-11.5 7.2L4 20.5l1.4-4.6A8 8 0 1 1 21 12z';
const BUBBLE_STAR =
  'M12 8.6l1.1 2.2 2.4.35-1.75 1.7.4 2.4L12 14.1l-2.15 1.15.4-2.4-1.75-1.7 2.4-.35L12 8.6z';
const OPENS = [
  'M14 4h6v6',
  'M20 4 11 13',
  'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5',
];
const GOLD = '#f2b233';
const GOLD_EDGE = '#8a540c';

/** Each star's name for screen readers, and the word shown under the stars once chosen. */
export const RATING_WORDS = ['Poor', 'Fair', 'Okay', 'Good', 'Excellent'] as const;

export interface FeedbackAnswers {
  rating: number;
  recommend?: number;
  comment?: string;
}

export interface VisitFeedbackProps {
  appearance: CampaignAppearance;
  businessName: string;
  /** What this phone already sent about today's visit; null until it sends. */
  feedback: CustomerFeedback | null;
  /** The branch's public review page: the same invitation for every customer. Null: none. */
  reviewUrl: string | null;
  /** Sends the answers. Rejects with an Error whose message the customer can read. */
  onSend: (answers: FeedbackAnswers) => Promise<void>;
}

/** Colours for the card, from the style's result card, so it fits every style. */
function cardColours(stage: StageTheme) {
  const [background, text, border] = stage.card;
  const strong = luminance(text) < 0.4 ? '#ffffff' : '#141416';
  return {
    card: { background, color: text, borderColor: border } satisfies CSSProperties,
    text,
    /** Text on a filled control (a chosen number, Send). */
    strong,
    tint: `color-mix(in srgb, ${text} 7%, transparent)`,
    line: `color-mix(in srgb, ${text} 24%, transparent)`,
    soft: `color-mix(in srgb, ${text} 82%, transparent)`,
  };
}

function Icon({ paths, size = 16 }: { paths: readonly string[]; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

function Stars({ count, size, empty }: { count: number; size: number; empty: string }) {
  return (
    <span role="img" aria-label={`${count} of 5 stars`} className="inline-flex gap-1">
      {[0, 1, 2, 3, 4].map((index) => (
        <svg key={index} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path
            d={STAR}
            fill={index < count ? GOLD : 'none'}
            stroke={index < count ? GOLD_EDGE : empty}
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      ))}
    </span>
  );
}

function OptionalTag({ colours }: { colours: ReturnType<typeof cardColours> }) {
  return (
    <span
      className="ml-1.5 inline-block rounded-full px-[7px] py-px align-[2px] text-[11px] font-bold"
      style={{ background: colours.tint, color: colours.soft }}
    >
      Optional
    </span>
  );
}

/**
 * Private feedback after the game (QB-115), and the branch's review invitation, which every
 * customer sees alike: it never depends on the stars or the prize (D-041).
 */
export function VisitFeedback({
  appearance,
  businessName,
  feedback,
  reviewUrl,
  onSend,
}: VisitFeedbackProps) {
  const stage = stageThemeFor(appearance.style, appearance.brand);
  /** Sent from this card just now (not shown again after a reload): focus moves to the thanks. */
  const [sentHere, setSentHere] = useState(false);
  // Only a real web address is ever offered (the API accepts https only).
  const review = reviewUrl !== null && reviewUrl.startsWith('https://') ? reviewUrl : null;
  return (
    <div className="flex flex-col gap-3.5 text-left">
      {feedback === null ? (
        <FeedbackForm
          stage={stage}
          businessName={businessName}
          onSend={async (answers) => {
            await onSend(answers);
            setSentHere(true);
          }}
        />
      ) : (
        <FeedbackThanks
          stage={stage}
          businessName={businessName}
          feedback={feedback}
          focus={sentHere}
        />
      )}
      {review === null ? null : (
        <ReviewInvite stage={stage} businessName={businessName} reviewUrl={review} />
      )}
    </div>
  );
}

function FeedbackForm({
  stage,
  businessName,
  onSend,
}: {
  stage: StageTheme;
  businessName: string;
  onSend: (answers: FeedbackAnswers) => Promise<void>;
}) {
  const colours = cardColours(stage);
  const id = useId();
  const [rating, setRating] = useState(0);
  const [recommend, setRecommend] = useState<number | null>(null);
  const [comment, setComment] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send() {
    if (rating === 0 || sending) return;
    setSending(true);
    setError(null);
    const words = comment.trim();
    try {
      await onSend({
        rating,
        ...(recommend === null ? {} : { recommend }),
        ...(words === '' ? {} : { comment: words }),
      });
    } catch (failure) {
      setError(
        failure instanceof Error && failure.message !== ''
          ? failure.message
          : 'We couldn’t send that. Please try again.',
      );
      setSending(false);
    }
  }

  const chosen = (on: boolean): CSSProperties =>
    on
      ? { background: colours.text, color: colours.strong, borderColor: colours.text }
      : { background: colours.tint, color: colours.text, borderColor: colours.line };

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-[20px] border-[1.5px] px-4 pt-[18px] pb-4 shadow-[0_14px_30px_rgba(0,0,0,0.3)]"
      style={colours.card}
    >
      <h2 id={`${id}-title`} className="text-xl font-extrabold">
        How was your visit?
      </h2>
      <p
        className="mt-1 flex items-start gap-1.5 text-[13px] leading-snug font-semibold"
        style={{ color: colours.soft }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="mt-px flex-none"
        >
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d={LOCK} />
        </svg>
        <span>Private: only {businessName}’s team reads it. It doesn’t change your prize.</span>
      </p>

      <fieldset className="mt-3.5">
        <legend className="sr-only">Your rating, from 1 to 5 stars</legend>
        <div className="flex justify-between gap-1.5">
          {RATING_WORDS.map((word, index) => {
            const value = index + 1;
            const on = value <= rating;
            return (
              <label
                key={word}
                className="flex aspect-square max-w-14 flex-1 cursor-pointer items-center justify-center rounded-[14px] outline-offset-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-solid"
                style={{
                  background: on ? 'rgba(242,178,51,0.18)' : colours.tint,
                  outlineColor: colours.text,
                }}
              >
                <input
                  type="radio"
                  name={`${id}-rating`}
                  value={value}
                  checked={rating === value}
                  onChange={() => setRating(value)}
                  className="sr-only"
                />
                <span className="sr-only">
                  {value} {value === 1 ? 'star' : 'stars'}, {word.toLowerCase()}
                </span>
                <svg width="36" height="36" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d={STAR}
                    fill={on ? GOLD : 'none'}
                    stroke={on ? GOLD_EDGE : colours.soft}
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </label>
            );
          })}
        </div>
      </fieldset>

      {rating === 0 ? (
        <p className="mt-2.5 text-center text-[13px] font-bold" style={{ color: colours.soft }}>
          Tap a star to start. Everything else is optional.
        </p>
      ) : (
        <>
          <p className="mt-2 text-center text-sm font-extrabold">{RATING_WORDS[rating - 1]}</p>
          <div className="mt-3.5 border-t" style={{ borderColor: colours.line }} />

          <fieldset className="mt-3.5">
            <legend className="text-[15px] font-extrabold">
              Would you recommend us to a friend?
              <OptionalTag colours={colours} />
            </legend>
            <div className="mt-2.5 grid grid-cols-6 gap-2">
              {Array.from({ length: 11 }, (_, value) => (
                <label
                  key={value}
                  className="flex h-11 cursor-pointer items-center justify-center rounded-xl border-[1.5px] text-base font-extrabold outline-offset-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-solid"
                  style={{ ...chosen(recommend === value), outlineColor: colours.text }}
                >
                  <input
                    type="radio"
                    name={`${id}-recommend`}
                    value={value}
                    checked={recommend === value}
                    onChange={() => setRecommend(value)}
                    className="sr-only"
                  />
                  {value}
                </label>
              ))}
            </div>
            <p
              className="mt-2 flex items-center justify-between gap-3 text-xs font-bold"
              style={{ color: colours.soft }}
            >
              <span>0 = not likely</span>
              {recommend === null ? null : (
                <button
                  type="button"
                  onClick={() => setRecommend(null)}
                  className="min-h-11 cursor-pointer px-2 underline underline-offset-2"
                  style={{ outlineColor: colours.text }}
                >
                  Clear
                </button>
              )}
              <span>10 = very likely</span>
            </p>
          </fieldset>

          <label htmlFor={`${id}-comment`} className="mt-4 block text-[15px] font-extrabold">
            Anything to tell the team?
            <OptionalTag colours={colours} />
          </label>
          <textarea
            id={`${id}-comment`}
            rows={3}
            maxLength={FEEDBACK_COMMENT_LIMIT}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="What went well, what could be better"
            aria-describedby={`${id}-count`}
            className="mt-2 block w-full resize-none rounded-xl border-[1.5px] bg-white px-3 py-2.5 text-[15px] leading-normal font-semibold text-[#2a1418] placeholder:text-[#6b5a5d]"
            style={{ borderColor: colours.line, outlineColor: colours.text }}
          />
          <p
            id={`${id}-count`}
            className="mt-1 text-right text-xs font-bold"
            style={{ color: colours.soft }}
          >
            {comment.length}/{FEEDBACK_COMMENT_LIMIT}
          </p>

          {error === null ? null : (
            <p
              role="alert"
              className="mt-2 rounded-xl bg-white px-3 py-2 text-sm font-bold text-[#a3222a]"
            >
              {error}
            </p>
          )}

          <button
            type="button"
            onClick={() => void send()}
            disabled={sending}
            className="mt-2.5 flex min-h-[52px] w-full cursor-pointer items-center justify-center rounded-full px-5 text-base font-extrabold shadow-[0_8px_18px_rgba(0,0,0,0.22)] disabled:cursor-default disabled:opacity-70"
            style={{ background: colours.text, color: colours.strong, outlineColor: colours.text }}
          >
            {sending ? 'Sending…' : `Send to ${businessName}`}
          </button>
          <p className="mt-2 text-center text-xs font-semibold" style={{ color: colours.soft }}>
            One per visit. No name or phone number is asked.
          </p>
        </>
      )}
    </section>
  );
}

function FeedbackThanks({
  stage,
  businessName,
  feedback,
  focus,
}: {
  stage: StageTheme;
  businessName: string;
  feedback: CustomerFeedback;
  /** Move focus to the heading: the customer has just sent it. */
  focus: boolean;
}) {
  const colours = cardColours(stage);
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="rounded-[20px] border-[1.5px] p-4 shadow-[0_14px_30px_rgba(0,0,0,0.3)]"
      style={colours.card}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-11 flex-none items-center justify-center rounded-full"
          style={{ background: colours.text, color: colours.strong }}
        >
          <Icon paths={[CHECK]} size={24} />
        </span>
        <div className="min-w-0">
          <h2
            id={`${id}-title`}
            ref={heading}
            tabIndex={-1}
            className="text-xl font-extrabold outline-none"
          >
            Thanks for telling us
          </h2>
          <p className="mt-1 text-sm leading-snug font-semibold" style={{ color: colours.soft }}>
            Your feedback went to {businessName}’s team.
          </p>
        </div>
      </div>
      <div
        className="mt-3.5 flex flex-col gap-1.5 rounded-[14px] p-3"
        style={{ background: colours.tint }}
      >
        <Stars count={feedback.rating} size={20} empty={colours.soft} />
        {feedback.recommend === null ? null : (
          <span className="text-[13px] font-bold">
            Would recommend us: {feedback.recommend} of 10
          </span>
        )}
        {feedback.comment === null ? null : (
          <span className="text-[13px] leading-normal font-semibold break-words">
            “{feedback.comment}”
          </span>
        )}
      </div>
    </section>
  );
}

function ReviewInvite({
  stage,
  businessName,
  reviewUrl,
}: {
  stage: StageTheme;
  businessName: string;
  reviewUrl: string;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-3 rounded-[18px] border p-4"
      style={{ background: stage.chip, borderColor: stage.chipBorder }}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="inline-flex size-10 flex-none items-center justify-center rounded-xl"
          style={{ background: stage.chip, color: stage.subtext }}
        >
          <Icon paths={[BUBBLE, BUBBLE_STAR]} size={22} />
        </span>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-base font-extrabold">
            Want to write a public review?
          </h2>
          <p
            className="mt-1 text-[13px] leading-normal font-semibold"
            style={{ color: stage.subtext }}
          >
            Reviews help other people find {businessName}. Writing one has nothing to do with your
            prize.
          </p>
        </div>
      </div>
      <a
        href={reviewUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-2 self-start rounded-full border-[1.5px] px-[18px] text-[15px] font-extrabold no-underline"
        style={{ borderColor: stage.chipBorder, color: stage.text, outlineColor: stage.text }}
      >
        Write a review
        <Icon paths={OPENS} />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </section>
  );
}
