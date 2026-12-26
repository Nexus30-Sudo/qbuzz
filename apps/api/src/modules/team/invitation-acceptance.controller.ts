import { Controller, Res } from '@nestjs/common';
import { routes, type RouteBody, type RouteParams, type RouteResponse } from '@qbuzz/contracts';
import type { Response } from 'express';
import { Input, Route } from '../../common/route.decorator.js';
import { InvitationAcceptanceService } from './invitation-acceptance.service.js';

@Controller()
export class InvitationAcceptanceController {
  constructor(private readonly acceptance: InvitationAcceptanceService) {}

  @Route(routes.invitationPreview)
  preview(
    @Input('params') params: RouteParams<typeof routes.invitationPreview>,
  ): Promise<RouteResponse<typeof routes.invitationPreview>> {
    return this.acceptance.preview(params.token);
  }

  @Route(routes.invitationAccept)
  accept(
    @Input('params') params: RouteParams<typeof routes.invitationAccept>,
    @Input('body') body: RouteBody<typeof routes.invitationAccept>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.invitationAccept>> {
    return this.acceptance.accept(params.token, body, response);
  }
}
