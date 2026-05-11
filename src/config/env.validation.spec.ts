import { validate } from './env.validation';

describe('Config Validation', () => {
  const validProductionConfig = {
    NODE_ENV: 'production',
    DB_HOST: 'localhost',
    DB_PORT: 5432,
    DB_USERNAME: 'postgres',
    DB_PASSWORD: 'postgres',
    DB_DATABASE: 'test',
    REDIS_HOST: 'localhost',
    REDIS_PORT: 6379,
    KAFKA_BROKERS: 'localhost:9092',
  };

  describe('Production Environment', () => {
    describe('DB_HOST validation', () => {
      it('should throw error when DB_HOST is missing', () => {
        const config = {
          ...validProductionConfig,
          DB_HOST: undefined,
        };

        expect(() => validate(config)).toThrow();
        expect(() => validate(config)).toThrow('DB_HOST');
        expect(() => validate(config)).toThrow('生产环境配置验证失败');
        expect(() => validate(config)).toThrow(
          '生产环境必须显式配置以下环境变量',
        );
        expect(() => validate(config)).toThrow(
          'DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_DATABASE',
        );
      });

      it('should throw error when DB_HOST is empty string', () => {
        const config = {
          ...validProductionConfig,
          DB_HOST: '',
        };

        expect(() => validate(config)).toThrow();
        expect(() => validate(config)).toThrow('DB_HOST');
      });
    });

    describe('REDIS_HOST validation', () => {
      it('should throw error when REDIS_HOST is missing', () => {
        const config = {
          ...validProductionConfig,
          REDIS_HOST: undefined,
        };

        expect(() => validate(config)).toThrow();
        expect(() => validate(config)).toThrow('REDIS_HOST');
        expect(() => validate(config)).toThrow('生产环境配置验证失败');
        expect(() => validate(config)).toThrow('REDIS_HOST, REDIS_PORT');
      });

      it('should throw error when REDIS_HOST is empty string', () => {
        const config = {
          ...validProductionConfig,
          REDIS_HOST: '',
        };

        expect(() => validate(config)).toThrow();
        expect(() => validate(config)).toThrow('REDIS_HOST');
      });
    });

    describe('KAFKA_BROKERS validation', () => {
      it('should throw error when KAFKA_BROKERS is missing', () => {
        const config = {
          ...validProductionConfig,
          KAFKA_BROKERS: undefined,
        };

        expect(() => validate(config)).toThrow();
        expect(() => validate(config)).toThrow('KAFKA_BROKERS');
        expect(() => validate(config)).toThrow('生产环境配置验证失败');
      });
    });

    describe('All required configs missing', () => {
      it('should throw error listing all missing required configs', () => {
        const config = {
          NODE_ENV: 'production',
        };

        expect(() => validate(config)).toThrow();
        expect(() => validate(config)).toThrow('DB_HOST');
        expect(() => validate(config)).toThrow('REDIS_HOST');
        expect(() => validate(config)).toThrow('KAFKA_BROKERS');
        expect(() => validate(config)).toThrow('生产环境配置验证失败');
        expect(() => validate(config)).toThrow(
          '生产环境必须显式配置以下环境变量：\n' +
            '- DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_DATABASE\n' +
            '- REDIS_HOST, REDIS_PORT\n' +
            '- KAFKA_BROKERS',
        );
      });
    });

    describe('Valid production config', () => {
      it('should pass validation when all required configs are present', () => {
        const config = { ...validProductionConfig };

        expect(() => validate(config)).not.toThrow();
        const result = validate(config);
        expect(result).toEqual(config);
      });

      it('should pass validation with multiple Kafka brokers', () => {
        const config = {
          ...validProductionConfig,
          KAFKA_BROKERS: 'broker1:9092,broker2:9092,broker3:9092',
        };

        expect(() => validate(config)).not.toThrow();
        const result = validate(config);
        expect(result).toEqual(config);
      });
    });
  });

  describe('Development Environment', () => {
    it('should pass validation without any configs', () => {
      const config = {
        NODE_ENV: 'development',
      };

      expect(() => validate(config)).not.toThrow();
      const result = validate(config);
      expect(result).toEqual(config);
    });

    it('should pass validation with partial configs', () => {
      const config = {
        NODE_ENV: 'development',
        DB_HOST: 'localhost',
      };

      expect(() => validate(config)).not.toThrow();
      const result = validate(config);
      expect(result).toEqual(config);
    });
  });

  describe('Default environment (not specified)', () => {
    it('should pass validation without production requirements', () => {
      const config = {
        PORT: 3000,
      };

      expect(() => validate(config)).not.toThrow();
      const result = validate(config);
      expect(result).toEqual(config);
    });
  });
});
