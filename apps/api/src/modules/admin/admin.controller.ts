import { Controller } from '@nestjs/common';
import {
  routes,
  type RouteBody,
  type RouteParams,
  type RouteQuery,
  type RouteResponse,
} from '@qbuzz/contracts';
import { Input, Route } from '../../common/route.decorator.js';
import { AdminService } from './admin.service.js';

@Controller()
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Route(routes.adminTenantsList)
  list(
    @Input('query') query: RouteQuery<typeof routes.adminTenantsList>,
  ): Promise<RouteResponse<typeof routes.adminTenantsList>> {
    return this.admin.listTenants(query);
  }

  @Route(routes.adminTenantsCreate)
  create(
    @Input('body') body: RouteBody<typeof routes.adminTenantsCreate>,
  ): Promise<RouteResponse<typeof routes.adminTenantsCreate>> {
    return this.admin.createTenant(body);
  }

  @Route(routes.adminTenantsGet)
  get(
    @Input('params') params: RouteParams<typeof routes.adminTenantsGet>,
  ): Promise<RouteResponse<typeof routes.adminTenantsGet>> {
    return this.admin.getTenant(params.tenantId);
  }

  @Route(routes.adminTenantsUpdateStatus)
  updateStatus(
    @Input('params') params: RouteParams<typeof routes.adminTenantsUpdateStatus>,
    @Input('body') body: RouteBody<typeof routes.adminTenantsUpdateStatus>,
  ): Promise<RouteResponse<typeof routes.adminTenantsUpdateStatus>> {
    return this.admin.updateTenantStatus(params.tenantId, body);
  }

  @Route(routes.adminAuditList)
  audit(
    @Input('query') query: RouteQuery<typeof routes.adminAuditList>,
  ): Promise<RouteResponse<typeof routes.adminAuditList>> {
    return this.admin.platformAudit(query);
  }
}
