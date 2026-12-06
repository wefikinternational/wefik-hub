import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('JWT_SECRET'),
    });
  }

  async validate(payload: any) {
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { 
        id: true, 
        email: true, 
        role: true, 
        orgId: true, 
        active: true, 
        mustChangePass: true,
        emailPreferences: true,
        employee: { 
          select: { 
            id: true, 
            firstName: true, 
            lastName: true, 
            profilePhoto: true,
            employeeCode: true,
            status: true,
            department: {
              select: { id: true, name: true }
            }
          } 
        } 
      },
    });
    if (!user || !user.active) throw new UnauthorizedException('User not found or inactive');
    // Employees who have left lose access at once, not when their token expires.
    if (user.employee && ['INACTIVE', 'SEPARATED', 'EXITED'].includes(String((user.employee as any).status))) {
      throw new UnauthorizedException('Account disabled');
    }

    let effectiveRole = user.role;
    if (user.role === 'EMPLOYEE') {
      const customRoleAssignment = await this.prisma.userCustomRole.findUnique({
        where: { userId_orgId: { userId: user.id, orgId: user.orgId } },
        include: { customRole: true }
      });
      if (customRoleAssignment?.customRole) {
        const PRESET_MAPPING: Record<string, string> = {
          'HR Manager': 'HR_MANAGER',
          'Reporting Manager': 'REPORTING_MANAGER',
          'Leave Administrator': 'LEAVE_ADMIN',
          'Payroll Executive': 'PAYROLL_EXECUTIVE',
          'Read Only': 'READ_ONLY',
        };
        const presetName = PRESET_MAPPING[customRoleAssignment.customRole.name];
        if (presetName) effectiveRole = presetName as any;
      }
    }

    return {
      id: user.id,
      email: user.email,
      role: effectiveRole,
      orgId: user.orgId,
      employeeId: user.employee?.id,
      name: user.employee ? `${user.employee.firstName} ${user.employee.lastName}` : user.email,
      profilePhoto: user.employee?.profilePhoto,
      employeeCode: user.employee?.employeeCode,
      department: user.employee?.department,
      emailPreferences: user.emailPreferences,
      mustChangePass: user.mustChangePass ?? false,
    };
  }
}
