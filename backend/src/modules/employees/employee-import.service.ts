import { employeeCodePrefix } from '../../common/employee-code';
import { findUserByEmail } from '../../common/security/user-email';
import { generateTempPassword } from '../../common/security/temp-password';
import { Injectable, BadRequestException } from '@nestjs/common';
import { LearningSyncService } from '../learning/learning-sync.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthService } from '../auth/auth.service';
import { Role } from '@prisma/client';
import * as XLSX from 'xlsx';

export const IMPORT_COLUMNS = [
  // Required Basics
  { key: 'firstName', label: 'First Name', required: true },
  { key: 'lastName', label: 'Last Name', required: true },
  { key: 'employeeCode', label: 'Employee Code', required: false },

  // Personal Details
  { key: 'email', label: 'Work Email', required: true },
  { key: 'personalEmail', label: 'Personal Email', required: true, hint: 'Required field for onboarding & credential resets' },
  { key: 'mobile', label: 'Mobile', required: false },
  { key: 'gender', label: 'Gender', required: false, hint: 'MALE/FEMALE/OTHER' },
  { key: 'dob', label: 'Date of Birth', required: false, hint: 'DD/MM/YYYY' },
  { key: 'fathersName', label: 'Father Name', required: false },
  { key: 'mothersName', label: 'Mother Name', required: false },
  { key: 'maritalStatus', label: 'Marital Status', required: false, hint: 'SINGLE/MARRIED/DIVORCED/WIDOWED/OTHER' },
  { key: 'language', label: 'Language', required: false },
  { key: 'address', label: 'Address', required: false },
  { key: 'city', label: 'City', required: false },
  { key: 'state', label: 'State', required: false },
  { key: 'pincode', label: 'Pincode', required: false },
  { key: 'permanentAddress', label: 'Permanent Address', required: false },
  { key: 'permanentCity', label: 'Permanent City', required: false },
  { key: 'permanentState', label: 'Permanent State', required: false },
  { key: 'permanentPincode', label: 'Permanent Pincode', required: false },

  // Job Information
  { key: 'employmentType', label: 'Employment Type', required: false, hint: 'FULL_TIME/PART_TIME/CONTRACT/INTERN' },
  { key: 'joiningDate', label: 'Joining Date', required: true, hint: 'DD/MM/YYYY' },
  { key: 'workLocation', label: 'Work Location', required: false },
  { key: 'managerEmail', label: 'Manager Email', required: false, hint: 'Email of reporting manager' },
  { key: 'department', label: 'Department', required: false, hint: 'Must match existing department name' },
  { key: 'designation', label: 'Designation', required: false, hint: 'Must match existing designation name' },
  { key: 'probationEnd', label: 'Probation End', required: false, hint: 'DD/MM/YYYY' },
  { key: 'confirmationDate', label: 'Confirmation Date', required: false, hint: 'DD/MM/YYYY' },
  { key: 'noticePeriodStartDate', label: 'Notice Period Start Date', required: false, hint: 'DD/MM/YYYY' },
  { key: 'noticePeriodEndDate', label: 'Notice Period End', required: false, hint: 'DD/MM/YYYY' },
  { key: 'exitDate', label: 'Off Boarding Date', required: false, hint: 'DD/MM/YYYY' },
  { key: 'status', label: 'Status', required: false, hint: 'ACTIVE/INACTIVE/ON_NOTICE/SEPARATED' },

  // Experience & Education
  { key: 'highestEducation', label: 'Highest Education', required: false },
  { key: 'previousCollege', label: 'Previous College', required: false },
  { key: 'previousCompanyName', label: 'Previous Company', required: false },
  { key: 'yearsOfExperience', label: 'Years of Experience', required: false, hint: 'Number value only' },
  { key: 'skills', label: 'Skills', required: false },

  // Finance & Statutory
  { key: 'panNo', label: 'PAN No', required: false },
  { key: 'aadharNo', label: 'Aadhar No', required: false },
  { key: 'uanNo', label: 'UAN No', required: false },
  { key: 'bankName', label: 'Bank Name', required: false },
  { key: 'bankAccountName', label: 'Account Holder Name', required: false },
  { key: 'bankAccountNumber', label: 'Bank Account Number', required: false },
  { key: 'bankIfsc', label: 'Bank IFSC Code', required: false },
  { key: 'bankAccountBranch', label: 'Bank Branch', required: false },
  { key: 'hourlyRate', label: 'Hourly Rate', required: false, hint: 'Number value only' },

  // Emergency Contact
  { key: 'emergencyName', label: 'Emergency Contact Name', required: false },
  { key: 'emergencyPhone', label: 'Emergency Contact Phone', required: false },
  { key: 'emergencyRelation', label: 'Emergency Relation', required: false },
];

