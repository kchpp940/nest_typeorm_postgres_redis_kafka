import { IsNotEmpty, IsInt, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class DeductStockDto {
  @ApiProperty({
    description: '扣减数量，必须是大于等于 1 的整数',
    minimum: 1,
    example: 3,
  })
  @IsInt({ message: 'quantity must be an integer' })
  @Min(1, { message: 'quantity must be greater than or equal to 1' })
  @IsNotEmpty({ message: 'quantity is required' })
  quantity: number;
}
