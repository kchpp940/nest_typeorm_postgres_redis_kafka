import { Test, TestingModule } from '@nestjs/testing';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

const mockProductsService = {
  create: jest.fn(),
  findAll: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
};

describe('ProductsController', () => {
  let controller: ProductsController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        {
          provide: ProductsService,
          useValue: mockProductsService,
        },
      ],
    }).compile();

    controller = module.get<ProductsController>(ProductsController);
    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('should create a product', async () => {
      const createProductDto: CreateProductDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      };

      const expectedResult = { id: '1', ...createProductDto };
      mockProductsService.create.mockResolvedValue(expectedResult);

      const result = await controller.create(createProductDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.create).toHaveBeenCalledWith(createProductDto);
    });
  });

  describe('findAll', () => {
    it('should return all products', async () => {
      const expectedResult = [{ id: '1', name: 'Product 1' }];
      mockProductsService.findAll.mockResolvedValue(expectedResult);

      const result = await controller.findAll();

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.findAll).toHaveBeenCalled();
    });
  });

  describe('findOne', () => {
    it('should return a product', async () => {
      const expectedResult = { id: '1', name: 'Product 1' };
      mockProductsService.findOne.mockResolvedValue(expectedResult);

      const result = await controller.findOne('1');

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.findOne).toHaveBeenCalledWith('1');
    });
  });

  describe('update', () => {
    it('should update a product', async () => {
      const updateProductDto: UpdateProductDto = { name: 'Updated Name' };
      const expectedResult = { id: '1', name: 'Updated Name' };
      mockProductsService.update.mockResolvedValue(expectedResult);

      const result = await controller.update('1', updateProductDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.update).toHaveBeenCalledWith(
        '1',
        updateProductDto,
      );
    });
  });

  describe('remove', () => {
    it('should remove a product', async () => {
      mockProductsService.remove.mockResolvedValue(undefined);

      const result = await controller.remove('1');

      expect(result).toBeUndefined();
      expect(mockProductsService.remove).toHaveBeenCalledWith('1');
    });
  });
});

describe('CreateProductDto Validation', () => {
  describe('valid inputs', () => {
    it('should pass validation with numeric values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: 100,
        stock: 10,
      });

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });

    it('should transform and validate string numeric values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: '100',
        stock: '10',
      });

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
      expect(dto.price).toBe(100);
      expect(dto.stock).toBe(10);
    });

    it('should transform and validate decimal string values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: '99.99',
        stock: '5',
      });

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
      expect(dto.price).toBeCloseTo(99.99);
      expect(dto.stock).toBe(5);
    });

    it('should pass validation with zero values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: '0',
        stock: '0',
      });

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
    });
  });

  describe('invalid inputs', () => {
    it('should fail validation for non-numeric string values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: 'abc',
        stock: '10',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const priceError = errors.find((e) => e.property === 'price');
      expect(priceError).toBeDefined();
    });

    it('should fail validation for partial numeric string values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: '100a',
        stock: '10',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail validation for negative values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: -1,
        stock: 10,
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
      const priceError = errors.find((e) => e.property === 'price');
      expect(priceError).toBeDefined();
    });

    it('should fail validation for negative string values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: '-5',
        stock: '10',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail validation for empty string values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: '',
        stock: '10',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail validation for null values', async () => {
      const dto = plainToInstance(CreateProductDto, {
        name: 'Test Product',
        description: 'Test Description',
        price: null,
        stock: 10,
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});

describe('UpdateProductDto Validation', () => {
  describe('valid inputs', () => {
    it('should pass validation with partial numeric values', async () => {
      const dto = plainToInstance(UpdateProductDto, {
        price: '99.99',
      });

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
      expect(dto.price).toBeCloseTo(99.99);
    });

    it('should pass validation with partial stock values', async () => {
      const dto = plainToInstance(UpdateProductDto, {
        stock: '50',
      });

      const errors = await validate(dto);
      expect(errors.length).toBe(0);
      expect(dto.stock).toBe(50);
    });
  });

  describe('invalid inputs', () => {
    it('should fail validation for invalid price string', async () => {
      const dto = plainToInstance(UpdateProductDto, {
        price: 'invalid',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should fail validation for negative stock', async () => {
      const dto = plainToInstance(UpdateProductDto, {
        stock: '-1',
      });

      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});
