import { Controller, Get, Logger, SetMetadata, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY } from '../../common/guards/jwt-auth.guard';

const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

@ApiTags('Health')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger('Health');
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Check system health and database connectivity' })
  @ApiResponse({ status: 200, description: 'System is healthy' })
  @ApiResponse({ status: 503, description: 'System database is unavailable' })
  async check() {
    try {
      // Query raw database to check connectivity
      await this.prisma.$queryRaw`SELECT 1`;
      return {
        status: 'UP',
        timestamp: new Date().toISOString(),
        database: 'UP',
      };
    } catch (error: any) {
      // Public route: the reason is logged, never returned.
      this.logger.error(`Health check: database unavailable (${error?.message || error})`);
      throw new ServiceUnavailableException({
        status: 'DOWN',
        timestamp: new Date().toISOString(),
        database: 'DOWN',
      });
    }
  }
}
