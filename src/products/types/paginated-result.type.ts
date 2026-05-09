import { ApiProperty } from '@nestjs/swagger';
import { Product } from '../entities/product.entity';

export interface PaginatedResult<T> {
  items: T[];
  nextCursor: string | null;
  hasMore: boolean;
}

export class PaginatedProductResult {
  @ApiProperty({
    description: 'Array of products',
    type: [Product],
  })
  items: Product[];

  @ApiProperty({
    description: 'Cursor for next page (base64 encoded), null if no more items',
    example:
      'eyJjcmVhdGVkQXQiOiIyMDI0LTAxLTE1VDEwOjMwOjAwLjAwMFoiLCJpZCI6IjEyMyJ9',
    nullable: true,
  })
  nextCursor: string | null;

  @ApiProperty({
    description: 'Whether there are more items to fetch',
    example: true,
  })
  hasMore: boolean;
}
