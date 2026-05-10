import { plainToInstance } from 'class-transformer';
import {
  IsString,
  IsNumber,
  IsArray,
  IsNotEmpty,
  IsOptional,
  validateSync,
  Min,
} from 'class-validator';

class DatabaseEnv {
  @IsString()
  @IsNotEmpty()
  DB_HOST: string;

  @IsNumber()
  @Min(1)
  DB_PORT: number;

  @IsString()
  @IsNotEmpty()
  DB_USERNAME: string;

  @IsString()
  @IsNotEmpty()
  DB_PASSWORD: string;

  @IsString()
  @IsNotEmpty()
  DB_DATABASE: string;
}

class RedisEnv {
  @IsString()
  @IsNotEmpty()
  REDIS_HOST: string;

  @IsNumber()
  @Min(1)
  REDIS_PORT: number;
}

class KafkaEnv {
  @IsArray()
  @IsString({ each: true })
  KAFKA_BROKERS: string[];

  @IsString()
  @IsOptional()
  KAFKA_CONSUMER_GROUP_ID: string;
}

class AppEnv {
  @IsNumber()
  @Min(1)
  @IsOptional()
  PORT: number;

  @IsString()
  @IsOptional()
  NODE_ENV: string;

  DB_HOST?: string;
  DB_PORT?: number;
  DB_USERNAME?: string;
  DB_PASSWORD?: string;
  DB_DATABASE?: string;
  REDIS_HOST?: string;
  REDIS_PORT?: number;
  KAFKA_BROKERS?: string[];
  KAFKA_CONSUMER_GROUP_ID?: string;
  SWAGGER_TITLE?: string;
  SWAGGER_DESCRIPTION?: string;
  SWAGGER_VERSION?: string;
  SWAGGER_PATH?: string;
  THROTTLER_TTL?: number;
  THROTTLER_LIMIT?: number;
}

export function validate(config: Record<string, unknown>) {
  const isProduction = config.NODE_ENV === 'production';

  if (isProduction) {
    const databaseConfig = plainToInstance(DatabaseEnv, config);
    const redisConfig = plainToInstance(RedisEnv, config);
    const kafkaConfig = plainToInstance(KafkaEnv, {
      ...config,
      KAFKA_BROKERS: (config.KAFKA_BROKERS as string)?.split(','),
    });

    const errors = [
      ...validateSync(databaseConfig, {
        skipMissingProperties: false,
        whitelist: true,
      }),
      ...validateSync(redisConfig, {
        skipMissingProperties: false,
        whitelist: true,
      }),
      ...validateSync(kafkaConfig, {
        skipMissingProperties: false,
        whitelist: true,
      }),
    ];

    if (errors.length > 0) {
      const errorMessages = errors
        .map((error) => {
          if (error.constraints) {
            const constraints = Object.values(error.constraints);
            return `${error.property}: ${constraints.join(', ')}`;
          }
          return error.property;
        })
        .join('\n');

      throw new Error(
        `生产环境配置验证失败，请检查以下配置项：\n${errorMessages}\n\n` +
          `生产环境必须显式配置以下环境变量：\n` +
          `- DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_DATABASE\n` +
          `- REDIS_HOST, REDIS_PORT\n` +
          `- KAFKA_BROKERS`,
      );
    }
  }

  const appConfig = plainToInstance(AppEnv, config);
  const appErrors = validateSync(appConfig, {
    skipMissingProperties: true,
    whitelist: true,
  });

  if (appErrors.length > 0) {
    const errorMessages = appErrors
      .map((error) => {
        if (error.constraints) {
          const constraints = Object.values(error.constraints);
          return `${error.property}: ${constraints.join(', ')}`;
        }
        return error.property;
      })
      .join('\n');
    throw new Error(`配置验证失败：\n${errorMessages}`);
  }

  return config;
}
