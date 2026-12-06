export type Role = 'SUPER_ADMIN' | 'ORG_ADMIN' | 'HR_MANAGER' | 'REPORTING_MANAGER' | 'EMPLOYEE';
export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'INTERN';
export type EmployeeStatus = 'ACTIVE' | 'INACTIVE' | 'ON_NOTICE' | 'SEPARATED';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';

export interface User {
  id: string; email: string; role: Role; orgId: string | null;
  name: string; employeeId?: string; profilePhoto?: string; employeeCode?: string;
  department?: { id: string; name: string };
  mustChangePass?: boolean;
}

export interface AuthTokens {
  accessToken: string; refreshToken: string; expiresIn: number; user: User;
}

export interface Organization {
  id: string; name: string; slug: string; industry?: string;
  size?: string; plan: string; active: boolean; createdAt: string;
  _count?: { employees: number; departments: number };
}

export interface Department {
  id: string; orgId: string; name: string; description?: string;
  headId?: string; parentId?: string; createdAt: string;
  _count?: { employees: number };
}

export interface Designation {
  id: string; orgId: string; name: string; level: number;
  description?: string;
  _count?: { employees: number };
}

export interface Employee {
  id: string; orgId: string; employeeCode: string;
  firstName: string; lastName: string; email: string; userId?: string; user?: any;
  mobile?: string; dob?: string; gender?: Gender;
  departmentId?: string; designationId?: string; managerId?: string;
  employmentType: EmploymentType; status: EmployeeStatus;
  joiningDate: string; profilePhoto?: string;
  workLocation?: string;
  department?: { id: string; name: string };
  designation?: { id: string; name: string };
  manager?: { id: string; firstName: string; lastName: string };
  reports?: Employee[];
  
  personalEmail?: string;
  address?: string; city?: string; state?: string; pincode?: string;
  permanentAddress?: string; permanentCity?: string; permanentState?: string; permanentPincode?: string;
  bloodGroup?: string; probationEnd?: string;
  emergencyName?: string; emergencyPhone?: string; emergencyRelation?: string; emergencyContacts?: any[];
  
  fathersName?: string;
  mothersName?: string;
  maritalStatus?: string;
  panNo?: string; aadharNo?: string;
  previousCompanyName?: string; yearsOfExperience?: number;
  highestEducation?: string; previousCollege?: string;
  uanNo?: string;
  hourlyRate?: number; skills?: string; language?: string;
  noticePeriodStartDate?: string; noticePeriodEndDate?: string;
  exitDate?: string;
  bankAccountNumber?: string; bankAccountName?: string; bankName?: string; bankIfsc?: string; bankAccountBranch?: string;
}

export interface PaginatedResponse<T> {
  data: T[]; meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ApiResponse<T = any> {
  success: boolean; data: T; message?: string; meta?: any;
}
