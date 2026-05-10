import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  Logger,
  Module,
  MiddlewareConsumer,
  NestModule,
  RequestMethod,
  Controller,
  Get,
} from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsController } from '../products/products.controller';
import { ProductsService } from '../products/products.service';
import { Product } from '../products/entities/product.entity';
import { LoggingMiddleware } from './logging.middleware';
import { LogCategory } from './structured-logger';

@Controller('health')
class MockHealthController {
  @Get()
  getHealth() {
    return { status: 'ok' };
  }
}

@Module({
  controllers: [ProductsController, MockHealthController],
  providers: [
    ProductsService,
    {
      provide: getRepositoryToken(Product),
      useValue: {
        find: jest.fn(),
        findOneBy: jest.fn(),
        create: jest.fn(),
        save: jest.fn(),
        preload: jest.fn(),
        remove: jest.fn(),
      },
    },
    {
      provide: 'REDIS_CLIENT',
      useValue: {
        get: jest.fn(),
        set: jest.fn(),
        del: jest.fn(),
      },
    },
    {
      provide: 'KAFKA_SERVICE',
      useValue: {
        emit: jest.fn(),
      },
    },
  ],
})
class TestModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(LoggingMiddleware)
      .exclude(
        { path: 'health', method: RequestMethod.GET },
        { path: 'health/(.*)', method: RequestMethod.GET },
      )
      .forRoutes({ path: '*', method: RequestMethod.ALL });
  }
}

interface CapturedLog {
  level: string;
  message: string;
  context: string;
}

interface ParsedLogContext {
  traceId: string;
  category: LogCategory | string;
  operation: string;
  entityId?: string;
  topic?: string;
  result?: string;
  method?: string;
  path?: string;
  statusCode?: number;
}

