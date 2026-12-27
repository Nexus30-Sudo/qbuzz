import type { CSSProperties } from 'react';
import { faceTitleSize } from './scratch';
import type { ResultFace } from './themes';

/** A gift, for any prize: the card never guesses what the prize looks like. */
const GIFT_ICON =
  'M20 12v9H4v-9M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z';

/** What a scratch card or an opened box shows: "You won" and the prize, or the no-prize label. */
export function ResultFaceContent({
  face,
  titleFont,
  result,
  size = 34,
}: {
  face: ResultFace;
  titleFont: CSSProperties;
  result: { isPrize: boolean; title: string };
  /** The title's size for a short name, in pixels. */
  size?: number;
}) {
  return (
    <>
      {result.isPrize ? (
        <span
          aria-hidden="true"
          className="inline-flex flex-none items-center justify-center rounded-full"
          style={{
            width: Math.round(size * 1.7),
            height: Math.round(size * 1.7),
            background: face.badge[0],
            color: face.badge[1],
          }}
        >
          <svg
            width={Math.round(size * 0.9)}
            height={Math.round(size * 0.9)}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={GIFT_ICON} />
          </svg>
        </span>
      ) : null}
      <span className="text-[13px] font-extrabold tracking-[0.16em] uppercase">
        {result.isPrize ? 'You won' : 'No prize this time'}
      </span>
      <span
        className="leading-[1.1] text-balance"
        style={{ ...titleFont, fontSize: faceTitleSize(result.title, size) }}
      >
        {result.title}
      </span>
    </>
  );
}
