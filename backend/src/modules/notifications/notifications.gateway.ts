import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

/** Same allow-list as the HTTP API (CORS_ORIGINS), read when each connection arrives. */
function allowedOrigin(origin: string | undefined, cb: (err: Error | null, ok?: boolean) => void) {
  const list = (process.env.CORS_ORIGINS || 'http://localhost:3001,http://localhost:3002')
    .split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
  // No Origin header = not a browser (server-side client); the JWT check still applies.
  cb(null, !origin || list.includes(origin.replace(/\/$/, '')));
}

@WebSocketGateway({
  cors: { origin: allowedOrigin, credentials: true },
  // CORS headers only matter to browsers; this actually refuses connections
  // (polling and WebSocket) whose Origin is not one of our apps.
  allowRequest: (req, cb) => allowedOrigin(req.headers.origin as string | undefined, (_e, ok) => cb(null, !!ok)),
})
@Injectable()
export class NotificationsGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private jwtService: JwtService,
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const authHeader = client.handshake.headers.authorization;
      const token = authHeader ? authHeader.split(' ')[1] : client.handshake.auth.token;

      if (!token) {
        client.disconnect();
        return;
      }

      const payload = await this.jwtService.verifyAsync(token, {
        secret: this.configService.get<string>('JWT_SECRET'),
      });

      if (!payload?.sub) {
        client.disconnect();
        return;
      }
      // Same rules as HTTP requests: the account must still be active and the
      // employee must not have left.
      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
        select: { active: true, employee: { select: { status: true } } },
      });
      if (!user?.active || ['INACTIVE', 'SEPARATED', 'EXITED'].includes(String(user.employee?.status))) {
        client.disconnect();
        return;
      }
      client.join(`user-${payload.sub}`);
      // Drop the connection when the token expires; the app reconnects with a fresh one.
      if (payload.exp) {
        const ms = payload.exp * 1000 - Date.now();
        const timer = setTimeout(() => client.disconnect(), Math.max(0, Math.min(ms, 2 ** 31 - 1)));
        client.once('disconnect', () => clearTimeout(timer));
      }
    } catch (error) {
      client.disconnect();
    }
  }

  handleDisconnect(client: Socket) {
    // Socket.io automatically leaves rooms on disconnect
  }

  sendNotificationToUser(userId: string, notification: any) {
    this.server.to(`user-${userId}`).emit('newNotification', notification);
  }

  sendForceLogout(userId: string, reason: string = 'Password was changed') {
    this.server.to(`user-${userId}`).emit('forceLogout', { reason });
    // Close their live connections too, so nothing more is pushed to them.
    setTimeout(() => this.server.in(`user-${userId}`).disconnectSockets(true), 1000);
  }
}