describe('HTTP Layer Observability - Integration', () => {
  let app: INestApplication<App>;
  let capturedLogs: CapturedLog[] = [];

  const mockRepository = {
    find: jest.fn(),
    findOneBy: jest.fn(),
    create: jest.fn(),
    save: jest.fn(),
    preload: jest.fn(),
    remove: jest.fn(),
  };

  const mockRedis = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
  };

  const mockKafka = {
    emit: jest.fn(),
  };

  beforeEach(async () => {
    capturedLogs = [];

    jest
      .spyOn(Logger.prototype, 'log')
      .mockImplementation((message: string, context?: string) => {
        capturedLogs.push({
          level: 'log',
          message: String(message),
          context: context ? String(context) : '',
        });
      });

    jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation((message: string, context?: string) => {
        capturedLogs.push({
          level: 'error',
          message: String(message),
          context: context ? String(context) : '',
        });
      });

    mockRepository.find.mockResolvedValue([]);
    mockRepository.findOneBy.mockResolvedValue(null);
    mockRepository.create.mockReturnValue({});
    mockRepository.save.mockResolvedValue({});
    mockRepository.preload.mockResolvedValue(null);
    mockRepository.remove.mockResolvedValue(undefined);
    mockRedis.get.mockResolvedValue(null);
    mockRedis.set.mockResolvedValue('OK');
    mockRedis.del.mockResolvedValue(1);
    mockKafka.emit.mockReturnValue({ subscribe: jest.fn() });

    const module: TestingModule = await Test.createTestingModule({
      imports: [TestModule],
    })
      .overrideProvider(getRepositoryToken(Product))
      .useValue(mockRepository)
      .overrideProvider('REDIS_CLIENT')
      .useValue(mockRedis)
      .overrideProvider('KAFKA_SERVICE')
      .useValue(mockKafka)
      .compile();

    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    if (app) {
      await app.close();
    }
  });

  describe('X-Trace-Id Response Header', () => {
    it('should include X-Trace-Id in HTTP response for product endpoints', async () => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockRepository.find.mockResolvedValue([product]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      expect(response.headers['x-trace-id']).toBeDefined();
      expect(response.headers['x-trace-id']).not.toBe('');
      expect(typeof response.headers['x-trace-id']).toBe('string');
    });

    it('should use provided X-Trace-Id from request header', async () => {
      const customTraceId = 'custom-trace-id-12345';
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockRepository.find.mockResolvedValue([product]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .set('X-Trace-Id', customTraceId)
        .expect(200);

      expect(response.headers['x-trace-id']).toBe(customTraceId);
    });
  });

  describe('TraceId Consistency Across Logs', () => {
    it('should use same traceId for HTTP, Redis, DB, and Kafka logs in same request', (done) => {
      const product: Product = {
        id: 'product-123',
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 50,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockRepository.create.mockReturnValue(product);
      mockRepository.save.mockResolvedValue(product);

      capturedLogs = [];

      request(app.getHttpServer())
        .post('/products')
        .send({
          name: 'Test Product',
          description: 'Test Description',
          price: 99.99,
          stock: 50,
        })
        .expect(201)
        .end(() => {
          setTimeout(() => {
            const observabilityLogs = capturedLogs.filter((log) => {
              if (!log.context) return false;
              try {
                const context = JSON.parse(log.context) as ParsedLogContext;
                const categoryStr = String(context.category);
                return (
                  categoryStr === 'http' ||
                  categoryStr === 'redis' ||
                  categoryStr === 'db' ||
                  categoryStr === 'kafka'
                );
              } catch {
                return false;
              }
            });

            expect(observabilityLogs.length).toBeGreaterThanOrEqual(2);

            const parsedLogs = observabilityLogs.map(
              (log) => JSON.parse(log.context) as ParsedLogContext,
            );

            const traceIds = parsedLogs.map((log) => log.traceId);
            const uniqueTraceIds = [...new Set(traceIds)];

            expect(uniqueTraceIds.length).toBe(1);

            const traceId = uniqueTraceIds[0];
            expect(traceId).toBeDefined();
            expect(traceId).not.toBe('no-trace');

            const httpLogs = parsedLogs.filter(
              (log) => String(log.category) === 'http',
            );
            const redisLogs = parsedLogs.filter(
              (log) => String(log.category) === 'redis',
            );
            const dbLogs = parsedLogs.filter(
              (log) => String(log.category) === 'db',
            );
            const kafkaLogs = parsedLogs.filter(
              (log) => String(log.category) === 'kafka',
            );

            expect(httpLogs.length).toBeGreaterThan(0);
            expect(dbLogs.length).toBeGreaterThan(0);
            expect(redisLogs.length).toBeGreaterThan(0);
            expect(kafkaLogs.length).toBeGreaterThan(0);

            httpLogs.forEach((log) => expect(log.traceId).toBe(traceId));
            redisLogs.forEach((log) => expect(log.traceId).toBe(traceId));
            dbLogs.forEach((log) => expect(log.traceId).toBe(traceId));
            kafkaLogs.forEach((log) => expect(log.traceId).toBe(traceId));

            done();
          }, 50);
        });
    });
  });

  describe('Health Check Endpoint Exclusion', () => {
    it('should not produce HTTP access logs for /health endpoint', (done) => {
      capturedLogs = [];

      request(app.getHttpServer())
        .get('/health')
        .expect(200)
        .end(() => {
          setTimeout(() => {
            const httpLogs = capturedLogs.filter((log) => {
              if (!log.context) return false;
              try {
                const context = JSON.parse(log.context) as ParsedLogContext;
                return String(context.category) === 'http';
              } catch {
                return false;
              }
            });

            expect(httpLogs.length).toBe(0);

            done();
          }, 50);
        });
    });

    it('should still produce HTTP access logs for other endpoints', (done) => {
      const product: Product = {
        id: '1',
        name: 'Test Product',
        description: 'Test',
        price: 100,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockRepository.find.mockResolvedValue([product]);
      capturedLogs = [];

      request(app.getHttpServer())
        .get('/products')
        .expect(200)
        .end(() => {
          setTimeout(() => {
            const httpLogs = capturedLogs.filter((log) => {
              if (!log.context) return false;
              try {
                const context = JSON.parse(log.context) as ParsedLogContext;
                return String(context.category) === 'http';
              } catch {
                return false;
              }
            });

            expect(httpLogs.length).toBeGreaterThan(0);

            done();
          }, 50);
        });
    });
  });
});
