import { Writable } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { createLogger, resolveTraceId } from '../src/index.js';

function capture() {
  const lines: Record<string, unknown>[] = [];
  const stream = new Writable({
    write(chunk: Buffer, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString('utf8')) as Record<string, unknown>);
      callback();
    },
  });
  return { lines, stream };
}

describe('logger', () => {
  it('writes JSON with service metadata and redacts secrets and identifiers', () => {
    const { lines, stream } = capture();
    const logger = createLogger({ service: 'test', version: '1.2.3' }, stream);
    logger.info(
      {
        user: { email: 'priya@example.com', password: 'hunter2', id: 'u1' },
        req: { headers: { cookie: 'qbz=abc', authorization: 'Bearer x', 'x-csrf-token': 'c' } },
      },
      'signed in',
    );
    const line = lines[0] as {
      service: string;
      version: string;
      level: string;
      user: Record<string, string>;
      req: { headers: Record<string, string> };
    };
    expect(line.service).toBe('test');
    expect(line.version).toBe('1.2.3');
    expect(line.level).toBe('info');
    expect(line.user.email).toBe('[redacted]');
    expect(line.user.password).toBe('[redacted]');
    expect(line.user.id).toBe('u1');
    expect(line.req.headers.cookie).toBe('[redacted]');
    expect(line.req.headers.authorization).toBe('[redacted]');
    expect(line.req.headers['x-csrf-token']).toBe('[redacted]');
  });
});

describe('trace ids', () => {
  it('keeps safe inbound ids and replaces unsafe ones', () => {
    expect(resolveTraceId('req-12345678')).toBe('req-12345678');
    expect(resolveTraceId('bad id with spaces')).not.toBe('bad id with spaces');
    expect(resolveTraceId(undefined)).toMatch(/^[0-9a-f-]{36}$/);
    expect(resolveTraceId(['first-12345678', 'second'])).toBe('first-12345678');
  });
});
