import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env FIRST before anything else
dotenv.config({ path: path.join(__dirname, '..', '.env') });

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

function createPrismaClient() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL not set — check backend/.env');
  const pool = new Pool({ connectionString: url });
  const adapter = new PrismaPg(pool);
  return new PrismaClient({ adapter } as any);
}

const prisma = createPrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  const org = await prisma.organization.upsert({
    where: { slug: 'wefik' },
    update: {},
    create: { name: 'WEFIK', slug: 'wefik', industry: 'Technology', size: '11-50', country: 'India', city: 'Kolkata' },
  });
  console.log('✅ Organization:', org.name);

  await Promise.all([
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Engineering' } },     update: {}, create: { name: 'Engineering',     description: 'Software development team', orgId: org.id } }),
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Human Resources' } }, update: {}, create: { name: 'Human Resources', description: 'HR and People Ops',        orgId: org.id } }),
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Marketing' } },        update: {}, create: { name: 'Marketing',        description: 'Marketing and growth',     orgId: org.id } }),
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Finance' } },          update: {}, create: { name: 'Finance',          description: 'Finance and accounts',     orgId: org.id } }),
  ]);
  console.log('✅ Departments created');

  await Promise.all([
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'Software Engineer' } },        update: {}, create: { name: 'Software Engineer',        orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'Senior Software Engineer' } }, update: {}, create: { name: 'Senior Software Engineer', orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'Engineering Manager' } },      update: {}, create: { name: 'Engineering Manager',      orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'HR Manager' } },               update: {}, create: { name: 'HR Manager',               orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'HR Executive' } },             update: {}, create: { name: 'HR Executive',             orgId: org.id } }),
  ]);
  console.log('✅ Designations created');

  console.log('\n🎉 Seeding complete. This creates no logins.');
  console.log('  Create the super admin with: npm run seed:superadmin (see seed-superadmin.ts)');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
