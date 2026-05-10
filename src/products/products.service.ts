import { Injectable, Logger } from '@nestjs/common';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';
import { ProductRepository } from './product.repository';
import { ProductCacheService } from './product-cache.service';
import { ProductEventPublisher } from './product-event.publisher';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    private readonly productRepository: ProductRepository,
    private readonly productCacheService: ProductCacheService,
    private readonly productEventPublisher: ProductEventPublisher,
  ) {}

  async create(createProductDto: CreateProductDto): Promise<Product> {
    const product = await this.productRepository.create(createProductDto);

    await this.handlePostCreateCache(product);
    this.productEventPublisher.publishCreated(product);

    return product;
  }

  async findAll(): Promise<Product[]> {
    const cached = await this.productCacheService.getAllProducts();
    if (cached) {
      return cached;
    }

    const products = await this.productRepository.findAll();
    await this.productCacheService.setAllProducts(products);

    return products;
  }

  async findOne(id: string): Promise<Product> {
    const cached = await this.productCacheService.getProduct(id);
    if (cached) {
      return cached;
    }

    const product = await this.productRepository.findOneOrThrow(id);
    await this.productCacheService.setProduct(product);

    return product;
  }

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
  ): Promise<Product> {
    const product = await this.productRepository.update(id, updateProductDto);

    await this.handlePostUpdateCache(product);
    this.productEventPublisher.publishUpdated(product);

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id);
    await this.productRepository.remove(product);

    await this.handlePostRemoveCache(id);
    this.productEventPublisher.publishDeleted(id);
  }

  private async handlePostCreateCache(product: Product): Promise<void> {
    await this.productCacheService.invalidateAllProducts();
    await this.productCacheService.setProduct(product);
  }

  private async handlePostUpdateCache(product: Product): Promise<void> {
    await this.productCacheService.refreshProduct(product);
  }

  private async handlePostRemoveCache(id: string): Promise<void> {
    await this.productCacheService.invalidateProductAndAll(id);
  }
}
