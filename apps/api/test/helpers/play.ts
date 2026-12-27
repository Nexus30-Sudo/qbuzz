import request from 'supertest';
import type { Harness } from './harness.js';

export const CUSTOMER_ORIGIN = 'http://localhost:3000';

/** A phone: keeps the device cookie the API sets and sends it like a browser would. */
export class Device {
  private cookie: string | undefined;
  constructor(private readonly server: Harness['server']) {}

  async view(code: string): Promise<request.Response> {
    let call = request(this.server).get(`/v1/public/q/${code}`);
    if (this.cookie !== undefined) call = call.set('Cookie', this.cookie);
    const response = await call;
    const setCookie = ([] as string[])
      .concat(response.headers['set-cookie'] ?? [])
      .find((value) => value.startsWith('qbz_device='));
    if (setCookie !== undefined) this.cookie = setCookie.split(';')[0];
    return response;
  }

  start(code: string, origin = CUSTOMER_ORIGIN): request.Test {
    return this.write(`/v1/public/q/${code}/sessions`, origin);
  }

  /** Plays the session: spins the wheel, scratches the card, or opens box `choice`. */
  complete(code: string, sessionId: string, body: { choice?: number } = {}): request.Test {
    return this.write(`/v1/public/q/${code}/sessions/${sessionId}/complete`, CUSTOMER_ORIGIN, body);
  }

  /** Private feedback on the visit, once the game has been played. */
  feedback(code: string, sessionId: string, body: object): request.Test {
    return this.write(`/v1/public/q/${code}/sessions/${sessionId}/feedback`, CUSTOMER_ORIGIN, body);
  }

  private write(path: string, origin: string, body?: object): request.Test {
    let call = request(this.server).post(path).set('Origin', origin);
    if (this.cookie !== undefined) call = call.set('Cookie', this.cookie);
    return body === undefined ? call.send() : call.send(body);
  }
}
