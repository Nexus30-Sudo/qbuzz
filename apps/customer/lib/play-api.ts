import type {
  CustomerFeedback,
  FeedbackRequest,
  PlayOutcome,
  PlaySession,
  PlayView,
  ProblemDetails,
} from '@qbuzz/contracts';

/** A failed public play call, with the API's problem code (e.g. qr_code_inactive). */
export class PlayError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'PlayError';
  }
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1/public${path}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'application/json' },
      ...init,
    });
  } catch {
    throw new PlayError(
      0,
      'network_error',
      'You seem to be offline. Check your connection and try again.',
    );
  }
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as ProblemDetails | null;
    throw new PlayError(
      response.status,
      problem?.code ?? 'unknown_error',
      problem?.detail ?? 'Something went wrong. Please try again.',
    );
  }
  return (await response.json()) as T;
}

const segment = (value: string) => encodeURIComponent(value);

/** Same-origin calls (the app proxies /api to the QBUZZ API), so the device cookie is first-party. */
export const playApi = {
  view: (code: string) => call<PlayView>(`/q/${segment(code)}`),
  start: (code: string) => call<PlaySession>(`/q/${segment(code)}/sessions`, { method: 'POST' }),
  /** Plays today's session. Mystery Box sends the box opened; the other games send nothing. */
  complete: (code: string, sessionId: string, choice?: number) =>
    call<PlayOutcome>(`/q/${segment(code)}/sessions/${segment(sessionId)}/complete`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(choice === undefined ? {} : { choice }),
    }),
  /** Private feedback on today's visit, once the game has been played. */
  feedback: (code: string, sessionId: string, answers: FeedbackRequest) =>
    call<CustomerFeedback>(`/q/${segment(code)}/sessions/${segment(sessionId)}/feedback`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(answers),
    }),
};

/** What to tell a customer when their feedback could not be sent. */
export function feedbackProblem(error: PlayError): string {
  if (error.status === 0) return 'You seem to be offline. Check your connection, then send again.';
  if (error.status === 429)
    return 'Too many tries from this phone. Wait a minute, then send again.';
  if (error.status === 404 || error.status === 410) {
    return 'This page is out of date. Reload it, then send your feedback again.';
  }
  return 'We couldn’t send that. Please try again.';
}

export function toPlayError(error: unknown): PlayError {
  return error instanceof PlayError
    ? error
    : new PlayError(0, 'unknown_error', 'Something went wrong. Please try again.');
}
