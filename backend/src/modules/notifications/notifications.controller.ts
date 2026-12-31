import { Body, Controller, Get, Post, Put, Param, UseGuards, Query, Delete } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { NotificationsService } from './notifications.service';
import { PushService } from './push.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

class DeviceDto { @IsString() @MaxLength(1000) endpoint: string; @IsString() @MaxLength(200) p256dh: string; @IsString() @MaxLength(100) auth: string; }
class EndpointDto { @IsString() @MaxLength(1000) endpoint: string; }

@ApiTags('Notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private service: NotificationsService, private push: PushService) {}

  // ── Alerts on this phone or computer ──
  @Get('push/key')
  pushKey() { return this.push.publicKey(); }

  @Post('push')
  addDevice(@CurrentUser() user: any, @Body() dto: DeviceDto) { return this.push.subscribe(user.id, dto); }

  @Post('push/remove')
  removeDevice(@CurrentUser() user: any, @Body() dto: EndpointDto) { return this.push.unsubscribe(user.id, dto.endpoint); }

  @Get()
  @ApiOperation({ summary: 'Get current user notifications' })
  getNotifications(@OrgId() orgId: string, @CurrentUser() user: any, @Query('limit') limit?: string) {
    const take = limit ? parseInt(limit, 10) : 50;
    return this.service.getNotifications(orgId, user.userId || user.id, take);
  }

  @Put('read-all')
  @ApiOperation({ summary: 'Mark all notifications as read' })
  markAllAsRead(@OrgId() orgId: string, @CurrentUser() user: any) {
    return this.service.markAllAsRead(orgId, user.userId || user.id);
  }

  @Put(':id/read')
  @ApiOperation({ summary: 'Mark a specific notification as read' })
  markAsRead(@Param('id') id: string, @OrgId() orgId: string, @CurrentUser() user: any) {
    return this.service.markAsRead(orgId, user.userId || user.id, id);
  }

  @Delete('clear-all')
  @ApiOperation({ summary: 'Clear all notifications' })
  clearAllNotifications(@OrgId() orgId: string, @CurrentUser() user: any) {
    return this.service.clearAllNotifications(orgId, user.userId || user.id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a specific notification' })
  deleteNotification(@Param('id') id: string, @OrgId() orgId: string, @CurrentUser() user: any) {
    return this.service.deleteNotification(orgId, user.userId || user.id, id);
  }
}
