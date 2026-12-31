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

const AVATAR_TINTS = [['#dbeccb', '#2c4a08'], ['#d6e8fb', '#134b7d'], ['#fdebc8', '#7a4a00'], ['#e7e0fb', '#4a2f8c'], ['#cfeee7', '#0b4f47'], ['#fbdfe8', '#7f294b']];

/** The person's initials on a soft colour, drawn here: no name leaves the browser. */
export const getAvatarUrl = (name: string, _id?: string) => {
  const clean = (name || '').replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  const initials = clean.split(/\s+/).filter(Boolean).map((w) => Array.from(w)[0]).slice(0, 2).join('').toUpperCase() || '?';
  const n = Array.from(clean).reduce((a, c) => a + c.codePointAt(0)!, 0);
  const [bg, fg] = AVATAR_TINTS[n % AVATAR_TINTS.length];
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" fill="${bg}"/><text x="40" y="41" fill="${fg}" font-family="system-ui,sans-serif" font-size="29" font-weight="600" text-anchor="middle" dominant-baseline="central">${initials}</text></svg>`)}`;
};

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

/** "PENDING" or "IN_REVIEW" as people write it: "Pending", "In review". */
export const words = (v?: string | null) => (v ? v.charAt(0).toUpperCase() + v.slice(1).toLowerCase().replace(/_/g, ' ') : '');
