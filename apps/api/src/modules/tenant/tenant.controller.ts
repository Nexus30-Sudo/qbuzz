import { Controller, Req, Res } from '@nestjs/common';
import {
  decodeCursor,
  encodeCursor,
  routes,
  type RouteBody,
  type RouteParams,
  type RouteQuery,
  type RouteResponse,
} from '@qbuzz/contracts';
import { auditEvents, tenants } from '@qbuzz/db';
import { and, desc, eq, lt, type SQL } from 'drizzle-orm';
import type { Request, Response } from 'express';
import { headerValue, parseIfMatch } from '../../common/http.js';
import { toAuditEvent, toPage, toTenant } from '../../common/mappers.js';
import { problem } from '../../common/problem.js';
import { RequestContext } from '../../common/request-context.js';
import { Input, Route } from '../../common/route.decorator.js';
import { LocationsService } from './locations.service.js';

@Controller()
export class TenantController {
  constructor(private readonly locations: LocationsService) {}

  @Route(routes.tenantGet)
  async tenant(): Promise<RouteResponse<typeof routes.tenantGet>> {
    const { tenantId } = RequestContext.tenant();
    const row = (
      await RequestContext.tx().select().from(tenants).where(eq(tenants.id, tenantId)).limit(1)
    )[0];
    if (row === undefined) throw problem.notFound('tenant');
    return toTenant(row);
  }

  @Route(routes.locationsList)
  listLocations(
    @Input('query') query: RouteQuery<typeof routes.locationsList>,
  ): Promise<RouteResponse<typeof routes.locationsList>> {
    return this.locations.list(query);
  }

  @Route(routes.locationsCreate)
  createLocation(
    @Input('body') body: RouteBody<typeof routes.locationsCreate>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.locationsCreate>> {
    return this.locations.create(body).then((location) => {
      response.setHeader('ETag', `"${location.version}"`);
      return location;
    });
  }

  @Route(routes.locationsGet)
  async getLocation(
    @Input('params') params: RouteParams<typeof routes.locationsGet>,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.locationsGet>> {
    const location = await this.locations.get(params.locationId);
    response.setHeader('ETag', `"${location.version}"`);
    return location;
  }

  @Route(routes.locationsUpdate)
  async updateLocation(
    @Input('params') params: RouteParams<typeof routes.locationsUpdate>,
    @Input('body') body: RouteBody<typeof routes.locationsUpdate>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<RouteResponse<typeof routes.locationsUpdate>> {
    const ifMatch = headerValue(request.headers['if-match']);
    if (ifMatch === undefined) throw problem.preconditionRequired();
    const version = parseIfMatch(ifMatch);
    if (version === undefined)
      throw problem.badRequest('invalid_if_match', 'If-Match must be a version such as "3".');
    const location = await this.locations.update(params.locationId, version, body);
    response.setHeader('ETag', `"${location.version}"`);
    return location;
  }

  @Route(routes.auditList)
  async auditLog(
    @Input('query') query: RouteQuery<typeof routes.auditList>,
  ): Promise<RouteResponse<typeof routes.auditList>> {
    const conditions: SQL[] = [eq(auditEvents.tenantId, RequestContext.tenant().tenantId)];
    if (query.cursor !== undefined) {
      const before = decodeCursor(query.cursor);
      if (before === null) throw problem.badRequest('invalid_cursor', 'The cursor is not valid.');
      conditions.push(lt(auditEvents.id, before));
    }
    const rows = await RequestContext.tx()
      .select()
      .from(auditEvents)
      .where(and(...conditions))
      .orderBy(desc(auditEvents.id))
      .limit(query.limit + 1);
    return toPage(rows, query.limit, toAuditEvent, encodeCursor);
  }
}
