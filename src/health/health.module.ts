import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { HealthController } from './health.controller';
import { RedisModule } from '../redis/redis.module';
import { StartupHealthService } from './startup-health.service';

@Module({
  imports: [TerminusModule, RedisModule],
  controllers: [HealthController],
  providers: [StartupHealthService],
  exports: [StartupHealthService],
})
export class HealthModule {}