interface ImportResult {
  total: number;
  success: number;
  skipped: number;
  errors: { row: number; email: string; reason: string }[];
  created: string[];
  /** New logins and their one-time temporary passwords, returned once so HR can hand them over (no email needed). */
  credentials: { name: string; email: string; tempPassword: string }[];
}

@Injectable()
export class EmployeeImportService {
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private learningSync: LearningSyncService,
  ) { }

  /** Parse buffer (xlsx or csv) and return raw rows */
  parseFile(buffer: Buffer, mimetype: string): Record<string, string>[] {
    const wb = XLSX.read(buffer, { type: 'buffer', cellDates: false, raw: true });
    const ws = wb.Sheets[wb.SheetNames[0]];

    // Convert numeric cells in worksheet to exact raw string values before parsing
    for (const cellAddr in ws) {
      if (cellAddr.startsWith('!')) continue;
      const cell = ws[cellAddr];
      if (cell) {
        if (cell.t === 'n' && typeof cell.v === 'number') {
          cell.v = String(cell.v);
          cell.t = 's';
          delete cell.w;
        } else if (cell.v !== undefined && cell.v !== null) {
          cell.v = String(cell.v).trim();
        }
      }
    }

    const rows = XLSX.utils.sheet_to_json<Record<string, string>>(ws, {
      defval: '',
      raw: true,
      dateNF: 'DD/MM/YYYY',
    });
    if (!rows.length) throw new BadRequestException('File is empty or has no data rows');
    return rows;
  }

  /** Generate template xlsx with correct headers + sample row */
  generateTemplate(customFieldLabels: string[] = []): Buffer {
    const headers = [
      ...IMPORT_COLUMNS.map(c => c.label),
      ...customFieldLabels,
    ];

    const sample = {
      // Basics
      'First Name': 'Rahul', 'Last Name': 'Verma', 'Employee Code': 'EMP001',
      // Personal
      'Work Email': 'rahul.v@company.com', 'Personal Email': 'rahul.personal@gmail.com', 'Mobile': '+91 98765 43210',
      'Gender': 'MALE', 'Date of Birth': '10/05/1995', 'Father Name': 'Mr. Verma', 'Mother Name': 'Mrs. Verma', 'Marital Status': 'MARRIED',
      'Language': 'English, Hindi',
      'Address': '123 Main St', 'City': 'Mumbai', 'State': 'Maharashtra', 'Pincode': '400001',
      'Permanent Address': '456 Secondary St', 'Permanent City': 'Pune', 'Permanent State': 'Maharashtra', 'Permanent Pincode': '411001',
      // Job Info
      'Employment Type': 'FULL_TIME', 'Joining Date': '15/01/2024', 'Work Location': 'Mumbai',
      'Manager Email': 'priya.sharma@company.com', 'Department': 'Engineering', 'Designation': 'Senior Executive',
      'Probation End': '15/07/2024', 'Confirmation Date': '16/07/2024',
      'Notice Period Start': '', 'Notice Period End': '', 'Off Boarding Date': '', 'Status': 'ACTIVE',
      // Experience
      'Highest Education': 'B.Tech', 'Previous College': 'IIT Bombay', 'Previous Company': 'Tech Corp',
      'Years of Experience': '5', 'Skills': 'React, Node.js',
      // Finance
      'PAN No': 'ABCDE1234F', 'Aadhar No': '123456789012', 'UAN No': '100000000000',
      'Bank Name': 'HDFC Bank', 'Account Holder Name': 'Rahul Verma', 'Bank Account Number': '01234567890',
      'Bank IFSC Code': 'HDFC0000123', 'Bank Branch': 'Andheri East', 'Hourly Rate': '500',
      // Emergency Contact
      'Emergency Contact Name': 'Priya Verma', 'Emergency Contact Phone': '+91 87654 32100', 'Emergency Relation': 'Spouse',
    };
    customFieldLabels.forEach(l => (sample as any)[l] = '');

    const ws = XLSX.utils.json_to_sheet([sample], { header: headers });

    // Format all data row cells as text type ('s') and text format '@' to prevent Excel scientific notation
    for (const cellAddr in ws) {
      if (cellAddr.startsWith('!')) continue;
      const rowNum = parseInt(cellAddr.replace(/^[A-Z]+/, ''), 10);
      if (rowNum > 1 && ws[cellAddr]) {
        ws[cellAddr].t = 's';
        ws[cellAddr].z = '@';
        ws[cellAddr].v = String(ws[cellAddr].v);
      }
    }

    ws['!cols'] = headers.map(() => ({ wch: 22 }));

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Employees');

    // Add instructions sheet
    const instructions = [
      ...IMPORT_COLUMNS.map(c => ({
        Column: c.label,
        Required: c.required ? 'Yes' : 'No',
        Notes: c.hint || (c.required ? 'Required field' : 'Optional field')
      })),
      ...customFieldLabels.map(l => ({ Column: l, Required: 'No', Notes: 'Custom field' })),
    ];
    const ws2 = XLSX.utils.json_to_sheet(instructions);
    ws2['!cols'] = [{ wch: 24 }, { wch: 10 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, ws2, 'Instructions');

    return Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }));
  }

  /** Import employees from parsed rows */
  async importRows(
    orgId: string,
    rows: Record<string, string>[],
    customFields: Array<{ fieldKey: string; label: string; fieldType: string; isRequired?: boolean }>,
    options: { skipErrors?: boolean; dryRun?: boolean } = {},
  ): Promise<ImportResult> {
    const result: ImportResult = { total: rows.length, success: 0, skipped: 0, errors: [], created: [], credentials: [] };

    // Pre-load lookups
    const [depts, desigs, employees, deptDesigs] = await Promise.all([
      this.prisma.department.findMany({ where: { orgId }, select: { id: true, name: true } }),
      this.prisma.designation.findMany({ where: { orgId }, select: { id: true, name: true } }),
      this.prisma.employee.findMany({ where: { orgId }, select: { id: true, email: true, personalEmail: true, employeeCode: true, mobile: true, joiningDate: true, user: { select: { role: true } } } }),
      this.prisma.departmentDesignation.findMany({ where: { orgId }, select: { departmentId: true, designationId: true } })
    ]);

    const deptMap = new Map(depts.map(d => [d.name.toLowerCase().trim(), d.id]));
    const desigMap = new Map(desigs.map(d => [d.name.toLowerCase().trim(), d.id]));
    const emailSet = new Set(employees.map(e => e.email.toLowerCase()));
    const codeSet = new Set(employees.map(e => e.employeeCode));
    const mobileSet = new Set(employees.filter(e => e.mobile).map(e => e.mobile!.trim()));
    const personalEmailSet = new Set(employees.filter(e => e.personalEmail).map(e => e.personalEmail!.toLowerCase().trim()));
    // Values taken by an earlier row of this same file (value -> row number), for clearer messages.
    const seenInFile = new Map<string, number>();
    const dupReason = (kind: string, value: string, fallback: string) => {
      const row = seenInFile.get(`${kind}:${value}`);
      return row ? `${kind} "${value}" is already used in row ${row} of this file — skipped` : fallback;
    };
    const deptDesigSet = new Set(deptDesigs.map(dd => `${dd.departmentId}_${dd.designationId}`));

    // Build counts per year for sequence generation
    const countsByYear: Record<number, number> = {};
    const codePrefix = employeeCodePrefix((await this.prisma.organization.findUnique({ where: { id: orgId }, select: { settings: true } }))?.settings);
    for (const e of employees) {
      if (e.joiningDate) {
        const y = new Date(e.joiningDate).getFullYear();
        countsByYear[y] = (countsByYear[y] || 0) + 1;
      }
    }

    const parseDate = (val: string | undefined | null, fieldName: string, allowFuture = true): Date | null => {
      if (!val) return null;
      const str = String(val).trim();
      let dt: Date | null = null;

      // DD/MM/YYYY or DD/MM/YY
      const dmyMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2}|\d{4})$/);
      if (dmyMatch) {
        const [, d, m, y] = dmyMatch;
        let fullYear = y;
        if (y.length === 2) {
          const numY = parseInt(y, 10);
          fullYear = numY > 50 ? `19${y}` : `20${y}`;
        }
        dt = new Date(`${fullYear}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
      } else {
        // YYYY-MM-DD
        const ymdMatch = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (ymdMatch) {
          dt = new Date(str);
        } else if (/^\d+$/.test(str)) {
          // Excel date serial number
          const serial = parseInt(str);
          if (serial > 30000 && serial < 60000) {
            dt = new Date((serial - 25569) * 86400 * 1000);
          }
        } else {
          // Fallback for JS Date toString() or ISO string from Excel cellDates
          const parsed = new Date(str);
          if (!isNaN(parsed.getTime())) {
            dt = parsed;
          }
        }
      }

      if (dt && !isNaN(dt.getTime())) {
        if (!allowFuture && dt > new Date()) {
          throw new Error(`Invalid ${fieldName}: Date cannot be in the future.`);
        }
        return dt;
      }
      throw new Error(`Invalid ${fieldName} format: "${str}" — use DD/MM/YYYY`);
    };

    const normalizeEmploymentType = (val: string) => {
      if (!val) return 'FULL_TIME';
      const map: Record<string, string> = {
        'full_time': 'FULL_TIME', 'fulltime': 'FULL_TIME', 'full time': 'FULL_TIME',
        'part_time': 'PART_TIME', 'parttime': 'PART_TIME', 'part time': 'PART_TIME',
        'contract': 'CONTRACT', 'contractor': 'CONTRACT',
        'intern': 'INTERN', 'internship': 'INTERN',
      };
      const normalized = map[val.toLowerCase().trim()];
      if (!normalized) throw new Error(`Invalid Employment Type: "${val}". Must be FULL_TIME, PART_TIME, CONTRACT, or INTERN.`);
      return normalized;
    };

    const normalizeGender = (val: string) => {
      if (!val) return null;
      const map: Record<string, string> = {
        'male': 'MALE', 'm': 'MALE',
        'female': 'FEMALE', 'f': 'FEMALE',
        'other': 'OTHER',
      };
      const normalized = map[val.toLowerCase().trim()];
      if (!normalized) throw new Error(`Invalid Gender: "${val}". Must be MALE, FEMALE, or OTHER.`);
      return normalized;
    };

    const normalizeMaritalStatus = (val: string) => {
      if (!val) return null;
      const valid = ['SINGLE', 'MARRIED', 'DIVORCED', 'WIDOWED', 'OTHER'];
      const normalized = val.toUpperCase().trim();
      if (!valid.includes(normalized)) throw new Error(`Invalid Marital Status: "${val}". Must be SINGLE, MARRIED, DIVORCED, WIDOWED, or OTHER.`);
      return normalized;
    };

    const normalizeStatus = (val: string) => {
      if (!val) return 'ACTIVE';
      const valid = ['ACTIVE', 'INACTIVE', 'ON_NOTICE', 'SEPARATED'];
      const normalized = val.toUpperCase().trim();
      if (!valid.includes(normalized)) throw new Error(`Invalid Status: "${val}". Must be ACTIVE, INACTIVE, ON_NOTICE, or SEPARATED.`);
      return normalized;
    };

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowNum = i + 2; // 1-indexed + header row
      const email = (row['Work Email'] || row['Email'] || '').toLowerCase().trim();

      try {
        // Validate required fields
        if (!row['First Name']?.trim()) throw new Error('First Name is required');
        if (!row['Last Name']?.trim()) throw new Error('Last Name is required');
        if (!email) throw new Error('Work Email is required');
        if (!row['Personal Email']?.trim()) throw new Error('Personal Email is required');
        if (!row['Joining Date']?.trim()) throw new Error('Joining Date is required');

        const joiningDate = parseDate(row['Joining Date'], 'Joining Date');
        if (!joiningDate) throw new Error('Joining Date is required');

        // Check duplicate email
        if (emailSet.has(email)) {
          result.skipped++;
          result.errors.push({ row: rowNum, email, reason: dupReason('Work Email', email, 'Email already exists — skipped') });
          continue;
        }

        // Check duplicate mobile
        const mobile = row['Mobile']?.trim() || null;
        if (mobile && mobileSet.has(mobile)) {
          result.skipped++;
          result.errors.push({ row: rowNum, email, reason: dupReason('Mobile', mobile, `Mobile number "${mobile}" already exists — skipped`) });
          continue;
        }

        // Check duplicate personal email
        const personalEmail = row['Personal Email']?.toLowerCase().trim() || null;
        if (personalEmail && personalEmailSet.has(personalEmail)) {
          result.skipped++;
          result.errors.push({ row: rowNum, email, reason: dupReason('Personal Email', personalEmail, `Personal Email "${personalEmail}" already exists — skipped`) });
          continue;
        }

        // Lookup department/designation
        const deptName = row['Department']?.trim();
        const desigName = row['Designation']?.trim();
        const departmentId = deptName ? deptMap.get(deptName.toLowerCase()) : undefined;
        const designationId = desigName ? desigMap.get(desigName.toLowerCase()) : undefined;

        if (deptName && !departmentId) throw new Error(`Department "${deptName}" not found`);
        if (desigName && !designationId) throw new Error(`Designation "${desigName}" not found`);

        if (designationId && !departmentId) {
          throw new Error(`Department is required when Designation is specified`);
        }

        if (departmentId && designationId) {
          if (!deptDesigSet.has(`${departmentId}_${designationId}`)) {
            throw new Error(`Designation "${desigName}" is not mapped to Department "${deptName}"`);
          }
        }

        // Lookup manager
        let reportsToId: string | undefined;
        const managerEmail = row['Manager Email']?.toLowerCase().trim();
        if (managerEmail) {
          const mgr = employees.find(e => e.email.toLowerCase() === managerEmail);
          if (!mgr) throw new Error(`Manager "${row['Manager Email']}" not found — ensure manager is imported first`);

          const allowedRoles = ['REPORTING_MANAGER', 'HR_MANAGER', 'ORG_ADMIN', 'SUPER_ADMIN'];
          const mgrRole = (mgr as any).user?.role;
          if (!mgrRole || !allowedRoles.includes(mgrRole)) {
            throw new Error(`Employee "${row['Manager Email']}" cannot be a manager. Their role is ${mgrRole || 'EMPLOYEE'}. They must have REPORTING_MANAGER role.`);
          }

          reportsToId = (mgr as any).id;
        }

        // Generate employee code
        let employeeCode = row['Employee Code']?.trim();
        if (!employeeCode) {
          const typeVal = row['Employment Type']?.trim() || '';
          let typeCode = 'P';
          const tLower = typeVal.toLowerCase();
          if (tLower === 'intern' || tLower === 'internship') typeCode = 'INT';
          else if (tLower === 'contract' || tLower === 'contractor') typeCode = 'C';
          else if (tLower === 'part time' || tLower === 'part-time') typeCode = 'PT';

          const locVal = row['Work Location']?.trim() || '';
          const loc = locVal.charAt(0).toUpperCase() || 'K';

          const m = String(joiningDate.getMonth() + 1).padStart(2, '0');
          const y = joiningDate.getFullYear();
          let count = countsByYear[y] || 0;

          do {
            count++;
            const seq = String(count).padStart(3, '0');
            employeeCode = `${codePrefix}${typeCode}${loc}${m}${y}${seq}`;
          } while (codeSet.has(employeeCode));
          countsByYear[y] = count;
        }
        codeSet.add(employeeCode);

        // Build metadata for custom fields
        const metadata: Record<string, any> = {};
        for (const cf of customFields) {
          const val = row[cf.label]?.trim();
          if (val) {
            if (cf.fieldType === 'number') metadata[cf.fieldKey] = Number(val);
            else if (cf.fieldType === 'boolean') metadata[cf.fieldKey] = ['yes', 'true', '1'].includes(val.toLowerCase());
            else metadata[cf.fieldKey] = val;
          } else if (cf.isRequired) {
            throw new Error(`Custom field "${cf.label}" is required`);
          }
        }

        const emergencyName = row['Emergency Contact Name']?.trim() || null;
        const emergencyPhone = row['Emergency Contact Phone']?.trim() || null;
        const emergencyRelation = row['Emergency Relation']?.trim() || null;
        const emergencyContacts = (emergencyName || emergencyPhone || emergencyRelation)
          ? [{ name: emergencyName || '', phone: emergencyPhone || '', relation: emergencyRelation || '' }]
          : [];

        const data = {
          orgId,
          employeeCode,
          firstName: row['First Name'].trim(),
          lastName: row['Last Name'].trim(),
          email,
          personalEmail: row['Personal Email']?.trim() || null,
          mobile: row['Mobile']?.trim() || null,
          gender: normalizeGender(row['Gender'] || '') as any,
          dob: parseDate(row['Date of Birth'] || row['DOB'], 'Date of Birth', false),
          bloodGroup: row['Blood Group']?.trim() || null,
          address: row['Address']?.trim() || null,
          city: row['City']?.trim() || null,
          state: row['State']?.trim() || null,
          pincode: row['Pincode']?.trim() || null,
          workLocation: row['Work Location']?.trim() || null,
          employmentType: normalizeEmploymentType(row['Employment Type'] || '') as any,
          joiningDate,
          departmentId,
          designationId,
          reportsToId,
          emergencyName,
          emergencyPhone,
          emergencyRelation,
          emergencyContacts,
          panNo: row['PAN No']?.trim() || null,
          aadharNo: row['Aadhar No']?.trim() || null,
          uanNo: row['UAN No']?.trim() || null,
          bankAccountNumber: row['Bank Account Number']?.trim() || null,
          bankAccountName: row['Account Holder Name']?.trim() || row['Bank Account Name']?.trim() || null,
          bankName: row['Bank Name']?.trim() || null,
          bankIfsc: row['Bank IFSC']?.trim() || null,
          bankAccountBranch: row['Branch']?.trim() || null,
          hourlyRate: row['Hourly Rate'] ? parseFloat(row['Hourly Rate']) : null,
          permanentAddress: row['Permanent Address']?.trim() || null,
          permanentCity: row['Permanent City']?.trim() || null,
          permanentState: row['Permanent State']?.trim() || null,
          permanentPincode: row['Permanent Pincode']?.trim() || null,
          probationEnd: parseDate(row['Probation End'] || row['Probation End Date'], 'Probation End'),
          confirmationDate: parseDate(row['Confirmation Date'], 'Confirmation Date'),
          fathersName: row['Father Name']?.trim() || null,
          mothersName: row['Mother Name']?.trim() || null,
          maritalStatus: normalizeMaritalStatus(row['Marital Status']) as any,
          previousCompanyName: row['Previous Company']?.trim() || null,
          yearsOfExperience: row['Years of Experience'] ? parseFloat(row['Years of Experience']) : null,
          highestEducation: row['Highest Education']?.trim() || null,
          previousCollege: row['Previous College']?.trim() || null,
          skills: row['Skills']?.trim() || null,
          language: row['Language']?.trim() || null,
          noticePeriodStartDate: parseDate(row['Notice Period Start Date'] || row['Notice Period Start'], 'Notice Period Start Date'),
          noticePeriodEndDate: parseDate(row['Notice Period End Date'] || row['Notice Period End'], 'Notice Period End Date'),
          exitDate: parseDate(row['Off Boarding Date'] || row['Exit Date'] || row['Offboarding Date'], 'Off Boarding Date'),
          status: normalizeStatus(row['Status']) as any,
          metadata,
        };

        if (!options.dryRun) {
          let userId: string | undefined = undefined;
          const existingUser: any = await findUserByEmail(this.prisma, email);
          if (existingUser) {
            // Never attach another organization's login to this org's employee.
            if (existingUser.orgId !== orgId) throw new Error('This work email is already used by a login in another organization');
            userId = existingUser.id;
          } else {
            const tempPassword = generateTempPassword();
            const user = await this.authService.createUser(orgId, email, tempPassword, Role.EMPLOYEE);
            userId = user.id;
            result.credentials.push({
              name: `${data.firstName ?? ''} ${data.lastName ?? ''}`.trim(),
              email,
              tempPassword,
            });
          }

          const emp = await this.prisma.employee.create({
            data: {
              ...data,
              userId,
            },
          });
          result.created.push(emp.id);
        }
        emailSet.add(email);
        seenInFile.set(`Work Email:${email}`, rowNum);
        if (mobile) { mobileSet.add(mobile); seenInFile.set(`Mobile:${mobile}`, rowNum); }
        const personalEmailVal = row['Personal Email']?.toLowerCase().trim() || null;
        if (personalEmailVal) { personalEmailSet.add(personalEmailVal); seenInFile.set(`Personal Email:${personalEmailVal}`, rowNum); }

        result.success++;
      } catch (err: any) {
        result.errors.push({ row: rowNum, email: email || `Row ${rowNum}`, reason: err.message });
        if (!options.skipErrors) {
          if (result.errors.length >= 10) break; // stop after 10 errors
        }
      }
    }

    // Learning: apply assignment rules to imported / changed employees in one pass.
    if (result.success > 0) {
      void this.learningSync.syncOrg(orgId).catch(() => {});
    }

    return result;
  }
}
