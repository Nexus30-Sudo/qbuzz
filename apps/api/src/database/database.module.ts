import {
  Global,
  Inject,
  Logger,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { createDatabase, createPool } from '@qbuzz/db';
import type pg from 'pg';
import type { AppConfig } from '../config/config.js';

export const PG_POOL = Symbol('PG_POOL');
export const DB = Symbol('DB');

class PoolLifecycle implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({})
export class DatabaseModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: DatabaseModule,
      providers: [
        {
          provide: PG_POOL,
          useFactory: () =>
            createPool(config.databaseUrl, {
              max: config.databasePoolMax,
              applicationName: 'qbuzz-api',
              onIdleError: (error) => {
                new Logger('Database').warn(`Idle database connection closed: ${error.message}`);
              },
            }),
        },
        { provide: DB, useFactory: (pool: pg.Pool) => createDatabase(pool), inject: [PG_POOL] },
        PoolLifecycle,
      ],
      exports: [PG_POOL, DB],
    };
  }
}
