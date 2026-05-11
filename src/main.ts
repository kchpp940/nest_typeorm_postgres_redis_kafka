import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { Transport, MicroserviceOptions } from '@nestjs/microservices';
import { AppModule } from './app.module';
import { AppConfigService } from './config/config.service';
import { StartupHealthService } from './health/startup-health.service';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  logger.log('============================================');
  logger.log('🚀 Starting Products API...');
  logger.log('============================================');

  try {
    const app = await NestFactory.create(AppModule, {
      logger: ['error', 'warn', 'log', 'debug', 'verbose'],
    });

    const configService = app.get(AppConfigService);
    const kafkaConfig = configService.getKafkaConfig();
    const swaggerConfig = configService.getSwaggerConfig();
    const port = configService.getPort();
    const env = configService.getEnvironment();

    logger.log(`📋 Environment: ${env}`);
    logger.log(`📍 Port: ${port}`);
    logger.log(
      `🗄️  Database: ${configService.getDatabaseConfig().host}:${String(configService.getDatabaseConfig().port)}`,
    );
    logger.log(
      `📦 Redis: ${configService.getRedisConfig().host}:${String(configService.getRedisConfig().port)}`,
    );
    logger.log(`📨 Kafka: ${kafkaConfig.brokers.join(', ')}`);

    app.connectMicroservice<MicroserviceOptions>({
      transport: Transport.KAFKA,
      options: {
        client: {
          brokers: kafkaConfig.brokers,
          connectionTimeout: 5000,
          retry: {
            retries: 3,
            initialRetryTime: 300,
          },
        },
        consumer: {
          groupId: kafkaConfig.consumerGroupId,
        },
      },
    });

    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );

    const documentConfig = new DocumentBuilder()
      .setTitle(swaggerConfig.title)
      .setDescription(swaggerConfig.description)
      .setVersion(swaggerConfig.version)
      .addTag('Health', 'Application health endpoints')
      .addTag('Products', 'Product management endpoints')
      .build();
    const document = SwaggerModule.createDocument(app, documentConfig);
    SwaggerModule.setup(swaggerConfig.path, app, document);

    logger.log('📚 Swagger docs configured');

    const startupHealth = app.get(StartupHealthService);

    logger.log('🔄 Starting microservices...');
    await app.startAllMicroservices();
    logger.log('✅ Microservices started');

    await app.listen(port);

    const isHealthy = startupHealth.isHealthy();

    if (isHealthy) {
      logger.log('============================================');
      logger.log('✅ Products API started successfully!');
      logger.log(`🌐 Server running on: http://localhost:${port}`);
      logger.log(
        `📚 API Documentation: http://localhost:${port}/${swaggerConfig.path}`,
      );
      logger.log(`❤️  Health Check: http://localhost:${port}/health`);
      logger.log(`💚 Liveness: http://localhost:${port}/health/live`);
      logger.log(`💙 Readiness: http://localhost:${port}/health/ready`);
      logger.log(`📊 Detailed: http://localhost:${port}/health/detailed`);
      logger.log('============================================');
    } else {
      logger.warn('============================================');
      logger.warn('⚠️  Products API started with warnings!');
      logger.warn('⚠️  Some critical dependencies may be unhealthy');
      logger.warn(`🌐 Server running on: http://localhost:${String(port)}`);
      logger.warn('============================================');
    }

    process.on('SIGINT', () => {
      logger.log('Received SIGINT, shutting down gracefully...');
      void (async () => {
        await app.close();
        process.exit(0);
      })();
    });

    process.on('SIGTERM', () => {
      logger.log('Received SIGTERM, shutting down gracefully...');
      void (async () => {
        await app.close();
        process.exit(0);
      })();
    });

    process.on('unhandledRejection', (reason: unknown) => {
      const reasonStr =
        reason instanceof Error ? reason.message : String(reason);
      logger.error(
        `Unhandled Rejection: ${reasonStr}`,
        reason instanceof Error ? reason.stack : undefined,
      );
    });

    process.on('uncaughtException', (error: Error) => {
      logger.error(`Uncaught Exception: ${error.message}`, error.stack);
      process.exit(1);
    });
  } catch (error) {
    logger.error(
      `❌ Failed to start application: ${error instanceof Error ? error.message : error}`,
      error instanceof Error ? error.stack : undefined,
    );
    process.exit(1);
  }
}

void bootstrap();
