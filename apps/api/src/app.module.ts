import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AiModule } from './ai/ai.module';
import { AttestationsModule } from './attestations/attestations.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { SessionAuthGuard } from './auth/session-auth.guard';
import { CcmModule } from './ccm/ccm.module';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { CsrfGuard } from './common/csrf.guard';
import { PermissionsGuard } from './common/permissions.guard';
import { ControlsModule } from './controls/controls.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { EngagementsModule } from './engagements/engagements.module';
import { EvidenceModule } from './evidence/evidence.module';
import { FrameworksModule } from './frameworks/frameworks.module';
import { HealthModule } from './health/health.module';
import { IssuesModule } from './issues/issues.module';
import { OrgModule } from './org/org.module';
import { PoliciesModule } from './policies/policies.module';
import { PortalModule } from './portal/portal.module';
import { PrismaModule } from './prisma/prisma.module';
import { RcmModule } from './rcm/rcm.module';
import { RegChangeModule } from './regchange/regchange.module';
import { RisksModule } from './risks/risks.module';
import { TestsModule } from './tests/tests.module';
import { UsersModule } from './users/users.module';
import { VendorsModule } from './vendors/vendors.module';

@Module({
  imports: [
    // Global default: 300 requests/minute per client IP. Auth routes are tighter.
    // TODO(security): back the throttler with Redis when running >1 instance.
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }] }),
    PrismaModule,
    AuditModule,
    AuthModule,
    UsersModule,
    OrgModule,
    RisksModule,
    ControlsModule,
    RcmModule,
    TestsModule,
    IssuesModule,
    EvidenceModule,
    CcmModule,
    AttestationsModule,
    EngagementsModule,
    PoliciesModule,
    VendorsModule,
    RegChangeModule,
    PortalModule,
    AiModule,
    FrameworksModule,
    DashboardModule,
    HealthModule,
  ],
  providers: [
    // Guards run in this order for every request (secure by default).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: SessionAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
