import { Test, TestingModule } from '@nestjs/testing';
import { ProductsController } from './products.controller';
import { ProductsService, StockDeductionResult } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { DeductStockDto } from './dto/deduct-stock.dto';

const mockProductsService = {
  create: jest.fn(),
  findAll: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  remove: jest.fn(),
  deductStock: jest.fn(),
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

  describe('deductStock', () => {
    it('should deduct stock from a product', async () => {
      const deductStockDto: DeductStockDto = { quantity: 2 };
      const expectedResult: StockDeductionResult = {
        success: true,
        status: 'COMPLETED',
        productId: '1',
        previousStock: 10,
        newStock: 8,
        quantityDeducted: 2,
        eventSent: true,
        compensationRequired: false,
      };
      mockProductsService.deductStock.mockResolvedValue(expectedResult);

      const result = await controller.deductStock('1', deductStockDto);

      expect(result).toEqual(expectedResult);
      expect(mockProductsService.deductStock).toHaveBeenCalledWith(
        '1',
        deductStockDto,
      );
    });
  });
});
