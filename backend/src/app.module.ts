import { Module, ValidationPipe } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { JobsModule } from './modules/jobs/jobs.module';
import { ScheduleModule } from "@nestjs/schedule";
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE, APP_GUARD } from "@nestjs/core";
import { Reflector } from "@nestjs/core";
import configuration from "./config/configuration";
import { PrismaModule } from "./prisma/prisma.module";
import { PrismaService } from "./prisma/prisma.service";
import { AuthModule } from "./modules/auth/auth.module";
import { OrganizationsModule } from "./modules/organizations/organizations.module";
import { EmployeesModule } from "./modules/employees/employees.module";
import { DepartmentsModule } from "./modules/departments/departments.module";
import { DesignationsModule } from "./modules/designations/designations.module";
import { DashboardModule } from "./modules/dashboard/dashboard.module";
import { ShiftsModule } from "./modules/shifts/shifts.module";
import { AttendanceModule } from "./modules/attendance/attendance.module";
import { LeavesModule } from "./modules/leaves/leaves.module";
import {
  PlanFeatureGuard,
  EmployeeLimitGuard,
} from "./common/guards/plan.guard";
import { BillingGuard } from "./common/guards/billing.guard";
import { DocumentsModule } from "./modules/documents/documents.module";
import { StorageModule } from "./modules/storage/storage.module";
import { ApiKeysModule } from "./modules/api-keys/api-keys.module";
import { CustomFieldsModule } from "./modules/custom-fields/custom-fields.module";
import { RbacModule } from "./modules/rbac/rbac.module";
import { EmailModule } from "./modules/email/email.module";
import { AuditModule } from "./modules/audit/audit.module";
import { AuditService } from "./modules/audit/audit.service";
import { AuditInterceptor } from "./common/interceptors/audit.interceptor";
import { ReportsModule } from "./modules/reports/reports.module";
import { PayrollModule } from "./modules/payroll/payroll.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { AppreciationsModule } from "./modules/appreciations/appreciations.module";
import { OvertimeModule } from "./modules/overtime/overtime.module";
import { GlobalExceptionFilter } from "./common/filters/http-exception.filter";
import { TransformInterceptor } from "./common/interceptors/transform.interceptor";
import { JwtAuthGuard } from "./common/guards/jwt-auth.guard";
import { LevelsModule } from "./modules/levels/levels.module";
import { ExpensesModule } from "./modules/expenses/expenses.module";
import { EmployeeAssetsModule } from "./modules/employee-assets/employee-assets.module";
import { ConferenceBookingModule } from "./modules/conference-booking/conference-booking.module";
import { AssetInventoryModule } from "./modules/asset-inventory/asset-inventory.module";
import { LearningModule } from "./modules/learning/learning.module";
import { HubModule } from "./modules/hub/hub.module";
import { HealthModule } from "./modules/health/health.module";
import { CacheModule } from "@nestjs/cache-manager";
import { createKeyv } from "@keyv/redis";

@Module({
  imports: [
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: async () => {
        const redisHost = process.env.REDIS_HOST;
        if (redisHost) {
          const redisPort = process.env.REDIS_PORT || "6379";
          return {
            stores: [createKeyv(`redis://${redisHost}:${redisPort}`)],
            ttl: 60 * 1000,
          };
        }
        // Fallback to built-in in-memory caching (No Redis server required)
        return {
          ttl: 60 * 1000,
        };
      },
    }),
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    // CRON_MODE=http: no in-process timers; an outside scheduler calls /jobs/* (see JobsController).
    ...(process.env.CRON_MODE === 'http' ? [] : [ScheduleModule.forRoot()]),
    JobsModule,
    PrismaModule,
    AuthModule,
    OrganizationsModule,
    EmployeesModule,
    DepartmentsModule,
    DesignationsModule,
    DashboardModule,
    ShiftsModule,
    AttendanceModule,
    LeavesModule,
    PayrollModule,
    ExpensesModule,
    EmployeeAssetsModule,
    ConferenceBookingModule,
    AssetInventoryModule,
    LearningModule,
    ReportsModule,
    EmailModule,
    RbacModule,
    StorageModule,
    DocumentsModule,
    ApiKeysModule,
    CustomFieldsModule,
    AuditModule,
    NotificationsModule,
    AppreciationsModule,
    OvertimeModule,
    LevelsModule,
    HubModule,
    HealthModule,
  ],
  providers: [
    PlanFeatureGuard,
    EmployeeLimitGuard,
    AuditService,
    AuditInterceptor,
    { provide: APP_FILTER, useClass: GlobalExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    {
      provide: APP_PIPE,
      useFactory: () =>
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: false,
          transform: true,
          transformOptions: { enableImplicitConversion: true },
        }),
    },
    {
      provide: APP_GUARD,
      useFactory: (reflector: Reflector, prisma: PrismaService) =>
        new JwtAuthGuard(reflector, prisma),
      inject: [Reflector, PrismaService],
    },
    // Global guards run in the order they are registered: BillingGuard needs the
    // user that JwtAuthGuard puts on the request, so it must come after it.
    { provide: APP_GUARD, useClass: BillingGuard },
  ],
})
export class AppModule {}
