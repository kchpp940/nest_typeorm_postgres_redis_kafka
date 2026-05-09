import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsController } from './../src/products/products.controller';
import { ProductsService } from './../src/products/products.service';
import { CreateProductDto } from './../src/products/dto/create-product.dto';

interface TestResponse {
  received: CreateProductDto;
  types: Record<string, string>;
}

const mockProductsService = {
  create: jest.fn((dto: CreateProductDto) =>
    Promise.resolve({
      received: dto,
      types: {
        price: typeof dto.price,
        stock: typeof dto.stock,
      },
    }),
  ),
  findAll: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn((_id: string, dto: Partial<CreateProductDto>) =>
    Promise.resolve({
      received: dto,
      types: {
        price: typeof dto.price,
        stock: typeof dto.stock,
      },
    }),
  ),
  remove: jest.fn(),
};

describe('Products DTO Validation (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          {
            ttl: 60000,
            limit: 100,
          },
        ]),
      ],
      controllers: [ProductsController],
      providers: [
        {
          provide: ProductsService,
          useValue: mockProductsService,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
        stopAtFirstError: false,
      }),
    );
    await app.init();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /products - CreateProductDto', () => {
    describe('Valid inputs - should return 201 and number types', () => {
      it('should accept numeric values', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: 100,
            stock: 10,
          });

        expect(response.status).toBe(201);
        const body = response.body as TestResponse;
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect(body.received.price).toBe(100);
        expect(body.received.stock).toBe(10);
      });

      it('should accept and convert valid numeric strings', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '100',
            stock: '10',
          });

        expect(response.status).toBe(201);
        const body = response.body as TestResponse;
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect(body.received.price).toBe(100);
        expect(body.received.stock).toBe(10);
      });

      it('should accept and convert decimal numeric strings', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '99.99',
            stock: '5',
          });

        expect(response.status).toBe(201);
        const body = response.body as TestResponse;
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect(body.received.price).toBeCloseTo(99.99);
        expect(body.received.stock).toBe(5);
      });

      it('should accept zero values as strings', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '0',
            stock: '0',
          });

        expect(response.status).toBe(201);
        const body = response.body as TestResponse;
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect(body.received.price).toBe(0);
        expect(body.received.stock).toBe(0);
      });
    });

    describe('Invalid inputs - should return 400', () => {
      it('should reject empty string for price', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '',
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject empty string for stock', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: 100,
            stock: '',
          });

        expect(response.status).toBe(400);
      });

      it('should reject whitespace-only string', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '   ',
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject NaN', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: NaN,
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject Infinity', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: Infinity,
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject negative Infinity', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: -Infinity,
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject scientific notation string', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '1e3',
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject array for price', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: [100],
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject object for price', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: { value: 100 },
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject non-numeric string', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: 'abc',
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject mixed alphanumeric string', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '100a',
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject negative number', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: -1,
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject negative number string', async () => {
        const response = await request(app.getHttpServer())
          .post('/products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '-5',
            stock: '10',
          });

        expect(response.status).toBe(400);
      });
    });
  });

  describe('PATCH /products/:id - UpdateProductDto', () => {
    describe('Valid inputs - should return 200 and number types', () => {
      it('should accept and convert price string', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            price: '99.99',
          });

        expect(response.status).toBe(200);
      });

      it('should accept and convert stock string', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            stock: '50',
          });

        expect(response.status).toBe(200);
      });

      it('should accept both price and stock as strings', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            price: '199.99',
            stock: '25',
          });

        expect(response.status).toBe(200);
      });

      it('should accept empty body (partial update)', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({});

        expect(response.status).toBe(200);
      });
    });

    describe('Invalid inputs - should return 400', () => {
      it('should reject empty string for price in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            price: '',
          });

        expect(response.status).toBe(400);
      });

      it('should reject NaN for stock in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            stock: NaN,
          });

        expect(response.status).toBe(400);
      });

      it('should reject Infinity for price in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            price: Infinity,
          });

        expect(response.status).toBe(400);
      });

      it('should reject array for stock in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            stock: [1, 2, 3],
          });

        expect(response.status).toBe(400);
      });

      it('should reject object for price in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            price: { amount: 100 },
          });

        expect(response.status).toBe(400);
      });

      it('should reject mixed string in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            price: '100USD',
          });

        expect(response.status).toBe(400);
      });

      it('should reject negative stock in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            stock: '-1',
          });

        expect(response.status).toBe(400);
      });

      it('should reject scientific notation in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/products/1')
          .send({
            price: '1e10',
          });

        expect(response.status).toBe(400);
      });
    });
  });
});
