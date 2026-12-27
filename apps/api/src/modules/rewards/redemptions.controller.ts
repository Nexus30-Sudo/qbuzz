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
import { RedemptionsService } from './redemptions.service.js';

@Controller()
export class RedemptionsController {
  constructor(private readonly redemptions: RedemptionsService) {}

  @Route(routes.redemptionsValidate)
  validate(
    @Input('params') params: RouteParams<typeof routes.redemptionsValidate>,
    @Input('body') body: RouteBody<typeof routes.redemptionsValidate>,
  ): Promise<RouteResponse<typeof routes.redemptionsValidate>> {
    return this.redemptions.validate(params.locationId, body.code);
  }

  @Route(routes.redemptionsCreate)
  redeem(
    @Input('params') params: RouteParams<typeof routes.redemptionsCreate>,
    @Input('body') body: RouteBody<typeof routes.redemptionsCreate>,
  ): Promise<RouteResponse<typeof routes.redemptionsCreate>> {
    return this.redemptions.redeem(params.locationId, body.code);
  }

  @Route(routes.redemptionsList)
  list(
    @Input('params') params: RouteParams<typeof routes.redemptionsList>,
    @Input('query') query: RouteQuery<typeof routes.redemptionsList>,
  ): Promise<RouteResponse<typeof routes.redemptionsList>> {
    return this.redemptions.list(params.locationId, query);
  }

  @Route(routes.voidRequestsCreate)
  async requestVoid(
    @Input('params') params: RouteParams<typeof routes.voidRequestsCreate>,
    @Input('body') body: RouteBody<typeof routes.voidRequestsCreate>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.voidRequestsCreate>> {
    return withEtag(
      response,
      await this.redemptions.requestVoid(params.locationId, params.redemptionId, body),
    );
  }

  @Route(routes.voidRequestsList)
  listVoidRequests(
    @Input('query') query: RouteQuery<typeof routes.voidRequestsList>,
  ): Promise<RouteResponse<typeof routes.voidRequestsList>> {
    return this.redemptions.listVoidRequests(query);
  }

  @Route(routes.voidRequestsApprove)
  async approve(
    @Input('params') params: RouteParams<typeof routes.voidRequestsApprove>,
    @Input('body') body: RouteBody<typeof routes.voidRequestsApprove>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.voidRequestsApprove>> {
    const version = requiredVersion(request);
    return withEtag(
      response,
      await this.redemptions.decide(
        params.locationId,
        params.voidRequestId,
        version,
        'approve',
        body,
      ),
    );
  }

  @Route(routes.voidRequestsReject)
  async reject(
    @Input('params') params: RouteParams<typeof routes.voidRequestsReject>,
    @Input('body') body: RouteBody<typeof routes.voidRequestsReject>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.voidRequestsReject>> {
    const version = requiredVersion(request);
    return withEtag(
      response,
      await this.redemptions.decide(
        params.locationId,
        params.voidRequestId,
        version,
        'reject',
        body,
      ),
    );
  }
}
