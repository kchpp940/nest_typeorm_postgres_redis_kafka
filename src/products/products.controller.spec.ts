import { Test, TestingModule } from '@nestjs/testing';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';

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

    it('should return price as number type', async () => {
      const createProductDto: CreateProductDto = {
        name: 'Test Product',
        description: 'Test Description',
        price: 99.99,
        stock: 10,
      };

      const expectedResult = {
        id: '1',
        ...createProductDto,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockProductsService.create.mockResolvedValue(expectedResult);

      const result = await controller.create(createProductDto);

      expect(typeof result.price).toBe('number');
      expect(result.price).toBe(99.99);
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

    it('should return products with price as number type', async () => {
      const expectedResult = [
        {
          id: '1',
          name: 'Product 1',
          description: 'Desc 1',
          price: 99.99,
          stock: 10,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ];
      mockProductsService.findAll.mockResolvedValue(expectedResult);

      const result = await controller.findAll();

      expect(typeof result[0].price).toBe('number');
      expect(result[0].price).toBe(99.99);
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

    it('should return product with price as number type', async () => {
      const expectedResult = {
        id: '1',
        name: 'Product 1',
        description: 'Desc 1',
        price: 199.99,
        stock: 5,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockProductsService.findOne.mockResolvedValue(expectedResult);

      const result = await controller.findOne('1');

      expect(typeof result.price).toBe('number');
      expect(result.price).toBe(199.99);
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

    it('should return updated product with price as number type', async () => {
      const updateProductDto: UpdateProductDto = { price: 299.99 };
      const expectedResult = {
        id: '1',
        name: 'Product 1',
        description: 'Desc 1',
        price: 299.99,
        stock: 5,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockProductsService.update.mockResolvedValue(expectedResult);

      const result = await controller.update('1', updateProductDto);

      expect(typeof result.price).toBe('number');
      expect(result.price).toBe(299.99);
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
