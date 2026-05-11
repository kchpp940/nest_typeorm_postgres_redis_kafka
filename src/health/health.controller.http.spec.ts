import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { HealthController } from './health.controller';
import {
  HealthCheckService,
  TypeOrmHealthIndicator,
  MicroserviceHealthIndicator,
  HealthCheckError,
  TerminusModule,
} from '@nestjs/terminus';
import { ConfigService } from '@nestjs/config';

jest.mock('@nestjs/terminus', () => {
  const actual: Record<string, unknown> =
    jest.requireActual('@nestjs/terminus');
  return {
    ...actual,
    HealthCheck:
      () =>
      (
        _target: unknown,
        _propertyKey: string,
        descriptor: PropertyDescriptor,
      ): PropertyDescriptor => {
        return descriptor;
      },
  };
});

describe('HealthController (Integration)', () => {
  let app: INestApplication<App>;
  let controller: HealthController;

  const mockHealthCheck = jest.fn();
  const mockDbPingCheck = jest.fn();
  const mockMicroservicePingCheck = jest.fn();
  const mockConfigGet = jest.fn();
  const mockRedisPing = jest.fn();

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [TerminusModule],
      controllers: [HealthController],
      providers: [
        {
          provide: HealthCheckService,
          useValue: {
            check: mockHealthCheck,
          },
        },
        {
          provide: TypeOrmHealthIndicator,
          useValue: {
            pingCheck: mockDbPingCheck,
          },
        },
        {
          provide: MicroserviceHealthIndicator,
          useValue: {
            pingCheck: mockMicroservicePingCheck,
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: mockConfigGet,
          },
        },
        {
          provide: 'REDIS_CLIENT',
          useValue: {
            ping: mockRedisPing,
          },
        },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();

    controller = module.get<HealthController>(HealthController);

    jest.clearAllMocks();
    mockConfigGet.mockReturnValue('localhost:9092');
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }
  });

  describe('GET /health/live', () => {
    it('should return 200 with alive status', async () => {
      const response = await request(app.getHttpServer())
        .get('/health/live')
        .expect(200);

      const body = response.body as {
        status: string;
        service: string;
        timestamp: string;
        uptime: number;
      };

      expect(body.status).toBe('up');
      expect(body.service).toBe('products-api');
      expect(body.timestamp).toBeDefined();
      expect(body.uptime).toBeGreaterThanOrEqual(0);
    });

    it('should return up status via direct controller call', () => {
      const result = controller.live();

      expect(result.status).toBe('up');
      expect(result.service).toBe('products-api');
      expect(result.timestamp).toBeDefined();
      expect(result.uptime).toBeGreaterThanOrEqual(0);
    });
  });

  describe('GET /health/ready', () => {
    it('should return 200 when all dependencies are healthy', async () => {
      const successResult = {
        status: 'ok',
        info: {
          database: { status: 'up' },
          redis: { status: 'up' },
          kafka: { status: 'up' },
        },
        error: {},
        details: {
          database: { status: 'up' },
          redis: { status: 'up' },
          kafka: { status: 'up' },
        },
      };

      mockHealthCheck.mockResolvedValue(successResult);

      const result = await controller.ready();
      expect(result).toEqual(successResult);
      expect(result.status).toBe('ok');
    });

    it('should identify PostgreSQL failure in response', async () => {
      const dbErrorResult = {
        status: 'error',
        info: {
          redis: { status: 'up' },
          kafka: { status: 'up' },
        },
        error: {
          database: { status: 'down', message: 'Connection refused' },
        },
        details: {
          database: { status: 'down', message: 'Connection refused' },
          redis: { status: 'up' },
          kafka: { status: 'up' },
        },
      };

      mockHealthCheck.mockResolvedValue(dbErrorResult);

      const result = await controller.ready();

      expect(result.status).toBe('error');
      expect(result.details.database.status).toBe('down');
      expect(result.details.database.message).toBe('Connection refused');
    });

    it('should identify Redis failure in response', async () => {
      const redisErrorResult = {
        status: 'error',
        info: {
          database: { status: 'up' },
          kafka: { status: 'up' },
        },
        error: {
          redis: { status: 'down', message: 'Connection refused' },
        },
        details: {
          database: { status: 'up' },
          redis: { status: 'down', message: 'Connection refused' },
          kafka: { status: 'up' },
        },
      };

      mockHealthCheck.mockResolvedValue(redisErrorResult);

      const result = await controller.ready();

      expect(result.status).toBe('error');
      expect(result.details.redis.status).toBe('down');
      expect(result.details.redis.message).toBe('Connection refused');
    });

    it('should identify Kafka failure in response', async () => {
      const kafkaErrorResult = {
        status: 'error',
        info: {
          database: { status: 'up' },
          redis: { status: 'up' },
        },
        error: {
          kafka: { status: 'down', message: 'Broker unavailable' },
        },
        details: {
          database: { status: 'up' },
          redis: { status: 'up' },
          kafka: { status: 'down', message: 'Broker unavailable' },
        },
      };

      mockHealthCheck.mockResolvedValue(kafkaErrorResult);

      const result = await controller.ready();

      expect(result.status).toBe('error');
      expect(result.details.kafka.status).toBe('down');
      expect(result.details.kafka.message).toBe('Broker unavailable');
    });
  });

  describe('GET /health/detailed', () => {
    it('should return all dependencies healthy with status 200', async () => {
      mockDbPingCheck.mockResolvedValue({
        database: { status: 'up' },
      });
      mockRedisPing.mockResolvedValue('PONG');
      mockMicroservicePingCheck.mockResolvedValue({
        kafka: { status: 'up' },
      });

      const response = await request(app.getHttpServer())
        .get('/health/detailed')
        .expect(200);

      const body = response.body as {
        status: string;
        service: string;
        details: {
          database: { status: string };
          redis: { status: string };
          kafka: { status: string };
        };
      };

      expect(body.status).toBe('up');
      expect(body.service).toBe('products-api');
      expect(body.details.database.status).toBe('up');
      expect(body.details.redis.status).toBe('up');
      expect(body.details.kafka.status).toBe('up');
    });

    it('should return all dependencies including failed ones (not short-circuit)', async () => {
      mockDbPingCheck.mockResolvedValue({
        database: { status: 'up' },
      });
      mockRedisPing.mockRejectedValue(new Error('Connection refused'));
      mockMicroservicePingCheck.mockResolvedValue({
        kafka: { status: 'up' },
      });

      const result = await controller.detailed();

      expect(result.status).toBe('down');
      expect(result.details.database).toBeDefined();
      expect((result.details.database as { status: string }).status).toBe('up');
      expect(result.details.redis).toBeDefined();
      expect((result.details.redis as { status: string }).status).toBe('down');
      expect(result.details.kafka).toBeDefined();
      expect((result.details.kafka as { status: string }).status).toBe('up');
    });

    it('should return PostgreSQL and Redis failed but Kafka still checked', async () => {
      mockDbPingCheck.mockImplementation(() => {
        throw new HealthCheckError('PostgreSQL down', {
          database: { status: 'down', message: 'Connection refused' },
        });
      });
      mockRedisPing.mockRejectedValue(new Error('Redis connection failed'));
      mockMicroservicePingCheck.mockResolvedValue({
        kafka: { status: 'up' },
      });

      const result = await controller.detailed();

      expect(result.status).toBe('down');
      expect(result.details.database).toBeDefined();
      expect((result.details.database as { status: string }).status).toBe(
        'down',
      );
      expect(result.details.redis).toBeDefined();
      expect((result.details.redis as { status: string }).status).toBe('down');
      expect(result.details.kafka).toBeDefined();
      expect((result.details.kafka as { status: string }).status).toBe('up');
    });

    it('should return all three dependencies failing with all results included', async () => {
      mockDbPingCheck.mockImplementation(() => {
        throw new HealthCheckError('PostgreSQL down', {
          database: { status: 'down', message: 'DB unavailable' },
        });
      });
      mockRedisPing.mockRejectedValue(new Error('Redis unavailable'));
      mockMicroservicePingCheck.mockImplementation(() => {
        throw new HealthCheckError('Kafka down', {
          kafka: { status: 'down', message: 'Broker down' },
        });
      });

      const result = await controller.detailed();

      expect(result.status).toBe('down');
      expect(result.details.database).toBeDefined();
      expect((result.details.database as { status: string }).status).toBe(
        'down',
      );
      expect(result.details.redis).toBeDefined();
      expect((result.details.redis as { status: string }).status).toBe('down');
      expect(result.details.kafka).toBeDefined();
      expect((result.details.kafka as { status: string }).status).toBe('down');
    });

    it('should always return 200 status code even with failures', async () => {
      mockDbPingCheck.mockImplementation(() => {
        throw new Error('DB error');
      });
      mockRedisPing.mockRejectedValue(new Error('Redis error'));
      mockMicroservicePingCheck.mockImplementation(() => {
        throw new Error('Kafka error');
      });

      const response = await request(app.getHttpServer())
        .get('/health/detailed')
        .expect(200);

      const body = response.body as {
        status: string;
        details: Record<string, { status: string }>;
      };

      expect(body.status).toBe('down');
      expect(Object.keys(body.details)).toHaveLength(3);
      expect(body.details.database).toBeDefined();
      expect(body.details.redis).toBeDefined();
      expect(body.details.kafka).toBeDefined();
    });
  });
});
