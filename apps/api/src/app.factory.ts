import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { resolveTraceId } from '@qbuzz/telemetry';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import type { AppConfig } from './config/config.js';
import { truncate } from './common/http.js';
import { RequestContext } from './common/request-context.js';
import { AppModule } from './app.module.js';

/** Builds the HTTP application. Shared by main.ts and the integration tests. */
export async function createApp(config: AppConfig): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule.forRoot(config), {
    bufferLogs: true,
    bodyParser: false,
  });
  app.useLogger(app.get(Logger));
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  // Request context first: trace id and client details for logs, audit and problem responses.
  app.use((request: Request & { id?: string }, response: Response, next: NextFunction) => {
    const traceId = resolveTraceId(request.headers['x-request-id']);
    request.id = traceId;
    response.setHeader('X-Request-Id', traceId);
    RequestContext.run(
      { traceId, ip: request.ip ?? null, userAgent: truncate(request.headers['user-agent']) },
      () => next(),
    );
  });

  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '100kb' });
  app.use((_request: Request, response: Response, next: NextFunction) => {
    // API responses are per-user and must never be cached by shared caches.
    response.setHeader('Cache-Control', 'no-store');
    next();
  });
  if (config.corsOrigins.length > 0) {
    app.enableCors({ origin: config.corsOrigins, credentials: true });
  }
  app.enableShutdownHooks();
  return app;
}
