import { Transform } from 'class-transformer';
import { IsNotEmpty, IsNumber, IsString, Min } from 'class-validator';

const isScientificNotation = (str: string): boolean => {
  return /[eE]/.test(str);
};

const transformToNumber = ({ value }: { value: unknown }): number => {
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
    if (isScientificNotation(trimmed)) {
      return NaN;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      return NaN;
    }
    return parsed;
  }
  return NaN;
};

export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @Transform(transformToNumber)
  @IsNumber()
  @Min(0)
  price: number;

  @Transform(transformToNumber)
  @IsNumber()
  @Min(0)
  stock: number;
}
