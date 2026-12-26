import { Controller, Get, Inject } from '@nestjs/common';
import { buildOpenApiDocument } from '@qbuzz/contracts/openapi';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { problem } from '../common/problem.js';
import { AllowWithoutContract } from '../common/route.decorator.js';

/** Serves the generated OpenAPI document (disabled in production unless OPENAPI_ENABLED=true). */
@Controller()
export class OpenApiController {
  private document: Record<string, unknown> | undefined;

  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  @Get('openapi.json')
  @AllowWithoutContract()
  openApi(): Record<string, unknown> {
    if (!this.config.openApiEnabled) throw problem.notFound('document');
    this.document ??= buildOpenApiDocument({ version: this.config.version });
    return this.document;
  }
}
