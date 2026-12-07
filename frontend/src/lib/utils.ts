import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { format, formatDistanceToNow } from 'date-fns';

export function cn(...inputs: ClassValue[]) { return twMerge(clsx(inputs)); }

export const formatDate = (date: string | Date) =>
  format(new Date(date), 'dd MMM yyyy');

export const formatDateShort = (date: string | Date) =>
  format(new Date(date), 'MMM dd');

export const timeAgo = (date: string | Date) =>
  formatDistanceToNow(new Date(date), { addSuffix: true });

export const getInitials = (name: string) =>
  name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);

export const getAvatarUrl = (name: string, id?: string) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=3b3834&color=f4eee4&bold=true&size=128`;

export const employmentTypeLabel: Record<string, string> = {
  FULL_TIME: 'Full Time', PART_TIME: 'Part Time', CONTRACT: 'Contract', INTERN: 'Intern',
};

export const statusConfig: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Active', color: 'bg-emerald-100 text-emerald-700' },
  INACTIVE: { label: 'Inactive', color: 'bg-surface-3 text-fg-2' },
  ON_NOTICE: { label: 'On Notice', color: 'bg-amber-100 text-amber-700' },
  SEPARATED: { label: 'Separated', color: 'bg-red-100 text-red-700' },
};

export const calculateProfileCompletion = (emp: any): number => {
    if (!emp) return 0;
    
    const fields = [
        'firstName', 'lastName', 'email', 'personalEmail', 'mobile', 'gender', 'dob', 'bloodGroup', 'maritalStatus', 'profilePhoto',
        'employeeCode', 'designationId', 'departmentId', 'joiningDate', 'workLocation', 'employmentType',
        'address', 'city', 'state', 'pincode', 'country', 'permanentAddress', 'permanentCity', 'permanentState', 'permanentPincode',
        'fathersName', 'mothersName', 'language',
        'highestEducation', 'previousCollege', 'previousCompanyName', 'yearsOfExperience', 'skills',
        'panNo', 'aadharNo', 'uanNo', 'bankAccountName', 'bankName', 'bankAccountNumber', 'bankIfsc', 'bankAccountBranch',
        'hourlyRate'
    ];
    
    let filled = 0;
    fields.forEach(f => {
        if (emp[f] !== null && emp[f] !== undefined && String(emp[f]).trim() !== '') {
            filled++;
        }
    });
    
    let hasEmergency = false;
    if (emp.emergencyContacts && Array.isArray(emp.emergencyContacts) && emp.emergencyContacts.length > 0) {
        hasEmergency = emp.emergencyContacts.some((c: any) => c.name || c.phone);
    } else if (emp.emergencyName || emp.emergencyPhone) {
        hasEmergency = true;
    }
    if (hasEmergency) filled++;
    
    const totalFields = fields.length + 1;
    return Math.round((filled / totalFields) * 100);
};

export const getProfileCompletionColor = (score: number): string => {
    if (score < 50) return 'bg-red-500';
    if (score < 80) return 'bg-amber-500';
    return 'bg-emerald-500';
};

export const getProfileCompletionHexColor = (score: number): string => {
    if (score < 50) return '#ef4444';
    if (score < 80) return '#f59e0b';
    return '#10b981';
};

export function exportCsv(filename: string, headers: string[], rows: any[][]) {
	const csvContent = [
		headers.join(','),
		...rows.map(row => row.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
	].join('\n');

	const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
	const link = document.createElement('a');
	const url = URL.createObjectURL(blob);
	link.setAttribute('href', url);
	link.setAttribute('download', filename);
	link.style.visibility = 'hidden';
	document.body.appendChild(link);
	link.click();
	document.body.removeChild(link);
}
