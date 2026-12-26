/** Login brute-force protection at the IP level (plan §10: rate limits). */
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startHarness, type Harness } from './helpers/harness.js';

let h: Harness;

beforeAll(async () => {
  h = await startHarness({ RATE_LIMIT_ENABLED: 'true' });
});

afterAll(async () => {
  await h.close();
});

describe('rate limiting', () => {
  it('returns 429 with Retry-After after 10 sign-in attempts a minute', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await request(h.server)
        .post('/v1/auth/login')
        .send({ email: 'nobody@example.test', password: 'whatever-password', client: 'dashboard' });
      statuses.push(response.status);
      if (response.status === 429) {
        expect(response.body.code).toBe('rate_limited');
        expect(response.headers['retry-after']).toBe('60');
      }
    }
    expect(statuses.slice(0, 10).every((status) => status === 401)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
