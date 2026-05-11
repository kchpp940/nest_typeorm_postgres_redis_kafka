import { Injectable, Inject, Logger } from '@nestjs/common';
import {
  HealthIndicator,
  HealthIndicatorResult,
  HealthCheckError,
} from '@nestjs/terminus';
import { Redis } from 'ioredis';
import {
  ClientKafka,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';
import { AppConfigService } from '../config/config.service';

@Injectable()
export class RedisHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(RedisHealthIndicator.name);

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

      this.logger.error(
        `Redis health check failed: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );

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

@Injectable()
export class KafkaHealthIndicator extends HealthIndicator {
  private readonly logger = new Logger(KafkaHealthIndicator.name);

  constructor(private readonly configService: AppConfigService) {
    super();
  }

  async isHealthy(key: string): Promise<HealthIndicatorResult> {
    let client: ClientKafka | null = null;

    try {
      const kafkaConfig = this.configService.getKafkaConfig();
      const start = Date.now();

      client = ClientProxyFactory.create({
        transport: Transport.KAFKA,
        options: {
          client: {
            brokers: kafkaConfig.brokers,
            connectionTimeout: 5000,
            retry: {
              retries: 2,
            },
          },
          consumer: {
            groupId: 'health-check',
          },
        },
      }) as ClientKafka;

      await client.connect();

      const latency = Date.now() - start;

      return this.getStatus(key, true, {
        latency: `${String(latency)}ms`,
        brokers: kafkaConfig.brokers,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';

      this.logger.error(
        `Kafka health check failed: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );

      throw new HealthCheckError(
        'Kafka check failed',
        this.getStatus(key, false, {
          message: errorMessage,
          timestamp: new Date().toISOString(),
        }),
      );
    } finally {
      if (client) {
        try {
          await client.close();
        } catch (e) {
          this.logger.warn(`Failed to close Kafka client: ${e}`);
        }
      }
    }
  }
}
