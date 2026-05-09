import { Transform } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';

const DECIMAL_PATTERN = /^-?\d*\.?\d+$/;

function transformToNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') {
    return NaN;
  }

  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return NaN;
    }
    return value;
  }

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') {
      return NaN;
    }

    if (!DECIMAL_PATTERN.test(trimmed)) {
      return NaN;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return NaN;
    }
    return parsed;
  }

  return NaN;
}

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @Transform(({ value }) => transformToNumber(value))
  @IsNumber()
  @Min(0)
  price: number;

  @Transform(({ value }) => transformToNumber(value))
  @IsNumber()
  @Min(0)
  stock: number;
}
