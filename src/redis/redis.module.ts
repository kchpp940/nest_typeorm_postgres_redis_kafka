import { Module } from '@nestjs/common';
import { AppConfigService } from '../config/config.service';
import Redis from 'ioredis';

@Module({
  providers: [
    {
      provide: 'REDIS_CLIENT',
      useFactory: (configService: AppConfigService) => {
        const redisConfig = configService.getRedisConfig();
        return new Redis({
          host: redisConfig.host,
          port: redisConfig.port,
        });
      },
      inject: [AppConfigService],
    },
  ],
  exports: ['REDIS_CLIENT'],
})
export class RedisModule {}
