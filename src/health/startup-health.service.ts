import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleInit,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { Redis } from 'ioredis';
import { DataSource } from 'typeorm';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  ClientKafka,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';
import { AppConfigService } from '../config/config.service';

@Injectable()
export class StartupHealthService
  implements OnModuleInit, OnApplicationBootstrap
{
  private readonly logger = new Logger(StartupHealthService.name);
  private healthy = false;

  constructor(
    @Inject('REDIS_CLIENT') private readonly redis: Redis,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly configService: AppConfigService,
  ) {}

  async onModuleInit() {
    this.logger.log('=== Starting Dependency Health Checks ===');
    await this.checkAllDependencies();
  }

  onApplicationBootstrap() {
    if (this.healthy) {
      this.logger.log(
        '✅ All critical dependencies verified - Application ready',
      );
    } else {
      this.logger.warn(
        '⚠️  Application started but some critical dependencies may be unhealthy',
      );
    }
  }

  private async checkAllDependencies(): Promise<void> {
    const checks = [
      { name: 'PostgreSQL', check: () => this.checkDatabase() },
      { name: 'Redis', check: () => this.checkRedis() },
      { name: 'Kafka', check: () => this.checkKafka() },
    ];

    const results = await Promise.all(
      checks.map(async ({ name, check }) => {
        try {
          await check();
          this.logger.log(`✅ ${name} connection verified successfully`);
          return { name, success: true };
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          this.logger.error(
            `❌ ${name} connection failed: ${errorMessage}`,
            error instanceof Error ? error.stack : undefined,
          );
          return { name, success: false, error: errorMessage };
        }
      }),
    );

    const failedChecks = results.filter((r) => !r.success);
    this.healthy = failedChecks.length === 0;

    if (failedChecks.length > 0) {
      const failedNames = failedChecks.map((r) => r.name).join(', ');
      this.logger.error(
        `=== STARTUP WARNING: Critical dependencies unhealthy: ${failedNames} ===`,
      );

      if (this.configService.isProduction()) {
        this.logger.error(
          '=== PRODUCTION ENVIRONMENT: Consider restarting the service ===',
        );
      }
    } else {
      this.logger.log('=== All critical dependencies are healthy ===');
    }
  }

  private async checkDatabase(): Promise<void> {
    const dbConfig = this.configService.getDatabaseConfig();
    this.logger.log(
      `Verifying PostgreSQL connection: ${String(dbConfig.host)}:${String(dbConfig.port)}/${String(dbConfig.database)}`,
    );

    if (!this.dataSource.isInitialized) {
      throw new Error('Database connection not initialized');
    }

    const result: unknown[] = await this.dataSource.query(
      'SELECT 1 as health_check',
    );
    if (!result || result.length === 0) {
      throw new Error('Database query returned no result');
    }
  }

  private async checkRedis(): Promise<void> {
    const redisConfig = this.configService.getRedisConfig();
    this.logger.log(
      `Verifying Redis connection: ${String(redisConfig.host)}:${String(redisConfig.port)}`,
    );

    const status = this.redis.status;
    if (status !== 'connecting' && status !== 'connect' && status !== 'ready') {
      this.logger.warn(`Redis connection status: ${status}`);
    }

    const result = await this.redis.ping();
    if (result !== 'PONG') {
      throw new Error(`Redis returned unexpected response: ${String(result)}`);
    }
  }

  private async checkKafka(): Promise<void> {
    const kafkaConfig = this.configService.getKafkaConfig();
    this.logger.log(
      `Verifying Kafka connection: brokers=${kafkaConfig.brokers.join(', ')}`,
    );

    let client: ClientKafka | null = null;

    try {
      client = ClientProxyFactory.create({
        transport: Transport.KAFKA,
        options: {
          client: {
            brokers: kafkaConfig.brokers,
            connectionTimeout: 5000,
            retry: {
              retries: 1,
              maxRetryTime: 3000,
            },
          },
          consumer: {
            groupId: 'startup-health-check',
          },
        },
      }) as ClientKafka;

      await client.connect();
    } finally {
      if (client) {
        try {
          await client.close();
        } catch (e) {
          this.logger.warn(`Failed to close Kafka startup check client: ${e}`);
        }
      }
    }
  }

  isHealthy(): boolean {
    return this.healthy;
  }
}
