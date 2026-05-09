import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateProductDto } from './create-product.dto';

describe('CreateProductDto', () => {
  describe('Price field transformation and validation', () => {
    const baseValidData = {
      name: 'Test Product',
      description: 'Test Description',
      stock: 10,
    };

    describe('Valid inputs - should convert to number', () => {
      it('should accept number type directly', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: 99.99,
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(typeof dto.price).toBe('number');
        expect(dto.price).toBe(99.99);
      });

      it('should convert valid number string to number', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '99.99',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(typeof dto.price).toBe('number');
        expect(dto.price).toBe(99.99);
      });

      it('should convert integer string to number', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '100',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(typeof dto.price).toBe('number');
        expect(dto.price).toBe(100);
      });

      it('should convert string with leading/trailing whitespace', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '  199.99  ',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBe(199.99);
      });

      it('should convert zero string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '0',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBe(0);
      });

      it('should convert decimal without leading zero', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '.99',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBe(0.99);
      });

      it('should convert negative number string (but will fail Min(0) validation)', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '-50',
        });
        expect(dto.price).toBe(-50);
        expect(typeof dto.price).toBe('number');
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
        expect(errors[0].property).toBe('price');
      });
    });

    describe('Invalid inputs - should fail validation', () => {
      it('should reject empty string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
        expect(errors[0].property).toBe('price');
      });

      it('should reject whitespace-only string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '   ',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject null', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: null,
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject undefined string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: 'undefined',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject non-numeric string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: 'abc',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject mixed alphanumeric string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '123abc',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject Infinity string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: 'Infinity',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject negative Infinity string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '-Infinity',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject NaN string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: 'NaN',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject scientific notation string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '1e3',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject negative scientific notation string', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '1e-5',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject decimal point only', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '.',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject trailing decimal point', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '99.',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject multiple decimal points', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '99.99.99',
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should accept leading zeros with decimal point', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '0099.99',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBe(99.99);
      });

      it('should accept leading zeros without decimal point and convert correctly', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '0099',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBe(99);
      });

      it('should accept exactly zero', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '0.00',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(dto.price).toBe(0);
      });

      it('should accept maximum precision decimal', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: '999999999999.99',
        });
        const errors = await validate(dto);
        expect(errors.length).toBe(0);
        expect(typeof dto.price).toBe('number');
        expect(dto.price).toBe(999999999999.99);
      });

      it('should reject boolean', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: true,
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject object', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: {},
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });

      it('should reject array', async () => {
        const dto = plainToInstance(CreateProductDto, {
          ...baseValidData,
          price: [123],
        });
        expect(Number.isNaN(dto.price)).toBe(true);
        const errors = await validate(dto);
        expect(errors.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Stock field transformation and validation', () => {
    const baseValidData = {
      name: 'Test Product',
      description: 'Test Description',
      price: 99.99,
    };

    it('should convert valid stock string to number', async () => {
      const dto = plainToInstance(CreateProductDto, {
        ...baseValidData,
        stock: '25',
      });
      const errors = await validate(dto);
      expect(errors.length).toBe(0);
      expect(typeof dto.stock).toBe('number');
      expect(dto.stock).toBe(25);
    });

    it('should reject invalid stock string', async () => {
      const dto = plainToInstance(CreateProductDto, {
        ...baseValidData,
        stock: 'invalid',
      });
      expect(Number.isNaN(dto.stock)).toBe(true);
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });

    it('should reject negative stock', async () => {
      const dto = plainToInstance(CreateProductDto, {
        ...baseValidData,
        stock: '-5',
      });
      expect(dto.stock).toBe(-5);
      const errors = await validate(dto);
      expect(errors.length).toBeGreaterThan(0);
    });
  });
});
