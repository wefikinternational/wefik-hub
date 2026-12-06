import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env FIRST before anything else
dotenv.config({ path: path.join(__dirname, '..', '.env') });

import { PrismaClient, Role, EmploymentType, EmployeeStatus, Gender } from '@prisma/client';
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
  console.log('🌱 Seeding database...');

  const superAdminHash = await bcrypt.hash('SuperAdmin@123', 12);
  const superAdmin = await prisma.user.upsert({
    where: { email: 'superadmin@wefikhr.test' },
    update: {},
    create: { email: 'superadmin@wefikhr.test', passwordHash: superAdminHash, role: Role.SUPER_ADMIN },
  });
  console.log('✅ Super admin:', superAdmin.email);

  const org = await prisma.organization.upsert({
    where: { slug: 'acme-corp' },
    update: {},
    create: { name: 'Acme Corporation', slug: 'acme-corp', industry: 'Technology', size: '51-200', country: 'India', city: 'Bengaluru' },
  });
  console.log('✅ Organization:', org.name);

  const adminHash = await bcrypt.hash('Admin@123456', 12);
  await prisma.user.upsert({
    where: { email: 'admin@acmecorp.com' },
    update: {},
    create: { email: 'admin@acmecorp.com', passwordHash: adminHash, role: Role.ORG_ADMIN, orgId: org.id },
  });
  console.log('✅ Org admin created');

  const depts = await Promise.all([
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Engineering' } },     update: {}, create: { name: 'Engineering',     description: 'Software development team', orgId: org.id } }),
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Human Resources' } }, update: {}, create: { name: 'Human Resources', description: 'HR and People Ops',        orgId: org.id } }),
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Marketing' } },        update: {}, create: { name: 'Marketing',        description: 'Marketing and growth',     orgId: org.id } }),
    prisma.department.upsert({ where: { orgId_name: { orgId: org.id, name: 'Finance' } },          update: {}, create: { name: 'Finance',          description: 'Finance and accounts',     orgId: org.id } }),
  ]);
  console.log('✅ Departments created');

  const desigs = await Promise.all([
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'Software Engineer' } },        update: {}, create: { name: 'Software Engineer',        orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'Senior Software Engineer' } }, update: {}, create: { name: 'Senior Software Engineer', orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'Engineering Manager' } },      update: {}, create: { name: 'Engineering Manager',      orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'HR Manager' } },               update: {}, create: { name: 'HR Manager',               orgId: org.id } }),
    prisma.designation.upsert({ where: { orgId_name: { orgId: org.id, name: 'HR Executive' } },             update: {}, create: { name: 'HR Executive',             orgId: org.id } }),
  ]);
  console.log('✅ Designations created');

  const hrHash = await bcrypt.hash('HRManager@123', 12);
  const hrUser = await prisma.user.upsert({
    where: { email: 'hr@acmecorp.com' },
    update: {},
    create: { email: 'hr@acmecorp.com', passwordHash: hrHash, role: Role.HR_MANAGER, orgId: org.id },
  });

  const hrEmployee = await prisma.employee.upsert({
    where: { orgId_email: { orgId: org.id, email: 'hr@acmecorp.com' } },
    update: {},
    create: {
      orgId: org.id, userId: hrUser.id, employeeCode: 'EMP0001',
      firstName: 'Priya', lastName: 'Sharma', email: 'hr@acmecorp.com',
      mobile: '9876543210', gender: Gender.FEMALE, dob: new Date('1992-05-14'),
      departmentId: depts[1].id, designationId: desigs[3].id,
      employmentType: EmploymentType.FULL_TIME, status: EmployeeStatus.ACTIVE,
      joiningDate: new Date('2022-03-01'),
    },
  });
  console.log('✅ HR Manager:', hrEmployee.email);

  const samples = [
    { firstName: 'Rahul',  lastName: 'Verma',  email: 'rahul.v@acmecorp.com',  deptIdx: 0, desigIdx: 1, code: 'EMP0002', gender: Gender.MALE,   dob: '1993-03-22' },
    { firstName: 'Ananya', lastName: 'Gupta',  email: 'ananya.g@acmecorp.com', deptIdx: 0, desigIdx: 0, code: 'EMP0003', gender: Gender.FEMALE, dob: '1995-07-10' },
    { firstName: 'Kiran',  lastName: 'Patel',  email: 'kiran.p@acmecorp.com',  deptIdx: 2, desigIdx: 0, code: 'EMP0004', gender: Gender.MALE,   dob: '1994-11-30' },
    { firstName: 'Sneha',  lastName: 'Nair',   email: 'sneha.n@acmecorp.com',  deptIdx: 3, desigIdx: 0, code: 'EMP0005', gender: Gender.FEMALE, dob: '1996-01-08' },
    { firstName: 'Arjun',  lastName: 'Mehta',  email: 'arjun.m@acmecorp.com',  deptIdx: 0, desigIdx: 0, code: 'EMP0006', gender: Gender.MALE,   dob: '1997-09-19' },
  ];

  for (const emp of samples) {
    const hash = await bcrypt.hash('Employee@123', 12);
    const u = await prisma.user.upsert({
      where: { email: emp.email }, update: {},
      create: { email: emp.email, passwordHash: hash, role: Role.EMPLOYEE, orgId: org.id },
    });
    await prisma.employee.upsert({
      where: { orgId_email: { orgId: org.id, email: emp.email } },
      update: {},
      create: {
        orgId: org.id, userId: u.id, employeeCode: emp.code,
        firstName: emp.firstName, lastName: emp.lastName,
        email: emp.email, gender: emp.gender, dob: new Date(emp.dob),
        departmentId: depts[emp.deptIdx].id, designationId: desigs[emp.desigIdx].id,
        reportsToId: hrEmployee.id,
        employmentType: EmploymentType.FULL_TIME, status: EmployeeStatus.ACTIVE,
        joiningDate: new Date('2023-06-01'),
      },
    });
  }
  console.log('✅ Sample employees created');

  console.log('\n🎉 Seeding complete!');
  console.log('  Super Admin → superadmin@wefikhr.test / SuperAdmin@123');
  console.log('  Org Admin   → admin@acmecorp.com     / Admin@123456');
  console.log('  HR Manager  → hr@acmecorp.com        / HRManager@123');
  console.log('  Employee    → rahul.v@acmecorp.com   / Employee@123');
}

main()
  .catch(e => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
