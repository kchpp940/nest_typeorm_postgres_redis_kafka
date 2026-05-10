import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AppConfig,
  DatabaseConfig,
  RedisConfig,
  KafkaConfig,
  SwaggerConfig,
  ThrottlerConfig,
} from './configuration';

@Injectable()
export class AppConfigService {
  constructor(private readonly configService: ConfigService<AppConfig>) {}

  getAppConfig(): AppConfig {
    return this.configService.get<AppConfig>('', { infer: true }) as AppConfig;
  }

  getPort(): number {
    return this.configService.get<number>('port', { infer: true }) as number;
  }

  getEnvironment(): string {
    return this.configService.get<string>('environment', {
      infer: true,
    }) as string;
  }

  getDatabaseConfig(): DatabaseConfig {
    return this.configService.get<DatabaseConfig>('database', {
      infer: true,
    }) as DatabaseConfig;
  }

  getRedisConfig(): RedisConfig {
    return this.configService.get<RedisConfig>('redis', {
      infer: true,
    }) as RedisConfig;
  }

  getKafkaConfig(): KafkaConfig {
    return this.configService.get<KafkaConfig>('kafka', {
      infer: true,
    }) as KafkaConfig;
  }

  getSwaggerConfig(): SwaggerConfig {
    return this.configService.get<SwaggerConfig>('swagger', {
      infer: true,
    }) as SwaggerConfig;
  }

  getThrottlerConfig(): ThrottlerConfig {
    return this.configService.get<ThrottlerConfig>('throttler', {
      infer: true,
    }) as ThrottlerConfig;
  }

  isProduction(): boolean {
    return this.getEnvironment() === 'production';
  }

  isDevelopment(): boolean {
    return this.getEnvironment() === 'development';
  }
}
