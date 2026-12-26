import { Controller, Res } from '@nestjs/common';
import { routes, type RouteBody, type RouteResponse } from '@qbuzz/contracts';
import type { Response } from 'express';
import { Input, Route } from '../../common/route.decorator.js';
import { AuthService } from './auth.service.js';

@Controller()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Route(routes.authLogin)
  login(
    @Input('body') body: RouteBody<typeof routes.authLogin>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.authLogin>> {
    return this.auth.login(body, response);
  }

  @Route(routes.authSession)
  session(): Promise<RouteResponse<typeof routes.authSession>> {
    return this.auth.currentSession();
  }

  @Route(routes.authLogout)
  logout(@Res({ passthrough: true }) response: Response): Promise<void> {
    return this.auth.logout(response);
  }
}
