import type { Request, Response } from 'express';
import { headerValue, parseIfMatch } from './http.js';
import { problem } from './problem.js';

/** The version a client sent in If-Match: 428 when missing, 400 when malformed. */
export function requiredVersion(request: Request): number {
  const ifMatch = headerValue(request.headers['if-match']);
  if (ifMatch === undefined) throw problem.preconditionRequired();
  const version = parseIfMatch(ifMatch);
  if (version === undefined)
    throw problem.badRequest('invalid_if_match', 'If-Match must be a version such as "3".');
  return version;
}

/** Sends the resource version as an ETag so the next change can use it as If-Match. */
export function withEtag<T extends { version: number }>(response: Response, body: T): T {
  response.setHeader('ETag', `"${body.version}"`);
  return body;
}
