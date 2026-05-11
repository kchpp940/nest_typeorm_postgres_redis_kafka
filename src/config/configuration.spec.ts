import configuration from './configuration';

describe('Configuration', () => {
  let initialEnv: NodeJS.ProcessEnv;

  beforeAll(() => {
    initialEnv = { ...process.env };
  });

  afterAll(() => {
    process.env = { ...initialEnv };
  });

  beforeEach(() => {
    process.env = { ...initialEnv };
  });

  afterEach(() => {
    process.env = { ...initialEnv };
  });

  describe('Development Environment Defaults', () => {
    beforeEach(() => {
      delete process.env.NODE_ENV;
      delete process.env.PORT;
      delete process.env.DB_HOST;
      delete process.env.DB_PORT;
      delete process.env.DB_USERNAME;
      delete process.env.DB_PASSWORD;
      delete process.env.DB_DATABASE;
      delete process.env.REDIS_HOST;
      delete process.env.REDIS_PORT;
      delete process.env.KAFKA_BROKERS;
      delete process.env.KAFKA_CONSUMER_GROUP_ID;
      delete process.env.SWAGGER_TITLE;
      delete process.env.SWAGGER_DESCRIPTION;
      delete process.env.SWAGGER_VERSION;
      delete process.env.SWAGGER_PATH;
      delete process.env.THROTTLER_TTL;
      delete process.env.THROTTLER_LIMIT;
    });

    it('should use default development environment', () => {
      const config = configuration();
      expect(config.environment).toBe('development');
    });

    it('should use default port 3000', () => {
      const config = configuration();
      expect(config.port).toBe(3000);
    });

    it('should use default database configuration', () => {
      const config = configuration();
      expect(config.database.host).toBe('localhost');
      expect(config.database.port).toBe(5432);
      expect(config.database.username).toBe('postgres');
      expect(config.database.password).toBe('postgres');
      expect(config.database.database).toBe('products_db');
    });

    it('should use default Redis configuration', () => {
      const config = configuration();
      expect(config.redis.host).toBe('localhost');
      expect(config.redis.port).toBe(6379);
    });

    it('should use default Kafka configuration', () => {
      const config = configuration();
      expect(config.kafka.brokers).toEqual(['localhost:9092']);
      expect(config.kafka.consumerGroupId).toBe('products-consumer');
    });

    it('should use default Swagger configuration', () => {
      const config = configuration();
      expect(config.swagger.title).toBe(
        'Products API (NestJS + Postgres + Redis + Kafka)',
      );
      expect(config.swagger.description).toBe(
        'API for managing products using NestJS, TypeORM (Postgres), Redis for Caching, and Kafka for Event Streaming.',
      );
      expect(config.swagger.version).toBe('1.0');
      expect(config.swagger.path).toBe('api');
    });

    it('should use default throttler configuration', () => {
      const config = configuration();
      expect(config.throttler.ttl).toBe(60000);
      expect(config.throttler.limit).toBe(10);
    });
  });

  describe('Custom Configuration Values', () => {
    beforeEach(() => {
      process.env.NODE_ENV = 'production';
      process.env.PORT = '8080';
      process.env.DB_HOST = 'db.example.com';
      process.env.DB_PORT = '5433';
      process.env.DB_USERNAME = 'admin';
      process.env.DB_PASSWORD = 'secret123';
      process.env.DB_DATABASE = 'custom_db';
      process.env.REDIS_HOST = 'redis.example.com';
      process.env.REDIS_PORT = '6380';
      process.env.KAFKA_BROKERS = 'broker1:9092,broker2:9092,broker3:9092';
      process.env.KAFKA_CONSUMER_GROUP_ID = 'custom-consumer-group';
      process.env.SWAGGER_TITLE = 'Custom API';
      process.env.SWAGGER_DESCRIPTION = 'Custom API Description';
      process.env.SWAGGER_VERSION = '2.0';
      process.env.SWAGGER_PATH = 'docs';
      process.env.THROTTLER_TTL = '30000';
      process.env.THROTTLER_LIMIT = '5';
    });

    it('should read custom environment setting', () => {
      const config = configuration();
      expect(config.environment).toBe('production');
    });

    it('should read custom port', () => {
      const config = configuration();
      expect(config.port).toBe(8080);
    });

    it('should read custom database configuration', () => {
      const config = configuration();
      expect(config.database.host).toBe('db.example.com');
      expect(config.database.port).toBe(5433);
      expect(config.database.username).toBe('admin');
      expect(config.database.password).toBe('secret123');
      expect(config.database.database).toBe('custom_db');
    });

    it('should read custom Redis configuration', () => {
      const config = configuration();
      expect(config.redis.host).toBe('redis.example.com');
      expect(config.redis.port).toBe(6380);
    });

    it('should read custom Kafka configuration', () => {
      const config = configuration();
      expect(config.kafka.brokers).toEqual([
        'broker1:9092',
        'broker2:9092',
        'broker3:9092',
      ]);
      expect(config.kafka.consumerGroupId).toBe('custom-consumer-group');
    });

    it('should read custom Swagger configuration', () => {
      const config = configuration();
      expect(config.swagger.title).toBe('Custom API');
      expect(config.swagger.description).toBe('Custom API Description');
      expect(config.swagger.version).toBe('2.0');
      expect(config.swagger.path).toBe('docs');
    });

    it('should read custom throttler configuration', () => {
      const config = configuration();
      expect(config.throttler.ttl).toBe(30000);
      expect(config.throttler.limit).toBe(5);
    });
  });

  describe('Configuration Structure', () => {
    it('should return complete AppConfig structure', () => {
      const config = configuration();
      expect(config).toHaveProperty('port');
      expect(config).toHaveProperty('environment');
      expect(config).toHaveProperty('database');
      expect(config).toHaveProperty('redis');
      expect(config).toHaveProperty('kafka');
      expect(config).toHaveProperty('swagger');
      expect(config).toHaveProperty('throttler');
    });

    it('should have correct types for numeric values', () => {
      const config = configuration();
      expect(typeof config.port).toBe('number');
      expect(typeof config.database.port).toBe('number');
      expect(typeof config.redis.port).toBe('number');
      expect(typeof config.throttler.ttl).toBe('number');
      expect(typeof config.throttler.limit).toBe('number');
    });

    it('should have correct types for string values', () => {
      const config = configuration();
      expect(typeof config.environment).toBe('string');
      expect(typeof config.database.host).toBe('string');
      expect(typeof config.database.username).toBe('string');
      expect(typeof config.database.password).toBe('string');
      expect(typeof config.database.database).toBe('string');
      expect(typeof config.redis.host).toBe('string');
      expect(typeof config.kafka.consumerGroupId).toBe('string');
      expect(typeof config.swagger.title).toBe('string');
      expect(typeof config.swagger.description).toBe('string');
      expect(typeof config.swagger.version).toBe('string');
      expect(typeof config.swagger.path).toBe('string');
    });

    it('should have correct types for array values', () => {
      const config = configuration();
      expect(Array.isArray(config.kafka.brokers)).toBe(true);
      expect(config.kafka.brokers.length).toBeGreaterThan(0);
      config.kafka.brokers.forEach((broker) => {
        expect(typeof broker).toBe('string');
      });
    });
  });
});
