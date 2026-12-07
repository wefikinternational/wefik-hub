import { employeeCodePrefix } from '../../common/employee-code';
import { findUserByEmail, isEmailTaken, normalizeEmail } from '../../common/security/user-email';
import { generateTempPassword } from '../../common/security/temp-password';
import { Injectable, Inject, NotFoundException, ForbiddenException, ConflictException, BadRequestException } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { CreateEmployeeDto } from './dto/create-employee.dto';
import { UpdateEmployeeDto } from './dto/update-employee.dto';
import { LogJobChangeDto } from './dto/log-job-change.dto';
import { FilterEmployeeDto } from './dto/filter-employee.dto';
import { EmployeeStatus, Role } from '@prisma/client';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CustomFieldsService } from '../custom-fields/custom-fields.service';
import * as bcrypt from 'bcryptjs';
import { LearningSyncService } from '../learning/learning-sync.service';

@Injectable()
export class EmployeesService {
    constructor(
        private prisma: PrismaService,
        private authService: AuthService,
        private emailService: EmailService,
        private notifications: NotificationsService,
        private customFieldsService: CustomFieldsService,
        private learningSync: LearningSyncService,
        @Inject(CACHE_MANAGER) private cacheManager: Cache,
    ) { }

    private async generateEmployeeCode(orgId: string, dto: CreateEmployeeDto): Promise<string> {
        // Determine Type letter
        let typeCode = 'P';
        if (dto.employmentType === 'INTERN') typeCode = 'INT';
        else if (dto.employmentType === 'CONTRACT') typeCode = 'C';
        else if (dto.employmentType === 'PART_TIME') typeCode = 'PT';

        // Determine Location letter
        let loc = (dto.workLocation || dto.city || 'K').trim().charAt(0).toUpperCase();
        if (!loc) loc = 'K';

        // Determine Month and Year based on joiningDate
        const joiningDate = dto.joiningDate ? new Date(dto.joiningDate) : new Date();
        const month = String(joiningDate.getMonth() + 1).padStart(2, '0');
        const year = String(joiningDate.getFullYear());

        // Count how many recruits this respective year
        const startOfYear = new Date(joiningDate.getFullYear(), 0, 1);
        const endOfYear = new Date(joiningDate.getFullYear(), 11, 31, 23, 59, 59, 999);

        let count = await this.prisma.employee.count({
            where: {
                orgId,
                joiningDate: {
                    gte: startOfYear,
                    lte: endOfYear
                }
            }
        });

        const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
        const prefix = employeeCodePrefix(org?.settings);
        let code = '';
        while (true) {
            count++;
            const seq = String(count).padStart(3, '0');
            code = `${prefix}${typeCode}${loc}${month}${year}${seq}`;
            const exists = await this.prisma.employee.findUnique({
                where: { orgId_employeeCode: { orgId, employeeCode: code } },
            });
            if (!exists) break;
        }
        return code;
    }

