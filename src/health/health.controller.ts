import { Controller, Get, HttpStatus, HttpCode, Inject } from '@nestjs/common';
import {
  HealthCheckService,
  HealthCheck,
  TypeOrmHealthIndicator,
  MicroserviceHealthIndicator,
  HealthIndicator,
  HealthIndicatorResult,
  HealthCheckError,
} from '@nestjs/terminus';
import { Transport } from '@nestjs/microservices';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

class RedisHealthIndicator extends HealthIndicator {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    try {
      const start = Date.now();
      const result = await this.redis.ping();
      const latency = Date.now() - start;

      if (result !== 'PONG') {
        throw new Error(`Unexpected response: ${String(result)}`);
      }

      return this.getStatus(key, true, {
        latency: `${String(latency)}ms`,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';

      throw new HealthCheckError(
        'Redis check failed',
        this.getStatus(key, false, {
          message: errorMessage,
          timestamp: new Date().toISOString(),
        }),
      );
    }
  }
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
  private redisIndicator: RedisHealthIndicator;

  constructor(
    private health: HealthCheckService,
    private db: TypeOrmHealthIndicator,
    private microservice: MicroserviceHealthIndicator,
    private configService: ConfigService,
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
  ) {
    this.redisIndicator = new RedisHealthIndicator(this.redis);
  }

  @Get()
  @HealthCheck()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check application health status' })
  @ApiResponse({
    status: 200,
    description: 'Health check passed (all dependencies healthy)',
  })
  @ApiResponse({
    status: 503,
    description: 'Health check failed (one or more dependencies unhealthy)',
  })
  check() {
    return this.health.check([
      () => this.db.pingCheck('database', { timeout: 5000 }),
      () => this.redisIndicator.isHealthy('redis'),
      () =>
        this.microservice.pingCheck('kafka', {
          transport: Transport.KAFKA,
          options: {
            client: {
              brokers: [
                this.configService.get<string>(
                  'KAFKA_BROKERS',
                  'localhost:9092',
                ),
              ],
              connectionTimeout: 5000,
            },
            consumer: {
              groupId: 'health-check',
            },
          },
        }),
    ]);
  }

  @Get('live')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Liveness probe - check if app is running' })
  @ApiResponse({ status: 200, description: 'Application is running' })
  live() {
    return {
      status: 'up',
      service: 'products-api',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }

  @Get('ready')
  @HealthCheck()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Readiness probe - check if app is ready to serve requests',
  })
  @ApiResponse({
    status: 200,
    description: 'Application is ready',
  })
  @ApiResponse({
    status: 503,
    description: 'Application is not ready',
  })
  ready() {
    return this.health.check([
      () => this.db.pingCheck('database', { timeout: 5000 }),
      () => this.redisIndicator.isHealthy('redis'),
      () =>
        this.microservice.pingCheck('kafka', {
          transport: Transport.KAFKA,
          options: {
            client: {
              brokers: [
                this.configService.get<string>(
                  'KAFKA_BROKERS',
                  'localhost:9092',
                ),
              ],
              connectionTimeout: 5000,
            },
            consumer: {
              groupId: 'health-check',
            },
          },
        }),
    ]);
  }

  @Get('detailed')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Get detailed health status for all dependencies (non-failing)',
  })
  @ApiResponse({
    status: 200,
    description: 'Detailed health report',
  })
  async detailed() {
    const results = await Promise.allSettled([
      this.checkDependency('database', async () =>
        this.db.pingCheck('database', { timeout: 5000 }),
      ),
      this.checkDependency('redis', async () =>
        this.redisIndicator.isHealthy('redis'),
      ),
      this.checkDependency('kafka', async () =>
        this.microservice.pingCheck('kafka', {
          transport: Transport.KAFKA,
          options: {
            client: {
              brokers: [
                this.configService.get<string>(
                  'KAFKA_BROKERS',
                  'localhost:9092',
                ),
              ],
              connectionTimeout: 5000,
            },
            consumer: {
              groupId: 'health-check',
            },
          },
        }),
      ),
    ]);

    const details = {} as Record<string, unknown>;
    let allHealthy = true;

    for (const result of results) {
      if (result.status === 'fulfilled') {
        const [name, value] = result.value;
        details[name] = value[name];
      }
    }

    for (const key of Object.keys(details)) {
      const status = details[key] as { status?: string };
      if (status.status !== 'up') {
        allHealthy = false;
        break;
      }
    }

    return {
      status: allHealthy ? 'up' : 'down',
      service: 'products-api',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      details,
    };
  }

  private async checkDependency(
    name: string,
    checkFn: () => Promise<unknown>,
  ): Promise<[string, Record<string, unknown>]> {
    try {
      const result = (await checkFn()) as Record<string, unknown>;
      return [name, result];
    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : (error as { message?: string })?.message || 'Unknown error';

      const errorInfo = error as {
        causes?: Array<{ key?: string; status?: string }>;
      };

      let statusInfo: Record<string, unknown> = {
        [name]: {
          status: 'down',
          message: errorMessage,
          timestamp: new Date().toISOString(),
        },
      };

      if (errorInfo.causes && errorInfo.causes.length > 0) {
        const cause = errorInfo.causes[0];
        if (cause.key) {
          statusInfo = {
            [cause.key]: {
              status: 'down',
              message: errorMessage,
              timestamp: new Date().toISOString(),
            },
          };
        }
      }

      return [name, statusInfo];
    }
  }
}
