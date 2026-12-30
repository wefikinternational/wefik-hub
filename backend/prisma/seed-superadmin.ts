import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env FIRST before anything else
dotenv.config({ path: path.join(__dirname, '..', '.env') });

import { PrismaClient, Role } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcryptjs';

function createPrismaClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL not set — check backend/.env');
  const pool = new Pool({ connectionString: url });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter } as any);
}

const prisma = createPrismaClient();

async function main() {
  console.log('🌱 Seeding Super Admin...');

  // No built-in account or password: both must be given.
  const email = (process.env.SUPER_ADMIN_EMAIL ?? '').trim().toLowerCase();
  const plainPassword = process.env.SUPER_ADMIN_PASSWORD ?? '';
  if (!email.endsWith('@wefik.in')) throw new Error('Set SUPER_ADMIN_EMAIL to a @wefik.in address in backend/.env');
  if (plainPassword.length < 12) throw new Error('Set SUPER_ADMIN_PASSWORD (at least 12 characters) in backend/.env');

  // Delete any other SUPER_ADMIN accounts (including the default one)
  await prisma.user.deleteMany({
    where: { 
      role: Role.SUPER_ADMIN,
      email: { not: email }
    }
  });

  const superAdminHash = await bcrypt.hash(plainPassword, 12);
  
  const superAdmin = await prisma.user.upsert({
    where: { email },
    update: {
      passwordHash: superAdminHash,
    },
    create: { 
      email, 
      passwordHash: superAdminHash, 
      role: Role.SUPER_ADMIN 
    },
  });
  
  console.log('✅ Super admin created/updated:', superAdmin.email);
}

main()
  .catch(e => { 
    console.error(e); 
    process.exit(1); 
  })
  .finally(() => prisma.$disconnect());
