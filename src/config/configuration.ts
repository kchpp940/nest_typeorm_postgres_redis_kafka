export interface DatabaseConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}

export interface RedisConfig {
  host: string;
  port: number;
}

export interface KafkaConfig {
  brokers: string[];
  consumerGroupId: string;
}

export interface SwaggerConfig {
  title: string;
  description: string;
  version: string;
  path: string;
}

export interface ThrottlerConfig {
  ttl: number;
  limit: number;
}

export interface AppConfig {
  port: number;
  environment: string;
  database: DatabaseConfig;
  redis: RedisConfig;
  kafka: KafkaConfig;
  swagger: SwaggerConfig;
  throttler: ThrottlerConfig;
}

export default (): AppConfig => ({
  port: parseInt(process.env.PORT || '3000', 10),
  environment: process.env.NODE_ENV || 'development',
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    database: process.env.DB_DATABASE || 'products_db',
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
  },
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    consumerGroupId: process.env.KAFKA_CONSUMER_GROUP_ID || 'products-consumer',
  },
  swagger: {
    title:
      process.env.SWAGGER_TITLE ||
      'Products API (NestJS + Postgres + Redis + Kafka)',
    description:
      process.env.SWAGGER_DESCRIPTION ||
      'API for managing products using NestJS, TypeORM (Postgres), Redis for Caching, and Kafka for Event Streaming.',
    version: process.env.SWAGGER_VERSION || '1.0',
    path: process.env.SWAGGER_PATH || 'api',
  },
  throttler: {
    ttl: parseInt(process.env.THROTTLER_TTL || '60000', 10),
    limit: parseInt(process.env.THROTTLER_LIMIT || '10', 10),
  },
});
