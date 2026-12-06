import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      // Supabase free allows few pooler connections; keep this small (default 10).
      max: Number(process.env.DB_POOL_MAX) || 10,
      ssl: sslConfig(),
    });
    const adapter = new PrismaPg(pool);
    super({ adapter } as any);
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}

/**
 * TLS for hosted Postgres (Supabase). Leave `sslmode` out of DATABASE_URL when using these,
 * because settings in the URL override this object.
 *  - DB_SSL_CA   = the provider's CA certificate (PEM; literal "\n" sequences allowed) → full verification
 *  - DB_SSL=true → encrypted, certificate not verified (fallback)
 */
function sslConfig() {
  const ca = process.env.DB_SSL_CA;
  if (ca) return { ca: ca.replace(/\\n/g, '\n'), rejectUnauthorized: true };
  if (process.env.DB_SSL === 'true') return { rejectUnauthorized: false };
  return undefined;
}
