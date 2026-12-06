import { defineConfig } from '@prisma/config';
import * as dotenv from 'dotenv';
dotenv.config();

export default defineConfig({
  // @ts-expect-error known prisma early access issue
  earlyAccess: true,
  datasource: {
    // Prisma CLI (migrate, db pull) only; the app itself uses DATABASE_URL through `pg`.
    // On Supabase use the *session* pooler URL with `?sslmode=require` here, and the same
    // URL without sslmode (+ DB_SSL) as DATABASE_URL. See docs/DEPLOY.md.
    url: process.env.MIGRATE_DATABASE_URL || process.env.DATABASE_URL,
  }
});
