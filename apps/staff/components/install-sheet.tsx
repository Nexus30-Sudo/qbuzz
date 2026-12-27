'use client';

import { Button } from '@qbuzz/ui';
import { useEffect, useId, useRef, useState } from 'react';
import { useInstall } from '../lib/install';

function ShareIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label="(the Share button)"
      className="inline align-[-2px] text-brand-ink"
    >
      <path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
    </svg>
  );
}

/**
 * "Put the counter on your home screen": Chrome's own Install button when it offers one, and the
 * steps for Safari on iPhone, which has no prompt. Shown first for the phone in hand.
 */
export function InstallSheet({
  open,
  appleMobile,
  onClose,
}: {
  open: boolean;
  /** iPhone or iPad: the Safari steps come first. */
  appleMobile: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { installed, canPrompt, prompt } = useInstall();
  const [result, setResult] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (open && !element.open) {
      if (typeof element.showModal === 'function') element.showModal();
      else element.setAttribute('open', '');
    }
    if (!open && element.open) {
      if (typeof element.close === 'function') element.close();
      else element.removeAttribute('open');
    }
  }, [open]);

  async function install() {
    const outcome = await prompt();
    setResult(
      outcome === 'accepted'
        ? 'Installed. Find Counter on your home screen.'
        : outcome === 'dismissed'
          ? 'Not installed. You can install it any time from this menu.'
          : 'This browser can’t install it right now. Use the steps below.',
    );
  }

  const android = (
    <div>
      <p className="text-[13px] leading-normal font-medium text-ink-muted">Android with Chrome:</p>
      {canPrompt ? (
        <Button size="lg" fullWidth className="mt-2" onClick={() => void install()}>
          Install
        </Button>
      ) : (
        <p className="mt-1 text-sm leading-normal font-semibold text-ink">
          Open Chrome’s menu (⋮) and tap <strong>Install app</strong> or{' '}
          <strong>Add to Home screen</strong>.
        </p>
      )}
    </div>
  );
  const iphone = (
    <p className="text-sm leading-normal font-semibold text-ink">
      iPhone: open the counter in Safari, tap{' '}
      <span className="whitespace-nowrap">
        Share <ShareIcon />,
      </span>{' '}
      then <strong>Add to Home Screen</strong>.
    </p>
  );
  const notSecure = typeof window !== 'undefined' && !window.isSecureContext;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      className="mx-auto mt-auto mb-0 w-full max-w-md rounded-t-3xl border-0 bg-surface p-0 text-ink shadow-lg backdrop:bg-[rgba(17,14,28,0.58)]"
    >
      {open ? (
        <div className="flex flex-col px-5 pt-2.5 pb-6">
          <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-full bg-line-strong" />
          <h2 id={titleId} className="mt-4 text-[17px] font-extrabold">
            Put the counter on your home screen
          </h2>
          <p className="mt-1 text-[13px] leading-normal text-ink-muted">
            It opens like an app, straight to the scanner, with no browser bar.
          </p>
          {installed ? (
            <p
              role="status"
              className="mt-4 rounded-xl bg-success-soft px-3 py-2.5 text-sm font-bold text-success"
            >
              The counter is already on this phone’s home screen.
            </p>
          ) : (
            <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-line p-4">
              {appleMobile ? iphone : android}
              <div aria-hidden="true" className="h-px bg-line/60" />
              {appleMobile ? android : iphone}
            </div>
          )}
          {result === null ? null : (
            <p role="status" className="mt-3 text-sm font-semibold text-ink">
              {result}
            </p>
          )}
          {notSecure ? (
            <p className="mt-3 text-[13px] leading-normal text-ink-muted">
              Phones install the counter only from its own secure web address (https). Ask the owner
              for it once QBUZZ is online.
            </p>
          ) : null}
          <Button variant="secondary" size="lg" className="mt-4" onClick={onClose}>
            Close
          </Button>
        </div>
      ) : null}
    </dialog>
  );
}
