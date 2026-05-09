import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiParam,
  ApiBody,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { DeductStockDto } from './dto/deduct-stock.dto';
import { StockDeductionResult } from './dto/deduct-stock.types';

@ApiTags('products')
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  @Post()
  // Limite mais estrito para criação: Apenas 3 por minuto (segurança contra spam)
  @Throttle({ default: { limit: 3, ttl: 60000 } })
  create(@Body() createProductDto: CreateProductDto) {
    return this.productsService.create(createProductDto);
  }

  @Get()
  findAll() {
    return this.productsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.productsService.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() updateProductDto: UpdateProductDto) {
    return this.productsService.update(id, updateProductDto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.productsService.remove(id);
  }

  @Post(':id/deduct-stock')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: '扣减商品库存',
    description: `扣减指定商品的库存。使用数据库原子条件更新保证并发安全。

**返回状态说明：**
- \`COMPLETED\`: 库存扣减成功，Kafka 事件已发送
- \`PARTIAL_SUCCESS\`: 库存扣减成功，但 Kafka 事件发送失败

**重要提示：**
- 两种状态都表示库存已扣减，**不可重试**
- \`PARTIAL_SUCCESS\` 时 \`compensationRequired=true\`，需要补偿下游系统
- \`message\` 字段会包含详细的操作说明`,
  })
  @ApiParam({ name: 'id', description: '商品 ID', type: 'string' })
  @ApiBody({
    type: DeductStockDto,
    description: '扣减数量，必须是大于等于 1 的整数',
  })
  @ApiResponse({
    status: HttpStatus.OK,
    description: `库存扣减完成（COMPLETED 或 PARTIAL_SUCCESS）

**COMPLETED 响应示例：**
\`\`\`json
{
  "success": true,
  "status": "COMPLETED",
  "productId": "uuid",
  "previousStock": 10,
  "newStock": 7,
  "quantityDeducted": 3,
  "eventSent": true,
  "compensationRequired": false
}
\`\`\`

**PARTIAL_SUCCESS 响应示例：**
\`\`\`json
{
  "success": true,
  "status": "PARTIAL_SUCCESS",
  "productId": "uuid",
  "previousStock": 10,
  "newStock": 7,
  "quantityDeducted": 3,
  "eventSent": false,
  "compensationRequired": true,
  "message": "Stock deducted successfully but event notification failed. Do NOT retry..."
}
\`\`\``,
    type: Object,
  })
  @ApiResponse({
    status: HttpStatus.NOT_FOUND,
    description: '商品不存在',
  })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: '库存不足',
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: '请求参数验证失败（quantity 必须是 >= 1 的整数）',
  })
  deductStock(
    @Param('id') id: string,
    @Body() deductStockDto: DeductStockDto,
  ): Promise<StockDeductionResult> {
    return this.productsService.deductStock(id, deductStockDto);
  }
}
