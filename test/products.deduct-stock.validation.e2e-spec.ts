import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe, HttpStatus } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { ProductsController } from './../src/products/products.controller';
import { ProductsService } from './../src/products/products.service';

const mockProductsService = {
  create: jest.fn(),
  findAll: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  deductStock: jest.fn(),
};

describe('ProductsController - DeductStock Validation (e2e)', () => {
  let app: INestApplication<App>;
  const productId = '123e4567-e89b-12d3-a456-426614174000';

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        {
          provide: ProductsService,
          useValue: mockProductsService,
        },
      ],
    }).compile();

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /products/:id/deduct-stock - Validation Tests', () => {
    describe('✅ Valid Requests (should return 200)', () => {
      it('should accept quantity = 1 (minimum valid integer)', async () => {
        const expectedResult = {
          success: true,
          status: 'COMPLETED',
          productId,
          previousStock: 10,
          newStock: 9,
          quantityDeducted: 1,
          eventSent: true,
          compensationRequired: false,
        };
        mockProductsService.deductStock.mockResolvedValue(expectedResult);

        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 1 })
          .expect(HttpStatus.OK);

        expect(mockProductsService.deductStock).toHaveBeenCalledWith(
          productId,
          { quantity: 1 },
        );
      });

      it('should accept quantity = 5 (valid positive integer)', async () => {
        const expectedResult = {
          success: true,
          status: 'COMPLETED',
          productId,
          previousStock: 10,
          newStock: 5,
          quantityDeducted: 5,
          eventSent: true,
          compensationRequired: false,
        };
        mockProductsService.deductStock.mockResolvedValue(expectedResult);

        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 5 })
          .expect(HttpStatus.OK);

        expect(mockProductsService.deductStock).toHaveBeenCalledWith(
          productId,
          { quantity: 5 },
        );
      });

      it('should accept quantity = 100 (large valid integer)', async () => {
        const expectedResult = {
          success: true,
          status: 'COMPLETED',
          productId,
          previousStock: 200,
          newStock: 100,
          quantityDeducted: 100,
          eventSent: true,
          compensationRequired: false,
        };
        mockProductsService.deductStock.mockResolvedValue(expectedResult);

        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 100 })
          .expect(HttpStatus.OK);

        expect(mockProductsService.deductStock).toHaveBeenCalledWith(
          productId,
          { quantity: 100 },
        );
      });
    });

    describe('❌ Invalid Requests (should return 400)', () => {
      it('should reject quantity = 0', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 0 })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject negative quantity = -1', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: -1 })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject negative quantity = -10', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: -10 })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject decimal quantity = 1.5', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 1.5 })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject decimal quantity = 2.99', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 2.99 })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject string quantity = "abc"', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 'abc' })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject string quantity = "one"', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 'one' })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject string quantity = "3"', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: '3' })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject empty body', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({})
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject body without quantity field', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ otherField: 'value' })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject null quantity', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: null })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject undefined quantity', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: undefined })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject boolean quantity = true', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: true })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject boolean quantity = false', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: false })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject array quantity', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: [1, 2, 3] })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject object quantity', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: { value: 5 } })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });

      it('should reject extra fields (forbidNonWhitelisted)', async () => {
        await request(app.getHttpServer())
          .post(`/products/${productId}/deduct-stock`)
          .send({ quantity: 5, extraField: 'should not be allowed' })
          .expect(HttpStatus.BAD_REQUEST);

        expect(mockProductsService.deductStock).not.toHaveBeenCalled();
      });
    });
  });
});
