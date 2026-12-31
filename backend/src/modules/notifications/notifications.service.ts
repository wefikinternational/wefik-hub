import { Injectable, forwardRef, Inject } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsGateway } from './notifications.gateway';
import { PushService } from './push.service';

@Injectable()
export class NotificationsService {
  constructor(
    private prisma: PrismaService,
    @Inject(forwardRef(() => NotificationsGateway))
    private gateway: NotificationsGateway,
    private push: PushService,
  ) { }

  async createNotification(data: {
    orgId: string;
    recipientId: string;
    senderId?: string;
    title: string;
    message: string;
    type: string;
    link?: string;
    /** Only to know: it pops up and stays in the list, but does not count as unread. */
    quiet?: boolean;
    /** Somebody waits for an answer: the app shows a card with buttons instead of a short message. */
    ask?: boolean;
  }) {
    if (data.senderId && data.senderId === data.recipientId) {
      return null;
    }

    const notif = await this.prisma.notification.create({
      data: {
        orgId: data.orgId,
        recipientId: data.recipientId,
        senderId: data.senderId,
        title: data.title,
        message: data.message,
        type: data.type,
        link: data.link,
        isRead: data.quiet === true,
      },
    });

    this.gateway.sendNotificationToUser(data.recipientId, data.ask ? { ...notif, ask: true } : notif);
    void this.push.send(data.recipientId, notif);

    return notif;
  }

  async getNotifications(orgId: string, recipientId: string, limit = 50) {
    const whereClause: any = { recipientId };
    if (orgId) whereClause.orgId = orgId;

    const notifications = await this.prisma.notification.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: limit,
      include: {
        sender: {
          select: {
            employee: {
              select: {
                profilePhoto: true,
                firstName: true,
                lastName: true,
              }
            }
          }
        }
      }
    });

    const unreadCount = await this.prisma.notification.count({
      where: { ...whereClause, isRead: false },
    });

    // Map the sender information into an avatar string for backward compatibility with the frontend or let frontend handle it
    const formattedNotifications = notifications.map(notif => {
      const emp = notif.sender?.employee;
      let avatarStr = null;
      if (emp) {
        avatarStr = emp.profilePhoto || `${emp.firstName} ${emp.lastName}`;
      }
      return {
        id: notif.id,
        title: notif.title,
        message: notif.message,
        type: notif.type,
        link: notif.link,
        avatar: avatarStr,
        isRead: notif.isRead,
        createdAt: notif.createdAt
      };
    });

    return { data: formattedNotifications, unreadCount };
  }

  async markAsRead(orgId: string, recipientId: string, notificationId: string) {
    const whereClause: any = { recipientId, id: notificationId };
    if (orgId) whereClause.orgId = orgId;
    
    return this.prisma.notification.updateMany({
      where: whereClause,
      data: { isRead: true },
    });
  }

  async deleteNotification(orgId: string, recipientId: string, notificationId: string) {
    const whereClause: any = { recipientId, id: notificationId };
    if (orgId) whereClause.orgId = orgId;

    return this.prisma.notification.deleteMany({
      where: whereClause,
    });
  }

  async markAllAsRead(orgId: string, recipientId: string) {
    const whereClause: any = { recipientId, isRead: false };
    if (orgId) whereClause.orgId = orgId;

    return this.prisma.notification.updateMany({
      where: whereClause,
      data: { isRead: true },
    });
  }

  async clearAllNotifications(orgId: string, recipientId: string) {
    const whereClause: any = { recipientId };
    if (orgId) whereClause.orgId = orgId;

    return this.prisma.notification.deleteMany({
      where: whereClause,
    });
  }
}
