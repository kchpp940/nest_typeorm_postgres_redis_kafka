import { Controller, Get, Inject } from '@nestjs/common';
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

// Indicador Customizado para Redis (ioredis)
class RedisHealthIndicator extends HealthIndicator {
    constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {
        super();
    }

    async isHealthy(key: string): Promise<HealthIndicatorResult> {
        try {
            await this.redis.ping();
            return this.getStatus(key, true);
        } catch (error) {
            throw new HealthCheckError(
                'Redis check failed',
                this.getStatus(key, false, { message: error.message }),
            );
        }
    }
}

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
    check() {
        return this.health.check([
            // Verifica banco (Postgres)
            () => this.db.pingCheck('database'),

            // Verifica Redis
            () => this.redisIndicator.isHealthy('redis'),

            // Verifica Kafka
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
                        },
                        consumer: {
                            groupId: 'health-check',
                        },
                    },
                }),
        ]);
    }
}
