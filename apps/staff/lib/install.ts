'use client';

import { useSyncExternalStore } from 'react';

/** Chrome's install prompt event (not in the DOM types yet). */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

// Chrome may offer installing before any screen has mounted, so listen as soon as this loads.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installedNow = true;
    notify();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const standalone = window.matchMedia('(display-mode: standalone)');
  standalone.addEventListener('change', listener);
  return () => {
    listeners.delete(listener);
    standalone.removeEventListener('change', listener);
  };
}

function isInstalled(): boolean {
  return (
    installedNow ||
    window.matchMedia('(display-mode: standalone)').matches ||
    // Safari on iPhone and iPad, opened from the home screen.
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone or iPad, where Safari's Share menu is the only way to install. */
export function isAppleMobile(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)
  );
}

/**
 * Whether the counter already runs from the home screen, and whether this browser can show its own
 * install prompt right now (Chrome on Android, over HTTPS).
 */
export function useInstall() {
  const installed = useSyncExternalStore(subscribe, isInstalled, () => false);
  const canPrompt = useSyncExternalStore(
    subscribe,
    () => deferred !== null,
    () => false,
  );
  return {
    installed,
    canPrompt,
    /** Shows the browser's prompt; resolves with what the person chose. */
    prompt: async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
      const event = deferred;
      if (event === null) return 'unavailable';
      await event.prompt();
      const { outcome } = await event.userChoice;
      // A prompt can be used once; Chrome sends a new event if it offers again.
      deferred = null;
      notify();
      return outcome;
    },
  };
}
