import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Body, Controller, Module, Patch, Post } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

interface TestResponse {
  received: CreateProductDto | UpdateProductDto;
  types: Record<string, string>;
}

@Controller('test-products')
class TestProductsController {
  @Post()
  create(@Body() dto: CreateProductDto): TestResponse {
    return {
      received: dto,
      types: {
        price: typeof dto.price,
        stock: typeof dto.stock,
      },
    };
  }

  @Patch(':id')
  update(@Body() dto: UpdateProductDto): TestResponse {
    const result: TestResponse = {
      received: dto,
      types: {},
    };
    if (dto.price !== undefined) {
      result.types['price'] = typeof dto.price;
    }
    if (dto.stock !== undefined) {
      result.types['stock'] = typeof dto.stock;
    }
    return result;
  }
}

@Module({
  controllers: [TestProductsController],
})
class TestModule {}

describe('DTO Validation with Global ValidationPipe (Integration)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [TestModule],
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

  afterAll(async () => {
    await app.close();
  });

  describe('POST /test-products - CreateProductDto', () => {
    describe('Valid inputs - should return 201 and number types', () => {
      it('should accept numeric values', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: 100,
            stock: 10,
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(201);
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect((body.received as CreateProductDto).price).toBe(100);
        expect((body.received as CreateProductDto).stock).toBe(10);
      });

      it('should accept and convert valid numeric strings', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '100',
            stock: '10',
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(201);
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect((body.received as CreateProductDto).price).toBe(100);
        expect((body.received as CreateProductDto).stock).toBe(10);
      });

      it('should accept and convert decimal numeric strings', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '99.99',
            stock: '5',
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(201);
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect((body.received as CreateProductDto).price).toBeCloseTo(99.99);
        expect((body.received as CreateProductDto).stock).toBe(5);
      });

      it('should accept zero values as strings', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '0',
            stock: '0',
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(201);
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect((body.received as CreateProductDto).price).toBe(0);
        expect((body.received as CreateProductDto).stock).toBe(0);
      });

      it('should accept zero values as numbers', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: 0,
            stock: 0,
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(201);
        expect((body.received as CreateProductDto).price).toBe(0);
        expect((body.received as CreateProductDto).stock).toBe(0);
      });
    });

    describe('Invalid inputs - should return 400', () => {
      it('should reject empty string for price', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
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
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '-5',
            stock: '10',
          });

        expect(response.status).toBe(400);
      });

      it('should reject null', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: null,
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject missing price', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should reject missing stock', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: 100,
          });

        expect(response.status).toBe(400);
      });
    });

    describe('@Transform behavior', () => {
      it('should NOT convert empty strings to 0', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '',
            stock: '10',
          });

        expect(response.status).toBe(400);
      });

      it('should NOT bypass custom @Transform for invalid strings', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: 'invalid',
            stock: '10',
          });

        expect(response.status).toBe(400);
      });

      it('should NOT convert empty array to 0', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: [],
            stock: 10,
          });

        expect(response.status).toBe(400);
      });

      it('should properly convert valid string numbers', async () => {
        const response = await request(app.getHttpServer())
          .post('/test-products')
          .send({
            name: 'Test Product',
            description: 'Test Description',
            price: '250.50',
            stock: '100',
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(201);
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
        expect((body.received as CreateProductDto).price).toBeCloseTo(250.5);
        expect((body.received as CreateProductDto).stock).toBe(100);
      });
    });
  });

  describe('PATCH /test-products/:id - UpdateProductDto', () => {
    describe('Valid inputs - should return 200 and number types', () => {
      it('should accept and convert price string', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            price: '99.99',
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(200);
        expect(body.types.price).toBe('number');
        expect((body.received as UpdateProductDto).price).toBeCloseTo(99.99);
      });

      it('should accept and convert stock string', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            stock: '50',
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(200);
        expect(body.types.stock).toBe('number');
        expect((body.received as UpdateProductDto).stock).toBe(50);
      });

      it('should accept both price and stock as strings', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            price: '199.99',
            stock: '25',
          });

        const body = response.body as TestResponse;
        expect(response.status).toBe(200);
        expect(body.types.price).toBe('number');
        expect(body.types.stock).toBe('number');
      });

      it('should accept empty body (partial update)', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({});

        expect(response.status).toBe(200);
      });
    });

    describe('Invalid inputs - should return 400', () => {
      it('should reject empty string for price in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            price: '',
          });

        expect(response.status).toBe(400);
      });

      it('should reject NaN for stock in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            stock: NaN,
          });

        expect(response.status).toBe(400);
      });

      it('should reject Infinity for price in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            price: Infinity,
          });

        expect(response.status).toBe(400);
      });

      it('should reject array for stock in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            stock: [1, 2, 3],
          });

        expect(response.status).toBe(400);
      });

      it('should reject object for price in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            price: { amount: 100 },
          });

        expect(response.status).toBe(400);
      });

      it('should reject mixed string in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            price: '100USD',
          });

        expect(response.status).toBe(400);
      });

      it('should reject negative stock in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            stock: '-1',
          });

        expect(response.status).toBe(400);
      });

      it('should reject scientific notation in PATCH', async () => {
        const response = await request(app.getHttpServer())
          .patch('/test-products/1')
          .send({
            price: '1e10',
          });

        expect(response.status).toBe(400);
      });
    });
  });

  describe('Other DTO fields - should not be affected by numeric transforms', () => {
    it('should keep name as string type', async () => {
      const response = await request(app.getHttpServer())
        .post('/test-products')
        .send({
          name: 'Test Product',
          description: 'Test Description',
          price: 100,
          stock: 10,
        });

      const body = response.body as TestResponse;
      expect(response.status).toBe(201);
      expect(typeof (body.received as CreateProductDto).name).toBe('string');
      expect((body.received as CreateProductDto).name).toBe('Test Product');
    });

    it('should keep description as string type', async () => {
      const response = await request(app.getHttpServer())
        .post('/test-products')
        .send({
          name: 'Test Product',
          description: 'Test Description',
          price: 100,
          stock: 10,
        });

      const body = response.body as TestResponse;
      expect(response.status).toBe(201);
      expect(typeof (body.received as CreateProductDto).description).toBe(
        'string',
      );
      expect((body.received as CreateProductDto).description).toBe(
        'Test Description',
      );
    });

    it('should reject non-string name', async () => {
      const response = await request(app.getHttpServer())
        .post('/test-products')
        .send({
          name: 123,
          description: 'Test Description',
          price: 100,
          stock: 10,
        });

      expect(response.status).toBe(400);
    });

    it('should reject empty name', async () => {
      const response = await request(app.getHttpServer())
        .post('/test-products')
        .send({
          name: '',
          description: 'Test Description',
          price: 100,
          stock: 10,
        });

      expect(response.status).toBe(400);
    });

    it('should reject non-string description', async () => {
      const response = await request(app.getHttpServer())
        .post('/test-products')
        .send({
          name: 'Test Product',
          description: 123,
          price: 100,
          stock: 10,
        });

      expect(response.status).toBe(400);
    });

    it('should reject extra fields (forbidNonWhitelisted)', async () => {
      const response = await request(app.getHttpServer())
        .post('/test-products')
        .send({
          name: 'Test Product',
          description: 'Test Description',
          price: 100,
          stock: 10,
          extraField: 'should be rejected',
        });

      expect(response.status).toBe(400);
    });
  });
});
