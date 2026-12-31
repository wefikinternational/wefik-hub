import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  app.use(cookieParser());
  app.use(helmet({ crossOriginResourcePolicy: false }));

  // Trust only the proxies in front of us (Render: 1 hop), so X-Forwarded-For
  // cannot be spoofed to dodge the rate limits below.
  app.getHttpAdapter().getInstance().set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));

  // In-memory rate limits for the public auth endpoints (per IP, per process).
  const limit = (path: string, max: number, windowMs: number, message: string, method = 'POST') => {
    const hits = new Map<string, { count: number; resetAt: number }>();
    app.use(path, (req: any, res: any, next: any) => {
      if (req.method !== method) return next();
      const ip = req.ip || req.socket?.remoteAddress || 'unknown';
      const now = Date.now();
      if (hits.size > 50_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      const rec = hits.get(ip);
      if (rec && now < rec.resetAt) {
        if (rec.count >= max) return res.status(429).json({ success: false, message });
        rec.count++;
      } else {
        hits.set(ip, { count: 1, resetAt: now + windowMs });
      }
      next();
    });
  };
  limit('/api/v1/auth/login', 10, 15 * 60_000, 'Too many login attempts. Please try again in 15 minutes.');
  limit('/api/v1/auth/forgot-password', 5, 15 * 60_000, 'Too many requests. Please try again later.');
  limit('/api/v1/auth/reset-password', 10, 15 * 60_000, 'Too many requests. Please try again later.');
  limit('/api/v1/auth/change-email', 10, 15 * 60_000, 'Too many attempts. Please try again in 15 minutes.');
  limit('/api/v1/auth/lms-exchange', 30, 15 * 60_000, 'Too many requests. Please try again later.');
  limit('/api/v1/auth/setup/super-admin', 5, 60 * 60_000, 'Too many requests. Please try again later.');
  // Public certificate check: codes are random, this only slows down guessing.
  limit('/api/v1/learning/verify', 60, 15 * 60_000, 'Too many requests. Please try again later.', 'GET');

  limit('/api/v1/learning/library', 60, 15 * 60_000, 'Too many requests. Please try again later.', 'GET');

  app.enableCors({
    origin: config.get<string[]>('cors.origins'),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  app.setGlobalPrefix('api/v1', { exclude: ['health'] });

  // API docs: on in development, off in production unless SWAGGER_ENABLED=true.
  if (process.env.NODE_ENV !== 'production' || process.env.SWAGGER_ENABLED === 'true') {
  const swaggerConfig = new DocumentBuilder()
    .setTitle('WefikHR API')
    .setDescription('Enterprise HRMS REST API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });
  }

  const port = config.get<number>('port', 3000);
  await app.listen(port);
  console.log(`\n🚀 WefikHR API running on: http://localhost:${port}`);
  console.log(`📚 Swagger docs:           http://localhost:${port}/api/docs\n`);
}

bootstrap();
