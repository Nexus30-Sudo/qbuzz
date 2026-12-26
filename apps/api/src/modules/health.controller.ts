import { Controller, Inject } from '@nestjs/common';
import { routes, type RouteResponse } from '@qbuzz/contracts';
import type pg from 'pg';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { problem } from '../common/problem.js';
import { Route } from '../common/route.decorator.js';
import { PG_POOL } from '../database/database.module.js';

@Controller()
export class HealthController {
  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** Liveness never touches dependencies, so a database outage does not restart healthy pods. */
  @Route(routes.healthLive)
  live(): RouteResponse<typeof routes.healthLive> {
    return { status: 'ok', version: this.config.version, checks: {} };
  }

  @Route(routes.healthReady)
  async ready(): Promise<RouteResponse<typeof routes.healthReady>> {
    try {
      await this.pool.query('select 1');
    } catch {
      throw problem.unavailable('The database is not reachable.');
    }
    return { status: 'ok', version: this.config.version, checks: { database: 'ok' } };
  }
}
