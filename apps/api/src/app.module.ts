import { Module, type DynamicModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { createLoggerOptions } from '@qbuzz/telemetry';
import type { IncomingMessage } from 'node:http';
import { LoggerModule } from 'nestjs-pino';
import { APP_CONFIG, type AppConfig } from './config/config.js';
import { ProblemFilter } from './common/problem.filter.js';
import { ApiInterceptor } from './core/api.interceptor.js';
import { AuditService } from './core/audit.service.js';
import { AuthGuard } from './core/auth.guard.js';
import { IdempotencyService } from './core/idempotency.service.js';
import { SessionService } from './core/session.service.js';
import { DatabaseModule } from './database/database.module.js';
import { AdminController } from './modules/admin/admin.controller.js';
import { AdminService } from './modules/admin/admin.service.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { AuthService } from './modules/auth/auth.service.js';
import { CampaignsController } from './modules/campaigns/campaigns.controller.js';
import { CampaignsService } from './modules/campaigns/campaigns.service.js';
import { FeedbackController } from './modules/feedback/feedback.controller.js';
import { FeedbackService } from './modules/feedback/feedback.service.js';
import { QrCodesService } from './modules/campaigns/qr-codes.service.js';
import { HealthController } from './modules/health.controller.js';
import { OpenApiController } from './modules/openapi.controller.js';
import { PlayController } from './modules/play/play.controller.js';
import { PlayService } from './modules/play/play.service.js';
import { RedemptionsController } from './modules/rewards/redemptions.controller.js';
import { RedemptionsService } from './modules/rewards/redemptions.service.js';
import { RewardsController } from './modules/rewards/rewards.controller.js';
import { RewardsService } from './modules/rewards/rewards.service.js';
import { VoucherCodes } from './modules/rewards/voucher-codes.js';
import { VouchersService } from './modules/rewards/vouchers.service.js';
import { InvitationAcceptanceController } from './modules/team/invitation-acceptance.controller.js';
import { InvitationAcceptanceService } from './modules/team/invitation-acceptance.service.js';
import { InvitationsService } from './modules/team/invitations.service.js';
import { TeamController } from './modules/team/team.controller.js';
import { TeamService } from './modules/team/team.service.js';
import { LocationsService } from './modules/tenant/locations.service.js';
import { TenantController } from './modules/tenant/tenant.controller.js';

/**
 * Modular monolith root. Feature modules map to the plan's module register (M01 identity and
 * tenancy, M20 operations/security so far); later phases add campaign, game, reward and other
 * modules behind the same guard, interceptor and contract registry.
 */
@Module({})
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        DatabaseModule.forRoot(config),
        LoggerModule.forRoot({
          pinoHttp: {
            ...createLoggerOptions({
              service: 'api',
              level: config.logLevel,
              version: config.version,
            }),
            genReqId: (request: IncomingMessage) =>
              (request as IncomingMessage & { id?: string }).id ?? 'unknown',
            autoLogging: {
              ignore: (request: IncomingMessage) => request.url?.startsWith('/health') === true,
            },
            quietReqLogger: true,
          },
        }),
        ThrottlerModule.forRoot({
          throttlers: [{ name: 'default', ttl: 60_000, limit: config.rateLimitPerMinute }],
          skipIf: () => !config.rateLimitEnabled,
        }),
      ],
      controllers: [
        HealthController,
        OpenApiController,
        AuthController,
        AdminController,
        TenantController,
        TeamController,
        InvitationAcceptanceController,
        CampaignsController,
        PlayController,
        RedemptionsController,
        RewardsController,
        FeedbackController,
      ],
      providers: [
        { provide: APP_CONFIG, useValue: config },
        SessionService,
        IdempotencyService,
        AuditService,
        AuthService,
        AdminService,
        LocationsService,
        TeamService,
        InvitationsService,
        InvitationAcceptanceService,
        CampaignsService,
        QrCodesService,
        PlayService,
        {
          provide: VoucherCodes,
          useFactory: () => new VoucherCodes(config.voucherCodeSecrets),
        },
        VouchersService,
        RedemptionsService,
        RewardsService,
        FeedbackService,
        { provide: APP_FILTER, useClass: ProblemFilter },
        // Guards run in this order: rate limit first, then authentication/authorisation.
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_INTERCEPTOR, useClass: ApiInterceptor },
      ],
    };
  }
}
