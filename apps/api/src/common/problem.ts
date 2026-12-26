export interface FieldError {
  path: string;
  message: string;
  code?: string;
}

/**
 * Domain/API error rendered as RFC 9457 problem details by ProblemFilter.
 * `code` is stable and machine-readable; `title`/`detail` are for humans.
 */
export class ProblemError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly title: string,
    readonly detail?: string,
    readonly errors?: FieldError[],
  ) {
    super(detail ?? title);
    this.name = 'ProblemError';
  }
}

export const problem = {
  badRequest: (code: string, detail: string) => new ProblemError(400, code, 'Bad request', detail),
  unauthenticated: (detail = 'Sign in to continue.') =>
    new ProblemError(401, 'not_authenticated', 'Sign-in required', detail),
  invalidCredentials: () =>
    new ProblemError(
      401,
      'invalid_credentials',
      'Sign-in failed',
      'The e-mail or password is incorrect.',
    ),
  forbidden: (code = 'forbidden', detail = 'You do not have permission to do this.') =>
    new ProblemError(403, code, 'Forbidden', detail),
  notFound: (what = 'resource') =>
    new ProblemError(
      404,
      'not_found',
      'Not found',
      `The ${what} does not exist or you do not have access to it.`,
    ),
  conflict: (code: string, detail: string) => new ProblemError(409, code, 'Conflict', detail),
  gone: (code: string, detail: string) =>
    new ProblemError(410, code, 'No longer available', detail),
  preconditionFailed: () =>
    new ProblemError(
      412,
      'version_mismatch',
      'Precondition failed',
      'This record was changed by someone else. Reload it and try again.',
    ),
  validation: (errors: FieldError[], detail = 'One or more fields are invalid.') =>
    new ProblemError(422, 'validation_failed', 'Validation failed', detail, errors),
  unprocessable: (code: string, detail: string) =>
    new ProblemError(422, code, 'Unprocessable request', detail),
  preconditionRequired: () =>
    new ProblemError(
      428,
      'if_match_required',
      'Precondition required',
      'Send If-Match with the current version.',
    ),
  unavailable: (detail = 'The service is temporarily unavailable.') =>
    new ProblemError(503, 'unavailable', 'Service unavailable', detail),
};
