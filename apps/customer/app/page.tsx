import { Logo } from '@qbuzz/ui';

const STEPS = [
  {
    title: 'Scan',
    body: 'Point your phone camera at a QBUZZ code at the counter, table or packaging.',
  },
  {
    title: 'Play',
    body: 'Spin, scratch or pick a box. It runs in your browser — no app to install.',
  },
  {
    title: 'Claim',
    body: 'Show your reward to the staff, or keep it in your wallet for next time.',
  },
];

/**
 * Customer web app / PWA entry. Customers normally arrive through a campaign QR code or link
 * (Phase 1 adds /q/{code} campaign pages, games, rewards and the wallet).
 */
export default function CustomerHome() {
  return (
    <main className="relative min-h-dvh overflow-hidden bg-canvas">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/2 h-[30rem] w-[40rem] -translate-x-1/2 rounded-full bg-gradient-to-br from-violet-300 via-violet-100 to-honey-300 opacity-60 blur-3xl"
      />
      <div className="relative mx-auto flex max-w-md flex-col px-5 pb-12 pt-10">
        <Logo size="lg" />
        <h1 className="mt-10 text-4xl font-extrabold leading-tight tracking-tight text-ink">
          Play. Win. <span className="text-brand">Come back.</span>
        </h1>
        <p className="mt-3 text-base text-ink-muted">
          QBUZZ turns a quick scan at your favourite shop into a game, a reward or a chance to share
          what you think.
        </p>
        <ol className="mt-8 flex flex-col gap-3">
          {STEPS.map((step, index) => (
            <li
              key={step.title}
              className="flex gap-4 rounded-xl border border-line bg-surface/90 p-4 shadow-sm backdrop-blur"
            >
              <span
                className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-on-brand"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <div>
                <h2 className="font-semibold text-ink">{step.title}</h2>
                <p className="text-sm text-ink-muted">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-8 rounded-lg bg-honey-100 p-4 text-sm text-ink">
          Promotional games are always free to play. No purchase, wager or payment is ever needed to
          take part.
        </p>
      </div>
    </main>
  );
}
