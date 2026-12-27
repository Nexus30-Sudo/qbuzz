import { Controller, Req, Res } from '@nestjs/common';
import {
  routes,
  type RouteBody,
  type RouteParams,
  type RouteQuery,
  type RouteResponse,
} from '@qbuzz/contracts';
import type { Request, Response } from 'express';
import { Input, Route } from '../../common/route.decorator.js';
import { requiredVersion, withEtag } from '../../common/versioning.js';
import { RewardsService } from './rewards.service.js';

@Controller()
export class RewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Route(routes.vouchersList)
  list(
    @Input('query') query: RouteQuery<typeof routes.vouchersList>,
  ): Promise<RouteResponse<typeof routes.vouchersList>> {
    return this.rewards.list(query);
  }

  @Route(routes.vouchersFind)
  async find(
    @Input('body') body: RouteBody<typeof routes.vouchersFind>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.vouchersFind>> {
    return withEtag(response, await this.rewards.find(body.code));
  }

  @Route(routes.vouchersCancel)
  async cancel(
    @Input('params') params: RouteParams<typeof routes.vouchersCancel>,
    @Input('body') body: RouteBody<typeof routes.vouchersCancel>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.vouchersCancel>> {
    const version = requiredVersion(request);
    return withEtag(response, await this.rewards.cancel(params.voucherId, version, body));
  }

  @Route(routes.rewardsReport)
  report(
    @Input('query') query: RouteQuery<typeof routes.rewardsReport>,
  ): Promise<RouteResponse<typeof routes.rewardsReport>> {
    return this.rewards.report(query);
  }

  @Route(routes.rewardsExportRedemptions)
  exportRedemptions(
    @Input('body') body: RouteBody<typeof routes.rewardsExportRedemptions>,
  ): Promise<RouteResponse<typeof routes.rewardsExportRedemptions>> {
    return this.rewards.exportRedemptions(body);
  }

  @Route(routes.rewardsExportVouchers)
  exportVouchers(
    @Input('body') body: RouteBody<typeof routes.rewardsExportVouchers>,
  ): Promise<RouteResponse<typeof routes.rewardsExportVouchers>> {
    return this.rewards.exportVouchers(body);
  }
}
