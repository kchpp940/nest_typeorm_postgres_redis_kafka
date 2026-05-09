import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UpdateProductDto } from './update-product.dto';

describe('UpdateProductDto', () => {
  describe('Partial update with price field', () => {
    describe('Valid inputs - should convert to number', () => {
      it('should accept number type directly', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          price: 99.99,
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(typeof dto.price).toBe('number');
        expect(dto.price).toBe(99.99);
      });

      it('should convert valid number string to number', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          price: '199.99',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(typeof dto.price).toBe('number');
        expect(dto.price).toBe(199.99);
      });

      it('should convert string with whitespace', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          price: '  299.99  ',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBe(299.99);
      });

      it('should allow partial update with only name', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          name: 'Updated Name',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBeUndefined();
      });

      it('should allow partial update with name and price string', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          name: 'Updated Name',
          price: '599.99',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.name).toBe('Updated Name');
        expect(typeof dto.price).toBe('number');
        expect(dto.price).toBe(599.99);
      });
    });

    describe('Invalid inputs - should fail validation', () => {
      it('should reject invalid price string in partial update', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          price: 'invalid',
        });
        expect(Number.isNaN(dto.price as number)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
        expect(errors[0].property).toBe('price');
      });

      it('should reject empty string price in partial update', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          price: '',
        });
        expect(Number.isNaN(dto.price as number)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject negative price in partial update', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          price: '-100',
        });
        expect(dto.price).toBe(-100);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
        expect(errors[0].property).toBe('price');
      });

      it('should reject null price', async () => {
        const dto = plainToInstance(UpdateProductDto, {
          price: null,
        });
        expect(Number.isNaN(dto.price as number)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Partial update with stock field', () => {
    it('should convert stock string to number', async () => {
      const dto = plainToInstance(UpdateProductDto, {
        stock: '50',
      });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
      expect(typeof dto.stock).toBe('number');
      expect(dto.stock).toBe(50);
    });

    it('should reject invalid stock string', async () => {
      const dto = plainToInstance(UpdateProductDto, {
        stock: 'abc',
      });
      expect(Number.isNaN(dto.stock as number)).toBe(true);
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});
