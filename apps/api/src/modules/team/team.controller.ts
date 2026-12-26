import { Controller } from '@nestjs/common';
import {
  routes,
  type RouteBody,
  type RouteParams,
  type RouteQuery,
  type RouteResponse,
} from '@qbuzz/contracts';
import { Input, Route } from '../../common/route.decorator.js';
import { RequestContext } from '../../common/request-context.js';
import { InvitationsService } from './invitations.service.js';
import { TeamService } from './team.service.js';

@Controller()
export class TeamController {
  constructor(
    private readonly team: TeamService,
    private readonly invitations: InvitationsService,
  ) {}

  @Route(routes.membersList)
  listMembers(
    @Input('query') query: RouteQuery<typeof routes.membersList>,
  ): Promise<RouteResponse<typeof routes.membersList>> {
    return this.team.listMembers(query);
  }

  @Route(routes.membersUpdate)
  updateMember(
    @Input('params') params: RouteParams<typeof routes.membersUpdate>,
    @Input('body') body: RouteBody<typeof routes.membersUpdate>,
  ): Promise<RouteResponse<typeof routes.membersUpdate>> {
    return this.team.updateMember(params.membershipId, body);
  }

  @Route(routes.invitationsList)
  listInvitations(
    @Input('query') query: RouteQuery<typeof routes.invitationsList>,
  ): Promise<RouteResponse<typeof routes.invitationsList>> {
    return this.team.listInvitations(query);
  }

  @Route(routes.invitationsCreate)
  createInvitation(
    @Input('body') body: RouteBody<typeof routes.invitationsCreate>,
  ): Promise<RouteResponse<typeof routes.invitationsCreate>> {
    const { tenantId } = RequestContext.tenant();
    return this.invitations.create(
      RequestContext.tx(),
      tenantId,
      body,
      RequestContext.auth().userId,
    );
  }

  @Route(routes.invitationsRevoke)
  revokeInvitation(
    @Input('params') params: RouteParams<typeof routes.invitationsRevoke>,
  ): Promise<RouteResponse<typeof routes.invitationsRevoke>> {
    return this.team.revokeInvitation(params.invitationId);
  }
}
