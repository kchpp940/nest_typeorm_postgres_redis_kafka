import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { Product } from './entities/product.entity';
import { ProductCacheService } from './product-cache.service';
import { ProductEventPublisher } from './events/product-event.publisher';

@Injectable()
export class ProductsService {
  private readonly logger = new Logger(ProductsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    private readonly productCacheService: ProductCacheService,
    private readonly eventPublisher: ProductEventPublisher,
  ) {}

  async create(createProductDto: CreateProductDto): Promise<Product> {
    const product = this.productRepository.create(createProductDto);
    await this.productRepository.save(product);

    await this.productCacheService.refreshProduct(product);

    this.eventPublisher.publishProductCreated(product);

    return product;
  }

  async findAll(): Promise<Product[]> {
    const cachedProducts = await this.productCacheService.getAllProducts();
    if (cachedProducts) {
      return cachedProducts;
    }

    const products = await this.productRepository.find();
    await this.productCacheService.setAllProducts(products);

    return products;
  }

  async findOne(id: string): Promise<Product> {
    const cachedProduct = await this.productCacheService.getProduct(id);
    if (cachedProduct) {
      return cachedProduct;
    }

    const product = await this.productRepository.findOneBy({ id });
    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.productCacheService.setProduct(product);
    return product;
  }

  async update(
    id: string,
    updateProductDto: UpdateProductDto,
  ): Promise<Product> {
    const product = await this.productRepository.preload({
      id,
      ...updateProductDto,
    });

    if (!product) {
      throw new NotFoundException(`Product with ID ${id} not found`);
    }

    await this.productRepository.save(product);
    await this.productCacheService.refreshProduct(product);

    this.eventPublisher.publishProductUpdated(product);

    return product;
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id);
    await this.productRepository.remove(product);

    await this.productCacheService.invalidateProductAndAll(id);

    this.eventPublisher.publishProductDeleted(id);
  }
}
