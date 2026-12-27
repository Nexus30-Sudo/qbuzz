import { Controller, Inject, Req, Res } from '@nestjs/common';
import { generateToken } from '@qbuzz/auth';
import { routes, type RouteBody, type RouteParams, type RouteResponse } from '@qbuzz/contracts';
import type { Request, Response } from 'express';
import { APP_CONFIG, type AppConfig } from '../../config/config.js';
import { deviceCookieName } from '../../common/http.js';
import { Input, Route } from '../../common/route.decorator.js';
import { PlayService } from './play.service.js';

/** generateToken() output: 32 random bytes, base64url. Anything else is ignored and replaced. */
const DEVICE_TOKEN = /^[A-Za-z0-9_-]{43}$/;
/** Browsers cap cookie lifetime at 400 days. */
const DEVICE_COOKIE_MAX_AGE_MS = 400 * 24 * 60 * 60 * 1000;

@Controller()
export class PlayController {
  constructor(
    private readonly play: PlayService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Route(routes.playView)
  view(
    @Input('params') params: RouteParams<typeof routes.playView>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.playView>> {
    let device = this.readDevice(request);
    if (device === undefined) {
      device = generateToken();
      response.cookie(deviceCookieName(this.config.cookieSecure), device, {
        httpOnly: true,
        secure: this.config.cookieSecure,
        sameSite: 'lax',
        path: '/',
        maxAge: DEVICE_COOKIE_MAX_AGE_MS,
      });
    }
    return this.play.view(params.code, device);
  }

  @Route(routes.playStart)
  start(
    @Input('params') params: RouteParams<typeof routes.playStart>,
    @Req() request: Request,
  ): Promise<RouteResponse<typeof routes.playStart>> {
    return this.play.start(params.code, this.readDevice(request));
  }

  @Route(routes.playComplete)
  complete(
    @Input('params') params: RouteParams<typeof routes.playComplete>,
    @Input('body') body: RouteBody<typeof routes.playComplete>,
    @Req() request: Request,
  ): Promise<RouteResponse<typeof routes.playComplete>> {
    return this.play.complete(params.code, params.sessionId, this.readDevice(request), body.choice);
  }

  @Route(routes.playFeedback)
  feedback(
    @Input('params') params: RouteParams<typeof routes.playFeedback>,
    @Input('body') body: RouteBody<typeof routes.playFeedback>,
    @Req() request: Request,
  ): Promise<RouteResponse<typeof routes.playFeedback>> {
    return this.play.feedback(params.code, params.sessionId, this.readDevice(request), body);
  }

  private readDevice(request: Request): string | undefined {
    const cookies = request.cookies as Record<string, unknown> | undefined;
    const value = cookies?.[deviceCookieName(this.config.cookieSecure)];
    return typeof value === 'string' && DEVICE_TOKEN.test(value) ? value : undefined;
  }
}
