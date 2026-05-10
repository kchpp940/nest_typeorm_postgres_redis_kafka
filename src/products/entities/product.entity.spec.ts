import { readFileSync } from 'fs';
import { join, dirname } from 'path';

const entityPath = join(dirname(__filename), 'product.entity.ts');

describe('Product Entity Decorators', () => {
  let entitySource: string;

  beforeAll(() => {
    entitySource = readFileSync(entityPath, 'utf-8');
  });

  describe('idx_product_name_active unique index', () => {
    it('should have the unique index with correct name', () => {
      expect(entitySource).toContain("@Index('idx_product_name_active'");
    });

    it('should have unique constraint', () => {
      expect(entitySource).toContain('unique: true');
    });

    it('should index the correct columns (name, deletedAt)', () => {
      expect(entitySource).toContain("['name', 'deletedAt']");
    });

    it('should have the correct WHERE condition for active products only', () => {
      expect(entitySource).toContain('where: \'"deletedAt" IS NULL\'');
    });

    it('should have DeleteDateColumn for soft delete', () => {
      expect(entitySource).toContain('@DeleteDateColumn()');
      expect(entitySource).toContain('deletedAt: Date | null;');
    });

    it('should import Index decorator from typeorm', () => {
      expect(entitySource).toContain('import {');
      expect(entitySource).toContain('Index,');
      expect(entitySource).toContain("} from 'typeorm';");
    });
  });
});
