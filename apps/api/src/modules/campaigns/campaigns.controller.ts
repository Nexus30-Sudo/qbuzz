import { Controller, Req, Res } from '@nestjs/common';
import {
  routes,
  type RouteBody,
  type RouteParams,
  type RouteQuery,
  type RouteResponse,
} from '@qbuzz/contracts';
import type { Request, Response } from 'express';
import { headerValue, parseIfMatch } from '../../common/http.js';
import { problem } from '../../common/problem.js';
import { Input, Route } from '../../common/route.decorator.js';
import { CampaignsService } from './campaigns.service.js';
import { QrCodesService } from './qr-codes.service.js';

function requiredVersion(request: Request): number {
  const ifMatch = headerValue(request.headers['if-match']);
  if (ifMatch === undefined) throw problem.preconditionRequired();
  const version = parseIfMatch(ifMatch);
  if (version === undefined)
    throw problem.badRequest('invalid_if_match', 'If-Match must be a version such as "3".');
  return version;
}

function withEtag<T extends { version: number }>(response: Response, body: T): T {
  response.setHeader('ETag', `"${body.version}"`);
  return body;
}

@Controller()
export class CampaignsController {
  constructor(
    private readonly campaigns: CampaignsService,
    private readonly qrCodes: QrCodesService,
  ) {}

  @Route(routes.campaignsList)
  list(
    @Input('query') query: RouteQuery<typeof routes.campaignsList>,
  ): Promise<RouteResponse<typeof routes.campaignsList>> {
    return this.campaigns.list(query);
  }

  @Route(routes.campaignsCreate)
  async create(
    @Input('body') body: RouteBody<typeof routes.campaignsCreate>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.campaignsCreate>> {
    return withEtag(response, await this.campaigns.create(body));
  }

  @Route(routes.campaignsGet)
  async get(
    @Input('params') params: RouteParams<typeof routes.campaignsGet>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.campaignsGet>> {
    return withEtag(response, await this.campaigns.get(params.campaignId));
  }

  @Route(routes.campaignsUpdate)
  async update(
    @Input('params') params: RouteParams<typeof routes.campaignsUpdate>,
    @Input('body') body: RouteBody<typeof routes.campaignsUpdate>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.campaignsUpdate>> {
    const version = requiredVersion(request);
    return withEtag(response, await this.campaigns.update(params.campaignId, version, body));
  }

  @Route(routes.campaignsTransition)
  async transition(
    @Input('params') params: RouteParams<typeof routes.campaignsTransition>,
    @Input('body') body: RouteBody<typeof routes.campaignsTransition>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.campaignsTransition>> {
    const version = requiredVersion(request);
    return withEtag(
      response,
      await this.campaigns.transition(params.campaignId, version, body.action),
    );
  }

  @Route(routes.campaignsAppearance)
  async setAppearance(
    @Input('params') params: RouteParams<typeof routes.campaignsAppearance>,
    @Input('body') body: RouteBody<typeof routes.campaignsAppearance>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.campaignsAppearance>> {
    const version = requiredVersion(request);
    return withEtag(response, await this.campaigns.setAppearance(params.campaignId, version, body));
  }

  @Route(routes.qrCodesList)
  listQrCodes(
    @Input('params') params: RouteParams<typeof routes.qrCodesList>,
  ): Promise<RouteResponse<typeof routes.qrCodesList>> {
    return this.qrCodes.list(params.campaignId);
  }

  @Route(routes.qrCodesCreate)
  async createQrCode(
    @Input('params') params: RouteParams<typeof routes.qrCodesCreate>,
    @Input('body') body: RouteBody<typeof routes.qrCodesCreate>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.qrCodesCreate>> {
    return withEtag(response, await this.qrCodes.create(params.campaignId, body.label));
  }

  @Route(routes.qrCodesUpdate)
  async updateQrCode(
    @Input('params') params: RouteParams<typeof routes.qrCodesUpdate>,
    @Input('body') body: RouteBody<typeof routes.qrCodesUpdate>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.qrCodesUpdate>> {
    const version = requiredVersion(request);
    return withEtag(
      response,
      await this.qrCodes.setStatus(params.campaignId, params.qrCodeId, version, body.status),
    );
  }
}
