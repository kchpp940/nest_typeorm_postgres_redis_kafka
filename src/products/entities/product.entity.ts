import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

@Entity()
export class Product {
  @ApiProperty({
    description: 'Product unique identifier (UUID)',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({
    description: 'Product name',
    example: 'MacBook Pro 14"',
  })
  @Column()
  name: string;

  @ApiProperty({
    description: 'Product description',
    example: 'Apple M3 Pro chip with 18GB memory',
  })
  @Column()
  description: string;

  @ApiProperty({
    description: 'Product price',
    example: 1999.99,
    minimum: 0,
  })
  @Column('decimal')
  price: number;

  @ApiProperty({
    description: 'Available stock quantity',
    example: 50,
    minimum: 0,
  })
  @Column('int')
  stock: number;

  @ApiProperty({
    description: 'Creation timestamp',
    example: '2024-01-15T10:30:00.000Z',
  })
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty({
    description: 'Last update timestamp',
    example: '2024-01-16T14:20:00.000Z',
  })
  @UpdateDateColumn()
  updatedAt: Date;
}
