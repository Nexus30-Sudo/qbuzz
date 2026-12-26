'use client';

import { useEffect, useRef, useState } from 'react';

type CameraState = 'idle' | 'starting' | 'on' | 'denied' | 'unavailable' | 'failed';

interface DetectedCode {
  rawValue: string;
}
interface BarcodeDetectorInstance {
  detect(source: CanvasImageSource): Promise<DetectedCode[]>;
}
interface BarcodeDetectorClass {
  new (options: { formats: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}
type Decode = (video: HTMLVideoElement) => Promise<string | null>;

/** How often a frame is checked for a QR code. */
const SCAN_EVERY_MS = 220;
/** Frames are scaled down to this width before decoding in software (fast on low-end phones). */
const DECODE_WIDTH = 640;

/** The browser's own QR reader when it has one (Chrome on Android), else jsQR on a scaled frame. */
async function createDecoder(): Promise<Decode> {
  const Detector = (window as Window & { BarcodeDetector?: BarcodeDetectorClass }).BarcodeDetector;
  if (Detector !== undefined) {
    try {
      const formats = (await Detector.getSupportedFormats?.()) ?? [];
      if (formats.includes('qr_code')) {
        const detector = new Detector({ formats: ['qr_code'] });
        return async (video) => (await detector.detect(video))[0]?.rawValue ?? null;
      }
    } catch {
      // Fall through to the software decoder.
    }
  }
  const { default: jsQR } = await import('jsqr');
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const read = (video: HTMLVideoElement): string | null => {
    if (context === null || video.videoWidth === 0) return null;
    const width = Math.min(video.videoWidth, DECODE_WIDTH);
    const height = Math.round((video.videoHeight / video.videoWidth) * width);
    canvas.width = width;
    canvas.height = height;
    context.drawImage(video, 0, 0, width, height);
    const frame = context.getImageData(0, 0, width, height);
    return jsQR(frame.data, width, height, { inversionAttempts: 'dontInvert' })?.data ?? null;
  };
  return (video) => Promise.resolve(read(video));
}

async function cameraAlreadyAllowed(): Promise<boolean> {
  try {
    const status = await navigator.permissions.query({ name: 'camera' });
    return status.state === 'granted';
  } catch {
    return false;
  }
}

const MESSAGES: Record<Exclude<CameraState, 'on' | 'starting' | 'idle'>, string> = {
  denied: 'The camera is blocked. Allow it in the browser’s settings, or type the code below.',
  unavailable: 'No camera found on this device. Type the code below.',
  failed: 'The camera did not start. Try again, or type the code below.',
};

/**
 * Camera viewfinder that reads the QR code on a customer's phone. The camera starts when staff
 * tap "Use camera" (or by itself once they have allowed it) and stops when this leaves the screen.
 */
export function CodeScanner({ onCode }: { onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const handler = useRef(onCode);
  const [state, setState] = useState<CameraState>('idle');
  useEffect(() => {
    handler.current = onCode;
  }, [onCode]);

  async function start() {
    if (typeof navigator.mediaDevices?.getUserMedia !== 'function') {
      setState('unavailable');
      return;
    }
    setState('starting');
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      stream.current = media;
      const element = video.current;
      if (element === null) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      element.srcObject = media;
      await element.play();
      setState('on');
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      setState(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'denied'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'unavailable'
            : 'failed',
      );
    }
  }

  useEffect(() => {
    let cancelled = false;
    void cameraAlreadyAllowed().then((allowed) => {
      if (allowed && !cancelled) void start();
    });
    return () => {
      cancelled = true;
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
    };
  }, []);

  useEffect(() => {
    if (state !== 'on') return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void createDecoder().then((decode) => {
      const scan = async () => {
        if (stopped) return;
        const element = video.current;
        if (element !== null && element.readyState >= 2) {
          try {
            const text = await decode(element);
            if (text !== null && !stopped) {
              stopped = true;
              handler.current(text);
              return;
            }
          } catch {
            // A frame that cannot be read is skipped.
          }
        }
        timer = setTimeout(() => void scan(), SCAN_EVERY_MS);
      };
      void scan();
    });
    return () => {
      stopped = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [state]);

  const message =
    state === 'denied' || state === 'unavailable' || state === 'failed' ? MESSAGES[state] : null;

  return (
    <div className="relative h-[268px] flex-none overflow-hidden rounded-[20px] bg-[radial-gradient(90%_70%_at_50%_40%,#2a2340_0%,#110e1c_100%)]">
      <video
        ref={video}
        muted
        playsInline
        aria-hidden="true"
        className={`absolute inset-0 size-full object-cover ${state === 'on' ? '' : 'hidden'}`}
      />
      <div aria-hidden="true" className="absolute top-[34px] left-1/2 size-40 -translate-x-1/2">
        <span className="absolute top-0 left-0 size-[34px] rounded-tl-[10px] border-t-4 border-l-4 border-violet-400" />
        <span className="absolute top-0 right-0 size-[34px] rounded-tr-[10px] border-t-4 border-r-4 border-violet-400" />
        <span className="absolute bottom-0 left-0 size-[34px] rounded-bl-[10px] border-b-4 border-l-4 border-violet-400" />
        <span className="absolute right-0 bottom-0 size-[34px] rounded-br-[10px] border-r-4 border-b-4 border-violet-400" />
        {state === 'on' ? (
          <span className="absolute inset-x-2.5 top-[78px] h-0.5 bg-violet-300 shadow-[0_0_12px_2px_rgba(142,114,249,0.8)] motion-safe:animate-[qbz-scan_2.2s_ease-in-out_infinite]" />
        ) : null}
      </div>
      {state === 'idle' || state === 'starting' || state === 'failed' ? (
        <div className="absolute inset-x-0 top-[82px] flex justify-center">
          <button
            type="button"
            onClick={() => void start()}
            disabled={state === 'starting'}
            className="inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full bg-white px-5 text-[15px] font-extrabold text-ink shadow-md disabled:cursor-default disabled:opacity-80"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
              <circle cx="12" cy="12.5" r="3.5" />
            </svg>
            {state === 'starting'
              ? 'Starting camera…'
              : state === 'failed'
                ? 'Try again'
                : 'Use camera'}
          </button>
        </div>
      ) : null}
      <p
        role={message === null ? undefined : 'status'}
        className="absolute inset-x-5 bottom-[18px] text-center text-sm leading-snug font-semibold text-white [text-shadow:0_1px_3px_rgba(0,0,0,0.6)]"
      >
        {message ?? (
          <>
            Point the camera at the QR code
            <br />
            on the customer’s phone
          </>
        )}
      </p>
    </div>
  );
}
