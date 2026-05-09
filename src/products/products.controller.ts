import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  ApiOperation,
  ApiOkResponse,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiBadRequestResponse,
  ApiQuery,
  ApiParam,
  ApiBody,
  ApiTags,
} from '@nestjs/swagger';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { SearchProductsDto, SortOrder } from './dto/search-products.dto';
import {
  PaginatedResult,
  PaginatedProductResult,
} from './types/paginated-result.type';
import { Product } from './entities/product.entity';

@ApiTags('Products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  @ApiOperation({
    summary: 'Create a new product',
    description:
      'Creates a new product in the database, caches it, and emits a Kafka event. Rate limited to 3 requests per minute.',
  })
  @ApiBody({ type: CreateProductDto, description: 'Product data to create' })
  @ApiCreatedResponse({
    description: 'Product successfully created',
    type: Product,
  })
  @ApiBadRequestResponse({
    description: 'Invalid input data (validation failed)',
  })
  create(@Body() createProductDto: CreateProductDto): Promise<Product> {
    return this.productsService.create(createProductDto);
  }

  @Get()
  @UsePipes(
    new ValidationPipe({
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  )
  @ApiOperation({
    summary: 'Search and list products with pagination',
    description:
      'Returns a paginated list of products. Supports keyword search, price range, stock threshold, sort order, and cursor-based pagination. Results are cached by query parameters.',
  })
  @ApiQuery({
    name: 'keyword',
    required: false,
    description:
      'Search keyword for product name or description (case-insensitive partial match)',
    example: 'laptop',
  })
  @ApiQuery({
    name: 'minPrice',
    required: false,
    description: 'Minimum price filter (must be >= 0)',
    example: 100,
  })
  @ApiQuery({
    name: 'maxPrice',
    required: false,
    description: 'Maximum price filter (must be >= 0)',
    example: 1000,
  })
  @ApiQuery({
    name: 'minStock',
    required: false,
    description: 'Minimum stock quantity filter (must be >= 0)',
    example: 10,
  })
  @ApiQuery({
    name: 'maxStock',
    required: false,
    description: 'Maximum stock quantity filter (must be >= 0)',
    example: 100,
  })
  @ApiQuery({
    name: 'sortOrder',
    required: false,
    enum: SortOrder,
    description: 'Sort order by creation date (default: DESC)',
    example: SortOrder.DESC,
  })
  @ApiQuery({
    name: 'cursor',
    required: false,
    description:
      'Cursor for pagination (base64 encoded, from previous response nextCursor)',
    example:
      'eyJjcmVhdGVkQXQiOiIyMDI0LTAxLTE1VDEwOjMwOjAwLjAwMFoiLCJpZCI6IjEyMyJ9',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    description: 'Number of items per page (1-100, default: 20)',
    example: 20,
  })
  @ApiOkResponse({
    description: 'Successful search with paginated results',
    type: PaginatedProductResult,
  })
  @ApiBadRequestResponse({
    description:
      'Invalid query parameters (e.g., limit <= 0, limit > 100, invalid sortOrder, non-numeric price/stock values)',
  })
  findAll(
    @Query() searchDto: SearchProductsDto,
  ): Promise<PaginatedResult<Product>> {
    return this.productsService.search(searchDto);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get product by ID',
    description:
      'Returns a single product by its UUID. Checks cache first, then database.',
  })
  @ApiParam({
    name: 'id',
    description: 'Product UUID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiOkResponse({
    description: 'Product found',
    type: Product,
  })
  @ApiNotFoundResponse({
    description: 'Product with the specified ID not found',
  })
  findOne(@Param('id') id: string): Promise<Product> {
    return this.productsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update a product',
    description:
      'Updates an existing product by ID. Updates database and cache, emits a Kafka event.',
  })
  @ApiParam({
    name: 'id',
    description: 'Product UUID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiBody({
    type: UpdateProductDto,
    description: 'Partial product data to update',
  })
  @ApiOkResponse({
    description: 'Product successfully updated',
    type: Product,
  })
  @ApiNotFoundResponse({
    description: 'Product with the specified ID not found',
  })
  @ApiBadRequestResponse({
    description: 'Invalid input data (validation failed)',
  })
  update(
    @Param('id') id: string,
    @Body() updateProductDto: UpdateProductDto,
  ): Promise<Product> {
    return this.productsService.update(id, updateProductDto);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a product',
    description:
      'Deletes a product by ID. Removes from database, invalidates cache, and emits a Kafka event.',
  })
  @ApiParam({
    name: 'id',
    description: 'Product UUID',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @ApiNoContentResponse({
    description: 'Product successfully deleted',
  })
  @ApiNotFoundResponse({
    description: 'Product with the specified ID not found',
  })
  remove(@Param('id') id: string): Promise<void> {
    return this.productsService.remove(id);
  }
}