    async create(orgId: string, dto: CreateEmployeeDto) {
        const existing = await this.prisma.employee.findUnique({
            where: { orgId_email: { orgId, email: dto.email } },
        });
        if (existing) throw new ConflictException('Employee with this work email already exists');
        await this.assertRefsInOrg(orgId, dto);

        if (dto.mobile) {
            const existingMobile = await this.prisma.employee.findFirst({
                where: { orgId, mobile: dto.mobile.trim() },
            });
            if (existingMobile) throw new ConflictException('Employee with this mobile number already exists');
        }

        if (dto.personalEmail) {
            const existingPersonalEmail = await this.prisma.employee.findFirst({
                where: { orgId, personalEmail: dto.personalEmail.trim() },
            });
            if (existingPersonalEmail) throw new ConflictException('Employee with this personal email already exists');
        }

        const employeeCode = await this.generateEmployeeCode(orgId, dto);

        let userId: string | undefined;
        // Temporary password of a newly created login; returned once to HR (shown with a Copy button),
        // because without email HR is the only way it reaches the employee.
        let tempPassword: string | undefined;
        if (dto.createAccount) {
            if (!dto.password) {
                dto.password = generateTempPassword();
            }
            const existingUser: any = await findUserByEmail(this.prisma, dto.email);
            if (existingUser) {
                if (existingUser.orgId !== orgId) {
                    throw new ConflictException('User with this work email already exists in another organization');
                }
                userId = existingUser.id;
            } else {
                const user = await this.authService.createUser(orgId, dto.email, dto.password, Role.EMPLOYEE);
                userId = user.id;
                tempPassword = dto.password;
            }
        }

        const { createAccount, password, shiftId, emergencyContacts, sendToPersonalEmail, metadata, ...empData } = dto;

        const validatedMetadata = await this.customFieldsService.validateValues(orgId, 'Employee', metadata || {});

        const joiningDateObj = new Date(dto.joiningDate);
        const now = new Date();
        const today = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

        const employee = await this.prisma.employee.create({
            data: {
                ...empData,
                metadata: validatedMetadata,
                emergencyContacts: emergencyContacts || [],
                employeeCode,
                orgId,
                userId,
                status: 'ACTIVE',
                joiningDate: joiningDateObj,
                dob: dto.dob ? new Date(dto.dob) : undefined,
                probationEnd: dto.probationEnd ? new Date(dto.probationEnd) : undefined,
                assignments: {
                    create: {
                        orgId,
                        departmentId: dto.departmentId,
                        designationId: dto.designationId,
                        reportsToId: dto.reportsToId,
                        employmentType: dto.employmentType,
                        reason: 'JOINING',
                        effectiveFrom: joiningDateObj,
                    }
                }
            },
            include: {
                department: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
                reportsTo: { select: { id: true, firstName: true, lastName: true } },
            },
        });

        if (shiftId) {
            await this.prisma.shiftAssignment.create({
                data: {
                    employeeId: employee.id,
                    shiftId,
                    effectiveFrom: new Date(dto.joiningDate),
                }
            });
        }

        // Learning: apply assignment rules to the new hire (never blocks creation).
        this.learningSync.syncEmployeeInBackground(orgId, employee.id);


        if (tempPassword) try {
            const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { name: true, logoUrl: true } });
            await this.emailService.sendEmployeeWelcomeEmail({
                to: dto.email,
                workEmail: dto.email,
                orgName: org?.name || 'Your Organization',
                employeeName: dto.firstName,
                tempPassword: dto.password,
                loginUrl: process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001',
                logoUrl: org?.logoUrl ?? undefined,
            });
            if (sendToPersonalEmail && dto.personalEmail) {
                await this.emailService.sendEmployeeWelcomeEmail({
                    to: dto.personalEmail,
                    workEmail: dto.email,
                    orgName: org?.name || 'Your Organization',
                    employeeName: dto.firstName,
                    tempPassword: dto.password,
                    loginUrl: process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001',
                    logoUrl: org?.logoUrl ?? undefined,
                });
            }
        } catch (e) {
            console.error('Failed to send welcome email', e);
        }

        if (userId) {
            await this.notifications.createNotification({
                orgId,
                recipientId: userId,
                title: 'Welcome to WefikHR!',
                message: 'Your employee profile has been created successfully.',
                type: 'SYSTEM',
                link: '/dashboard',
            }).catch(e => console.error('Notification error', e));
        }

        return tempPassword
            ? { ...employee, tempPassword, credentialsEmailed: this.emailService.enabled }
            : employee;
    }

    async findAll(orgId: string, filters: FilterEmployeeDto, authContext?: { user: any, canViewAll: boolean }) {
        const page = Math.max(1, parseInt(filters.page || '1') || 1);
        const limit = Math.min(500, Math.max(1, parseInt(filters.limit || '20') || 20));
        const skip = (page - 1) * limit;

        let enforcedManagerId = filters.reportsToId;
        if (authContext && !authContext.canViewAll && authContext.user?.employeeId) {
            enforcedManagerId = authContext.user.employeeId;
        }

        // Each OR group goes into AND, so one filter can never overwrite another
        // (a team-scoped manager's restriction must always apply).
        const and: any[] = [];
        if (filters.search) {
            and.push({
                OR: [
                    { firstName: { contains: filters.search, mode: 'insensitive' } },
                    { lastName: { contains: filters.search, mode: 'insensitive' } },
                    { email: { contains: filters.search, mode: 'insensitive' } },
                    { employeeCode: { contains: filters.search, mode: 'insensitive' } },
                    { mobile: { contains: filters.search } },
                ],
            });
        }
        if (enforcedManagerId) and.push({ OR: [{ reportsToId: enforcedManagerId }, { id: enforcedManagerId }] });
        if (filters.leaveType) {
            and.push({
                OR: [
                    { leaveBalances: { some: { leaveType: filters.leaveType } } },
                    { leaveRequests: { some: { leaveType: filters.leaveType } } },
                ],
            });
        }

        const where: any = {
            orgId,
            ...(filters.status ? { status: filters.status } : { status: { not: EmployeeStatus.SEPARATED } }),
            ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
            ...(filters.designationId ? { designationId: filters.designationId } : {}),
            ...(filters.employmentType ? { employmentType: filters.employmentType } : {}),
            ...(filters.hasLogin === 'true' ? { userId: { not: null } } : {}),
            ...(filters.hasLogin === 'false' ? { userId: null } : {}),
            ...(and.length ? { AND: and } : {}),
        };

        if (filters.unassignedOnly === 'true') {
            const fromDate = filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
            const toDate = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined;
            where.shiftAssignments = {
                none: {
                    ...(toDate ? { effectiveFrom: { lte: toDate } } : {}),
                    OR: [
                        { effectiveTo: null },
                        ...(fromDate ? [{ effectiveTo: { gte: fromDate } }] : []),
                    ],
                },
            };
        } else if (filters.shiftId) {
            const fromDate = filters.from ? new Date(`${filters.from}T00:00:00.000Z`) : undefined;
            const toDate = filters.to ? new Date(`${filters.to}T23:59:59.999Z`) : undefined;
            where.shiftAssignments = {
                some: {
                    shiftId: filters.shiftId,
                    ...(toDate ? { effectiveFrom: { lte: toDate } } : {}),
                    OR: [
                        { effectiveTo: null },
                        ...(fromDate ? [{ effectiveTo: { gte: fromDate } }] : []),
                    ],
                },
            };
        }

        const queryOptions: any = {
            where, skip, take: limit,
            orderBy: { firstName: 'asc' },
        };

        // Full export (salary, PF, roles) is only for people who can see every employee.
        if (filters.export === 'true' && (!authContext || authContext.canViewAll)) {
            queryOptions.include = {
                department: true,
                designation: true,
                reportsTo: true,
                pfSettings: true,
                salaryStructure: true,
                salaryAssignment: {
                    include: {
                        currentRevision: {
                            include: { items: true },
                        },
                    },
                },
                user: { select: { role: true, customRoles: { include: { customRole: true } } } },
            };
            delete queryOptions.skip;
            delete queryOptions.take;
        } else {
            queryOptions.select = {
                id: true, employeeCode: true, firstName: true, lastName: true,
                email: true, personalEmail: true, mobile: true, status: true, employmentType: true,
                joiningDate: true, profilePhoto: true, userId: true,
                department: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
                reportsTo: { select: { id: true, firstName: true, lastName: true } },
                pfSettings: true,
                salaryStructure: { select: { id: true, basic: true, grossSalary: true } },
                salaryAssignment: {
                    include: {
                        currentRevision: {
                            include: { items: true },
                        },
                    },
                },
                emergencyContacts: true,
                metadata: true,
                user: { select: { role: true, customRoles: { include: { customRole: true } } } },
            };
        }

        const [data, total] = await Promise.all([
            this.prisma.employee.findMany(queryOptions),
            this.prisma.employee.count({ where }),
        ]);

        // Resolve custom field definitions for this org
        const customFields = await this.prisma.customField.findMany({
            where: { orgId, resource: 'Employee', isActive: true },
            select: { fieldKey: true, label: true, fieldType: true, showInList: true },
            orderBy: { sortOrder: 'asc' },
        }).catch(() => []);

        const enriched = data.map(emp => {
            const customFieldValues: Record<string, any> = {};
            for (const f of customFields) {
                const val = (emp.metadata as any)?.[f.fieldKey];
                if (val !== undefined && val !== null) {
                    customFieldValues[f.fieldKey] = val;
                }
            }

            let grossSalary = (emp as any).salaryStructure?.grossSalary || 0;
            let basic = (emp as any).salaryStructure?.basic || 0;
            if ((emp as any).salaryAssignment?.currentRevision?.items) {
                const items = (emp as any).salaryAssignment.currentRevision.items;
                const v2Gross = items
                    .filter((i: any) => i.type === 'EARNING')
                    .reduce((sum: number, i: any) => sum + Number(i.monthlyAmount || 0), 0);
                const v2Basic = items
                    .find((i: any) => i.code?.toLowerCase().includes('basic') || i.name?.toLowerCase().includes('basic'))
                    ?.monthlyAmount || 0;
                if (v2Gross > 0) grossSalary = v2Gross;
                if (v2Basic > 0) basic = Number(v2Basic);
            }

            return {
                ...emp,
                grossSalary,
                basic,
                customFields: customFieldValues,
                metadata: undefined,
            };
        });

        const customColumns = customFields
            .filter(f => f.showInList)
            .map(f => ({ key: f.fieldKey, label: f.label }));

        return { data: enriched, meta: { total, page, limit, totalPages: Math.ceil(total / limit), customColumns } };
    }

    async findOne(id: string, orgId: string) {
        const emp = await this.prisma.employee.findFirst({
            where: { id, orgId },
            include: {
                department: true,
                designation: true,
                pfSettings: true,
                reportsTo: { select: { id: true, firstName: true, lastName: true, profilePhoto: true } },
                directReports: { select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true } },
                user: { select: { id: true, email: true, role: true, lastLoginAt: true } },
                shiftAssignments: {
                    include: { shift: { select: { name: true } } },
                    orderBy: { effectiveFrom: 'desc' },
                    take: 1,
                },
                assignments: {
                    include: {
                        department: true,
                        designation: true,
                        level: true,
                        reportsTo: { select: { id: true, firstName: true, lastName: true } }
                    },
                    orderBy: { effectiveFrom: 'desc' }
                }
            },
        });
        if (!emp) throw new NotFoundException('Employee not found');

        // Resolve custom fields
        const customFields = await this.prisma.customField.findMany({
            where: { orgId, resource: 'Employee', isActive: true },
            select: { fieldKey: true, label: true, fieldType: true },
            orderBy: { sortOrder: 'asc' },
        }).catch(() => []);

        const customFieldValues: Record<string, any> = {};
        for (const f of customFields) {
            const val = (emp.metadata as any)?.[f.fieldKey];
            if (val !== undefined && val !== null) {
                customFieldValues[f.label] = val;
            }
        }

        return { ...emp, customFields: customFieldValues, metadata: undefined };
    }

    async findByEmail(email: string, orgId: string) {
        if (!email) throw new BadRequestException('Email is required');
        const cleanEmail = email.trim().toLowerCase();

        const emp = await this.prisma.employee.findFirst({
            where: {
                orgId,
                OR: [
                    { email: { equals: cleanEmail, mode: 'insensitive' } },
                    { personalEmail: { equals: cleanEmail, mode: 'insensitive' } },
                ],
            },
            include: {
                department: true,
                designation: true,
                reportsTo: { select: { id: true, firstName: true, lastName: true, profilePhoto: true } },
                directReports: { select: { id: true, firstName: true, lastName: true, employeeCode: true, profilePhoto: true } },
                user: { select: { id: true, email: true, role: true, lastLoginAt: true } },
                shiftAssignments: {
                    include: { shift: { select: { name: true } } },
                    orderBy: { effectiveFrom: 'desc' },
                    take: 1,
                },
                assignments: {
                    include: {
                        department: true,
                        designation: true,
                        level: true,
                        reportsTo: { select: { id: true, firstName: true, lastName: true } }
                    },
                    orderBy: { effectiveFrom: 'desc' }
                }
            },
        });
        if (!emp) throw new NotFoundException(`Employee with email '${email}' not found`);

        // Resolve custom fields
        const customFields = await this.prisma.customField.findMany({
            where: { orgId, resource: 'Employee', isActive: true },
            select: { fieldKey: true, label: true, fieldType: true },
            orderBy: { sortOrder: 'asc' },
        }).catch(() => []);

        const customFieldValues: Record<string, any> = {};
        for (const f of customFields) {
            const val = (emp.metadata as any)?.[f.fieldKey];
            if (val !== undefined && val !== null) {
                customFieldValues[f.label] = val;
            }
        }

        return { ...emp, customFields: customFieldValues, metadata: undefined };
    }

    async update(id: string, orgId: string, dto: UpdateEmployeeDto) {
        const emp = await this.prisma.employee.findFirst({
            where: { id, orgId },
            select: { id: true, userId: true, email: true, firstName: true, personalEmail: true },
        });
        if (!emp) throw new NotFoundException('Employee not found');
        await this.assertRefsInOrg(orgId, dto, id);

        if (dto.mobile) {
            const existingMobile = await this.prisma.employee.findFirst({
                where: { orgId, mobile: dto.mobile.trim(), id: { not: id } },
            });
            if (existingMobile) throw new ConflictException('Employee with this mobile number already exists');
        }

        if (dto.personalEmail && dto.personalEmail !== emp.personalEmail) {
            const existingPersonalEmail = await this.prisma.employee.findFirst({
                where: { orgId, personalEmail: dto.personalEmail.trim(), id: { not: id } },
            });
            if (existingPersonalEmail) throw new ConflictException('Employee with this personal email already exists');
        }

        if (dto.email && dto.email !== emp.email) {
            const existingEmail = await this.prisma.employee.findFirst({
                where: { orgId, email: { equals: dto.email.trim(), mode: 'insensitive' }, id: { not: id } },
            });
            if (existingEmail) throw new ConflictException('Employee with this work email already exists');

            if (emp.userId) {
                if (await isEmailTaken(this.prisma, dto.email, emp.userId)) {
                    throw new ConflictException('User account with this work email already exists');
                }

                await this.prisma.user.update({
                    where: { id: emp.userId },
                    data: { email: normalizeEmail(dto.email) },
                });
            }
        }

        let userId = emp.userId;
        let tempPassword: string | undefined;
        if (dto.createAccount && !emp.userId) {
            if (!dto.password) {
                dto.password = generateTempPassword();
            }
            const user = await this.authService.createUser(orgId, emp.email, dto.password, Role.EMPLOYEE);
            userId = user.id;
            tempPassword = dto.password;

            try {
                const org = await this.prisma.organization.findUnique({ where: { id: orgId }, select: { name: true, logoUrl: true } });
                await this.emailService.sendEmployeeWelcomeEmail({
                    to: emp.email,
                    workEmail: emp.email,
                    orgName: org?.name || 'Your Organization',
                    employeeName: emp.firstName,
                    tempPassword: dto.password,
                    loginUrl: process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001',
                    logoUrl: org?.logoUrl ?? undefined,
                });
                const targetPersonalEmail = dto.personalEmail || emp.personalEmail;
                if (dto.sendToPersonalEmail && targetPersonalEmail) {
                    await this.emailService.sendEmployeeWelcomeEmail({
                        to: targetPersonalEmail,
                        workEmail: emp.email,
                        orgName: org?.name || 'Your Organization',
                        employeeName: emp.firstName,
                        tempPassword: dto.password,
                        loginUrl: process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001',
                        logoUrl: org?.logoUrl ?? undefined,
                    });
                }
            } catch (e) {
                console.error('Failed to send welcome email during account creation on edit', e);
            }
        }

        const { createAccount, password, emergencyContacts, sendToPersonalEmail, metadata, ...rest } = dto;
        const data: any = { ...rest };
        
        if (metadata) {
            data.metadata = await this.customFieldsService.validateValues(orgId, 'Employee', metadata);
        }

        if (emergencyContacts !== undefined) {
            data.emergencyContacts = emergencyContacts;
        }
        if (userId) data.userId = userId;

        if (dto.joiningDate) data.joiningDate = new Date(dto.joiningDate);
        if (dto.dob) data.dob = new Date(dto.dob);
        if (dto.probationEnd) data.probationEnd = new Date(dto.probationEnd);

        const updatedEmp = await this.prisma.employee.update({
            where: { id },
            data,
            include: {
                department: { select: { id: true, name: true } },
                designation: { select: { id: true, name: true } },
            },
        });

        // Invalidate cache
        await this.cacheManager.del('/api/v1/employees/me');
        await this.cacheManager.del(`/api/v1/employees/${id}`);

        // Learning: department / designation / status may have changed.
        if (dto.departmentId !== undefined || dto.designationId !== undefined || (dto as any).status !== undefined) {
            this.learningSync.syncEmployeeInBackground(orgId, id);
        }

        return tempPassword
            ? { ...updatedEmp, tempPassword, credentialsEmailed: this.emailService.enabled }
            : updatedEmp;
    }

    /** Department, designation and manager ids sent by a client must belong to this org. */
    private async assertRefsInOrg(orgId: string, dto: { departmentId?: string; designationId?: string; reportsToId?: string }, selfId?: string) {
        if (dto.departmentId) {
            const ok = await this.prisma.department.findFirst({ where: { id: dto.departmentId, orgId }, select: { id: true } });
            if (!ok) throw new BadRequestException('Unknown department');
        }
        if (dto.designationId) {
            const ok = await this.prisma.designation.findFirst({ where: { id: dto.designationId, orgId }, select: { id: true } });
            if (!ok) throw new BadRequestException('Unknown designation');
        }
        if (dto.reportsToId) {
            if (selfId && dto.reportsToId === selfId) throw new BadRequestException('An employee cannot report to themselves');
            const ok = await this.prisma.employee.findFirst({ where: { id: dto.reportsToId, orgId }, select: { id: true } });
            if (!ok) throw new BadRequestException('Unknown reporting manager');
        }
    }

    async updateStatus(id: string, orgId: string, status: EmployeeStatus) {
        await this.findOne(id, orgId);
        const updated = await this.prisma.employee.update({ where: { id }, data: { status } });
        // Leavers lose their sessions at once (sign-in is also refused for these statuses).
        if (['INACTIVE', 'SEPARATED', 'EXITED'].includes(String(status)) && updated.userId) {
            await this.prisma.refreshToken.deleteMany({ where: { userId: updated.userId } });
        }
        await this.cacheManager.del('/api/v1/employees/me');
        await this.cacheManager.del(`/api/v1/employees/${id}`);
        this.learningSync.syncEmployeeInBackground(orgId, id);
        return updated;
    }

    async getDirectoryStats(orgId: string) {
        const [total, byDept, byStatus, byType, recentJoiners] = await Promise.all([
            this.prisma.employee.count({ where: { orgId, status: EmployeeStatus.ACTIVE } }),
            this.prisma.employee.groupBy({
                by: ['departmentId'],
                where: { orgId, status: EmployeeStatus.ACTIVE },
                _count: { id: true },
            }),
            this.prisma.employee.groupBy({
                by: ['status'],
                where: { orgId },
                _count: { id: true },
            }),
            this.prisma.employee.groupBy({
                by: ['employmentType'],
                where: { orgId, status: EmployeeStatus.ACTIVE },
                _count: { id: true },
            }),
            this.prisma.employee.findMany({
                where: {
                    orgId,
                    joiningDate: { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) },
                },
                select: { id: true, firstName: true, lastName: true, joiningDate: true, profilePhoto: true, department: { select: { name: true } } },
                orderBy: { joiningDate: 'desc' },
                take: 10,
            }),
        ]);

        return { total, byDept, byStatus, byType, recentJoiners };
    }

    async resetPassword(id: string, orgId: string, sendTo: 'WORK' | 'PERSONAL' | 'BOTH' = 'WORK', caller?: { id?: string; role?: string }) {
        const emp = await this.prisma.employee.findUnique({
            where: { id, orgId },
            include: { user: true, org: { select: { logoUrl: true } } },
        });

        if (!emp) throw new NotFoundException('Employee not found');
        if (!emp.userId || !emp.user) throw new BadRequestException('This employee does not have an active user account.');
        // The temporary password is shown to the caller, so a reset must never become an account takeover:
        // nobody resets their own login here (use Change Password), and only an Org Admin resets an admin / HR login.
        if (caller?.id && caller.id === emp.userId) {
            throw new ForbiddenException('Use Change Password to change your own password.');
        }
        if (['ORG_ADMIN', 'HR_MANAGER', 'SUPER_ADMIN'].includes(String(emp.user.role)) && caller?.role !== 'ORG_ADMIN' && caller?.role !== 'SUPER_ADMIN') {
            throw new ForbiddenException('Only an Org Admin can reset the password of an admin or HR account.');
        }

        const tempPassword = generateTempPassword();
        const passwordHash = await bcrypt.hash(tempPassword, 12);

        // The employee must pick a new password at next sign-in; old sessions end.
        await this.prisma.user.update({
            where: { id: emp.userId },
            data: { passwordHash, mustChangePass: true, failedLogins: 0, lockedUntil: null },
        });
        await this.prisma.refreshToken.deleteMany({ where: { userId: emp.userId } });

        // Get login URL
        const loginUrl = process.env.CORS_ORIGINS?.split(',')[0] || 'http://localhost:3001';

        const sendPromises: Promise<any>[] = [];

        if ((sendTo === 'WORK' || sendTo === 'BOTH') && emp.email) {
            sendPromises.push(this.emailService.sendAdminPasswordReset({
                to: emp.email,
                name: emp.firstName,
                loginEmail: emp.user.email,
                tempPassword,
                loginUrl,
                logoUrl: emp.org?.logoUrl ?? undefined,
            }));
        }

        if ((sendTo === 'PERSONAL' || sendTo === 'BOTH') && emp.personalEmail) {
            sendPromises.push(this.emailService.sendAdminPasswordReset({
                to: emp.personalEmail,
                name: emp.firstName,
                loginEmail: emp.user.email,
                tempPassword,
                loginUrl,
                logoUrl: emp.org?.logoUrl ?? undefined,
            }));
        }

        // Emails are optional: HR always gets the temporary password once to hand over.
        let emailed = false;
        if (this.emailService.enabled && sendPromises.length > 0) {
            emailed = await Promise.all(sendPromises).then(() => true, () => false);
        }

        return {
            message: emailed
                ? 'Password has been reset and emailed. The employee must change it at next sign-in.'
                : 'Password has been reset. Give the temporary password to the employee; they must change it at next sign-in.',
            tempPassword,
            loginEmail: emp.user.email,
            credentialsEmailed: emailed,
        };
    }

    async logJobChange(id: string, orgId: string, dto: LogJobChangeDto, userId: string) {
        const emp = await this.prisma.employee.findFirst({
            where: { id, orgId },
            include: { assignments: { where: { effectiveTo: null } } }
        });
        if (!emp) throw new NotFoundException('Employee not found');

        const effectiveDate = new Date(dto.effectiveDate);

        const result = await this.prisma.$transaction(async (tx) => {
            if (emp.assignments.length > 0) {
                const activeAssignment = emp.assignments[0];
                const prevDate = new Date(effectiveDate.getTime() - 86400000); // 1 day before
                await tx.employeeAssignment.update({
                    where: { id: activeAssignment.id },
                    data: { effectiveTo: prevDate }
                });
            }

            const newAssignment = await tx.employeeAssignment.create({
                data: {
                    orgId,
                    employeeId: id,
                    reason: dto.reason,
                    notes: dto.notes,
                    effectiveFrom: effectiveDate,
                    departmentId: dto.departmentId ?? emp.departmentId,
                    designationId: dto.designationId ?? emp.designationId,
                    levelId: dto.levelId,
                    reportsToId: dto.reportsToId ?? emp.reportsToId,
                    employmentType: dto.employmentType ?? emp.employmentType,
                    createdBy: userId
                }
            });

            // Sync back to employee root
            await tx.employee.update({
                where: { id },
                data: {
                    departmentId: dto.departmentId ?? emp.departmentId,
                    designationId: dto.designationId ?? emp.designationId,
                    reportsToId: dto.reportsToId ?? emp.reportsToId,
                    employmentType: dto.employmentType ?? emp.employmentType,
                }
            });

            return newAssignment;
        });

        // Learning: re-evaluate rules for the new department / designation.
        this.learningSync.syncEmployeeInBackground(orgId, id);

        if (emp.userId) {
            this.notifications.createNotification({
                orgId,
                recipientId: emp.userId,
                senderId: userId,
                title: 'Job Details Updated',
                message: `Your job information has been updated by HR. Reason: ${dto.reason.replace(/_/g, ' ')}.`,
                type: 'SYSTEM',
                link: '/profile'
            }).catch(e => console.error('Failed to send job change notification', e));
        }

        return result;
    }

    async remove(id: string, orgId: string) {
        const emp = await this.prisma.employee.findFirst({
            where: { id, orgId },
            select: { id: true, userId: true, firstName: true, lastName: true },
        });
        if (!emp) throw new NotFoundException('Employee not found');

        // Deleting cascades into payroll, attendance and leave history, which must be
        // kept (statutory records). Only an employee with no such history can be removed;
        // everyone else is marked Exited instead.
        const [payroll, attendance, leaves, expenses] = await Promise.all([
            this.prisma.payrollRecord.count({ where: { employeeId: id } }),
            this.prisma.attendance.count({ where: { employeeId: id } }),
            this.prisma.leaveRequest.count({ where: { employeeId: id } }),
            this.prisma.expenseRequest.count({ where: { employeeId: id } }),
        ]);
        if (payroll + attendance + leaves + expenses > 0) {
            throw new ConflictException(
                'This employee has payroll, attendance, leave or expense history, so the record cannot be deleted. Set their status to Exited instead.',
            );
        }

        await this.prisma.employee.delete({ where: { id } });

        if (emp.userId) {
            await this.prisma.user.delete({ where: { id: emp.userId } }).catch(() => { });
        }

        return emp;
    }
}
