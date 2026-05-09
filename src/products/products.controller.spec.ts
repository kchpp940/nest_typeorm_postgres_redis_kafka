import { Test, TestingModule } from '@nestjs/testing';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { SearchProductsDto, SortOrder } from './dto/search-products.dto';
import { PaginatedResult } from './types/paginated-result.type';
import { Product } from './entities/product.entity';

const mockProductsService = {
  create: jest.fn(),
  findAll: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  search: jest.fn(),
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

      const expectedResult = { id: '1', ...createProductDto } as Product;
      mockProductsService.create.mockResolvedValue(expectedResult);

      const result = await controller.create(createProductDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.create).toHaveBeenCalledWith(createProductDto);
    });
  });

  describe('findAll (GET /products)', () => {
    it('should return paginated result without any query params', async () => {
      const expectedResult: PaginatedResult<Product> = {
        items: [
          {
            id: '1',
            name: 'Product 1',
            description: 'Desc',
            price: 10,
            stock: 10,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll({});

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({});
    });

    it('should search with keyword parameter', async () => {
      const searchDto: SearchProductsDto = { keyword: 'laptop' };
      const expectedResult: PaginatedResult<Product> = {
        items: [],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({
        keyword: 'laptop',
      });
    });

    it('should search with price range (minPrice and maxPrice)', async () => {
      const searchDto: SearchProductsDto = { minPrice: 100, maxPrice: 500 };

      const expectedResult: PaginatedResult<Product> = {
        items: [
          {
            id: '2',
            name: 'Mid Range Product',
            description: 'Desc',
            price: 250,
            stock: 5,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({
        minPrice: 100,
        maxPrice: 500,
      });
    });

    it('should search with stock threshold (minStock and maxStock)', async () => {
      const searchDto: SearchProductsDto = { minStock: 10, maxStock: 100 };

      const expectedResult: PaginatedResult<Product> = {
        items: [
          {
            id: '3',
            name: 'In Stock Product',
            description: 'Desc',
            price: 10,
            stock: 50,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({
        minStock: 10,
        maxStock: 100,
      });
    });

    it('should search with sortOrder ASC', async () => {
      const searchDto: SearchProductsDto = { sortOrder: SortOrder.ASC };

      const expectedResult: PaginatedResult<Product> = {
        items: [
          {
            id: 'oldest',
            name: 'Oldest Product',
            description: 'Desc',
            price: 10,
            stock: 10,
            createdAt: new Date('2024-01-01'),
            updatedAt: new Date(),
          },
        ],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({
        sortOrder: SortOrder.ASC,
      });
    });

    it('should search with sortOrder DESC', async () => {
      const searchDto: SearchProductsDto = { sortOrder: SortOrder.DESC };

      const expectedResult: PaginatedResult<Product> = {
        items: [
          {
            id: 'newest',
            name: 'Newest Product',
            description: 'Desc',
            price: 10,
            stock: 10,
            createdAt: new Date('2024-12-31'),
            updatedAt: new Date(),
          },
        ],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({
        sortOrder: SortOrder.DESC,
      });
    });

    it('should search with cursor pagination', async () => {
      const searchDto: SearchProductsDto = { cursor: 'base64encodedcursor==' };

      const expectedResult: PaginatedResult<Product> = {
        items: [
          {
            id: 'next-page-1',
            name: 'Next Page Product',
            description: 'Desc',
            price: 10,
            stock: 10,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        nextCursor: 'next-cursor==',
        hasMore: true,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({
        cursor: 'base64encodedcursor==',
      });
    });

    it('should search with limit parameter', async () => {
      const searchDto: SearchProductsDto = { limit: 50 };

      const expectedResult: PaginatedResult<Product> = {
        items: [],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith({
        limit: 50,
      });
    });

    it('should search with all parameters combined', async () => {
      const searchDto: SearchProductsDto = {
        keyword: 'phone',
        minPrice: 200,
        maxPrice: 1000,
        minStock: 5,
        maxStock: 50,
        sortOrder: SortOrder.DESC,
        cursor: 'some-cursor==',
        limit: 10,
      };

      const expectedResult: PaginatedResult<Product> = {
        items: [
          {
            id: '1',
            name: 'Smart Phone',
            description: 'A great phone',
            price: 500,
            stock: 20,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
        nextCursor: 'next-cursor==',
        hasMore: true,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.search).toHaveBeenCalledWith(searchDto);
    });

    it('should return empty result when no matches found', async () => {
      const searchDto: SearchProductsDto = { keyword: 'nonexistent-item' };

      const expectedResult: PaginatedResult<Product> = {
        items: [],
        nextCursor: null,
        hasMore: false,
      };

      mockProductsService.search.mockResolvedValue(expectedResult);

      const result = await controller.findAll(searchDto);

      expect(result.items.length).toBe(0);
      expect(result.hasMore).toBe(false);
      expect(result.nextCursor).toBeNull();
    });
  });

  describe('findOne', () => {
    it('should return a product', async () => {
      const expectedResult = {
        id: '1',
        name: 'Product 1',
        description: 'Desc',
        price: 10,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mockProductsService.findOne.mockResolvedValue(expectedResult);

      const result = await controller.findOne('1');

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.findOne).toHaveBeenCalledWith('1');
    });
  });

  describe('update', () => {
    it('should update a product', async () => {
      const updateProductDto: UpdateProductDto = { name: 'Updated Name' };
      const expectedResult = {
        id: '1',
        name: 'Updated Name',
        description: 'Desc',
        price: 10,
        stock: 10,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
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
