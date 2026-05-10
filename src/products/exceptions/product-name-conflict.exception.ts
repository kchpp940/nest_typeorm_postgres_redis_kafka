import { ConflictException } from '@nestjs/common';

export class ProductNameConflictException extends ConflictException {
  constructor(productName: string) {
    super(`Product name "${productName}" already exists`);
  }
}
