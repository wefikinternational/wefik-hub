'use client';
import Textarea from '@/components/ui/Textarea';
import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { usePermissions } from '@/hooks/usePermissions';
import CustomFieldsForm from '@/components/ui/CustomFieldsForm';
import { getAvatarUrl, calculateProfileCompletion, getProfileCompletionHexColor } from '@/lib/utils';
import EmployeeDocuments from '@/components/ui/EmployeeDocuments';
import { Save, ArrowLeft, User, Briefcase, MapPin, Phone, Shield, FileText, Camera, Loader2, AlertCircle, Key, Trash2, Plus, Award, DollarSign, Package } from 'lucide-react';
import Link from 'next/link';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';
import { useAuth } from '@/lib/auth';
import Select from '@/components/ui/Select';
import { Button } from '@/components/common/Button';
import Input from '@/components/ui/Input';
import NoPermission from '@/components/ui/NoPermission';
import JobChangeModal from '@/components/employees/JobChangeModal';
import EmployeeAssetsTab, { PendingAssetsNote } from '@/components/employees/EmployeeAssetsTab';

const ic = "w-full px-3 py-2.5 bg-surface border border-line rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-fg-subtle text-fg";
const sc = ic;

const Field = ({ label, required, error, children, half }: any) => (
    <div className={half ? '' : ''}>
        <label className="block text-xs font-semibold text-fg-2 mb-1.5">
            {label}{required && <span className="text-red-500 ml-0.5">*</span>}
        </label>
        {children}
    </div>
);

const INDIAN_STATES = [
    "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana",
    "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur",
    "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
    "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
    "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"
].sort((a, b) => a.localeCompare(b)).map(s => ({ value: s, label: s }));

const STANDARD_RELATIONS = ['Spouse', 'Brother', 'Sister', 'Father', 'Mother', 'Close Friend'];

const Section = ({ title, children }: any) => (
    <div className="space-y-4">
        <h3 className="text-xs font-semibold text-fg-muted uppercase tracking-widest border-b border-line pb-2">{title}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
    </div>
);

const TABS_BASE = [
    { key: 'personal', label: 'Personal Details', icon: User },
    { key: 'job', label: 'Job Information', icon: Briefcase },
    { key: 'job_history', label: 'Job History', icon: Briefcase },
    { key: 'skills', label: 'Skill & Qualification', icon: Award },
    { key: 'finance', label: 'Finance', icon: DollarSign },
    { key: 'emergency', label: 'Emergency Contact', icon: Phone },
    { key: 'assets', label: 'Assets', icon: Package },
    { key: 'documents', label: 'Document', icon: FileText },
    { key: 'custom_fields', label: 'Custom Field', icon: Shield },
];

const formatDate = (d: any) => {
    if (!d) return '-';
    return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

export function EmployeeProfileEditContent({ employeeId: id, isProfileMode = false }: { employeeId: string, isProfileMode?: boolean }) {
    const router = useRouter();
    const qc = useQueryClient();
    const customFieldsRef = useRef<any>(null);
    const [tab, setTab] = useState('personal');
    const [form, setForm] = useState<any>({});
    const [saved, setSaved] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [photoError, setPhotoError] = useState('');

    const { hasPermission, isLoading: permsLoading } = usePermissions();
    const { user } = useAuth();
    const hasAccess = hasPermission('employees:edit') || user?.employeeId === id;
    const canEditHrFields = hasPermission('employees:edit') && !isProfileMode;

    // 'Assets' is HR/Admin only (never shown when an employee edits their own profile)
    const TABS = TABS_BASE
        .filter(t => !(isProfileMode && t.key === 'job_history'))
        .filter(t => t.key !== 'assets' || canEditHrFields);

    const [selectedPhoto, setSelectedPhoto] = useState<File | null>(null);

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith('image/')) {
            setPhotoError('Please select a valid image file (PNG, JPG, or WEBP)');
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setPhotoError('File size must be less than 5MB');
            return;
        }

        setPhotoError('');
        setSelectedPhoto(file);
    };

    const validateForm = () => {
        const errs: Record<string, string> = {};
        if (!form.firstName?.trim()) {
            errs.firstName = 'First Name is required';
        }
        if (!form.lastName?.trim()) {
            errs.lastName = 'Last Name is required';
        }
        if (!form.email?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) {
            errs.email = 'Valid Email is required';
        }
        if (!form.joiningDate) {
            errs.joiningDate = 'Joining Date is required';
        }
        if (form.mobile?.trim() && !/^[+\d\s-]{10,15}$/.test(form.mobile.trim())) {
            errs.mobile = 'Mobile number must be 10 digits';
        }
        if (form.pincode?.trim() && !/^\d{5,6}$/.test(form.pincode.trim())) {
            errs.pincode = 'Pincode must be 5 or 6 digits';
        }
        if (form.emergencyPhone?.trim() && !/^[+\d\s-]{10,15}$/.test(form.emergencyPhone.trim())) {
            errs.emergencyPhone = 'Emergency phone must be 10 digits';
        } else if (form.emergencyPhone?.trim() && form.mobile?.trim() && form.emergencyPhone.trim() === form.mobile.trim()) {
            errs.emergencyPhone = 'Phone number and emergency number cannot be same';
        }
        if (form.dob) {
            const dobDate = new Date(form.dob);
            if (dobDate >= new Date()) {
                errs.dob = 'Date of birth must be in the past';
            }
            if (form.joiningDate && new Date(form.joiningDate) <= dobDate) {
                errs.joiningDate = 'Joining date must be after Date of Birth';
            }
        }

        if (form.panNo?.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(form.panNo.trim())) {
            errs.panNo = 'PAN Number must be 10 characters (e.g. ABCDE1234F)';
        }
        if (form.aadharNo?.trim() && !/^\d{12}$/.test(form.aadharNo.trim())) {
            errs.aadharNo = 'Aadhar Number must be exactly 12 digits';
        }
        if (form.uanNo?.trim() && !/^\d{12}$/.test(form.uanNo.trim())) {
            errs.uanNo = 'UAN Number must be exactly 12 digits';
        }

        setErrors(errs);
        return errs;
    };

    const handleSave = () => {
        const errs = validateForm();
        const fields = Object.keys(errs);
        if (fields.length > 0) {
            const firstField = fields[0];
            let targetTab = 'personal';
            if (['firstName', 'lastName', 'email', 'mobile', 'gender', 'dob', 'bloodGroup'].includes(firstField)) {
                targetTab = 'personal';
            } else if (['status', 'employmentType', 'departmentId', 'designationId', 'reportsToId', 'workLocation', 'joiningDate', 'probationEnd', 'confirmationDate'].includes(firstField)) {
                targetTab = 'employment';
            } else if (['address', 'city', 'state', 'pincode'].includes(firstField)) {
                targetTab = 'address';
            } else if (firstField === 'emergencyContacts') {
                targetTab = 'emergency';
            } else if (['panNo', 'aadharNo', 'uanNo', 'bankAccountName', 'bankAccountNumber', 'bankIfsc', 'bankAccountBranch'].includes(firstField)) {
                targetTab = 'finance';
            }
            setTab(targetTab);
            toast.error(errs[firstField]);
            return;
        }

        const cfError = customFieldsRef.current?.validate?.();
        if (cfError) {
            setTab('custom_fields');
            toast.error(cfError);
            return;
        }

        // Clean payload: convert empty strings to null for optional DB fields so backend validation passes
        const payload = { ...form };
        if (payload.mobile) {
            payload.mobile = `${payload.mobilePrefix} ${payload.mobile.replace(/^(\+\d+\s*)?/, '')}`;
        } else {
            payload.mobile = '';
        }
        delete payload.mobilePrefix;

        if (payload.emergencyContacts) {
            const cleanedContacts = payload.emergencyContacts.filter((c: any) => c.name || c.phone || c.relation).map((c: any) => ({
                ...c,
                phone: c.phone ? `${c.prefix || '+91'} ${c.phone.replace(/^(undefined\s*|\+\d+\s*)+/, '')}`.trim() : ''
            }));
            payload.emergencyContacts = JSON.stringify(cleanedContacts);
        }

        if (!payload.createAccount) {
            delete payload.createAccount;
        }
        const dateFields = ['dob', 'probationEnd', 'confirmationDate', 'noticePeriodStartDate', 'noticePeriodEndDate', 'exitDate'];
        dateFields.forEach(f => {
            if (payload[f] === '') {
                payload[f] = null;
            }
        });

        const uuidFields = ['departmentId', 'designationId', 'reportsToId'];
        uuidFields.forEach(f => {
            if (payload[f] === '') {
                payload[f] = null;
            }
        });

        if (payload.gender === '') payload.gender = null;
        if (payload.maritalStatus === '') payload.maritalStatus = null;
        if (payload.highestEducation === '') payload.highestEducation = null;

        const fd = new FormData();
        Object.entries(payload).forEach(([k, v]) => {
            if (v !== null && v !== undefined) {
                fd.append(k, v as string);
            }
        });
        if (selectedPhoto) {
            fd.delete('profilePhoto');
            fd.append('profilePhoto', selectedPhoto);
        }

        mutation.mutate(fd);
    };

    const { data: emp, isLoading, isError, error } = useQuery({
        queryKey: ['employee', id],
        queryFn: () => api.get(`/employees/${id}`).then(r => r.data.data || r.data),
        enabled: !permsLoading && hasAccess
    });

    const { data: depts } = useQuery({ queryKey: ['depts'], queryFn: () => api.get('/departments').then(r => r.data.data || r.data) });
    const { data: desigs } = useQuery({ queryKey: ['desigs'], queryFn: () => api.get('/designations').then(r => r.data.data || r.data) });
    const { data: managers } = useQuery({
        queryKey: ['managers'],
        queryFn: () => api.get('/employees?limit=200').then(r => (r.data.data || r.data).data || r.data.data || []),
    });


    useEffect(() => {
        if (emp && !form.firstName) {
            const mobileMatch = (emp.mobile || '').match(/^(\+\d+)\s*(.*)$/);
            const mobilePrefix = mobileMatch ? mobileMatch[1] : '+91';
            const mobileNum = mobileMatch ? mobileMatch[2] : (emp.mobile || '');

            let emergencyContacts = [];
            if (Array.isArray(emp.emergencyContacts) && emp.emergencyContacts.length > 0) {
                emergencyContacts = emp.emergencyContacts.map((c: any) => {
                    const match = (c.phone || '').match(/^(\+\d+)\s*(.*)$/);
                    const prefix = match ? match[1] : (c.prefix || '+91');
                    const num = match ? match[2] : (c.phone || '');
                    return {
                        ...c,
                        prefix,
                        phone: num
                    };
                });
            } else if (emp.emergencyName || emp.emergencyPhone) {
                const emergencyMatch = (emp.emergencyPhone || '').match(/^(\+\d+)\s*(.*)$/);
                const emergencyPrefix = emergencyMatch ? emergencyMatch[1] : '+91';
                const emergencyNum = emergencyMatch ? emergencyMatch[2] : (emp.emergencyPhone || '');
                emergencyContacts = [{
                    name: emp.emergencyName || '',
                    relation: emp.emergencyRelation || '',
                    prefix: emergencyPrefix,
                    phone: emergencyNum
                }];
            } else {
                emergencyContacts = [{ name: '', relation: '', phone: '', prefix: '+91' }];
            }

            setForm({
                firstName: emp.firstName ?? '',
                lastName: emp.lastName ?? '',
                email: emp.email ?? '',
                personalEmail: emp.personalEmail ?? '',
                sendToPersonalEmail: false,
                mobile: mobileNum,
                mobilePrefix,
                gender: emp.gender ?? '',
                dob: emp.dob ? emp.dob.split('T')[0] : '',
                bloodGroup: emp.bloodGroup ?? '',
                profilePhoto: emp.profilePhoto ?? '',
                employmentType: emp.employmentType ?? 'FULL_TIME',
                status: emp.status ?? 'ACTIVE',
                workLocation: emp.workLocation ?? '',
                joiningDate: emp.joiningDate ? emp.joiningDate.split('T')[0] : '',
                probationEnd: emp.probationEnd ? emp.probationEnd.split('T')[0] : '',
                confirmationDate: emp.confirmationDate ? emp.confirmationDate.split('T')[0] : '',
                departmentId: emp.departmentId ?? '',
                designationId: emp.designationId ?? '',
                reportsToId: emp.reportsToId ?? '',
                address: emp.address ?? '',
                city: emp.city ?? '',
                state: emp.state ?? '',
                pincode: emp.pincode ?? '',
                emergencyContacts,
                createAccount: false,
                fathersName: emp.fathersName ?? '',
                mothersName: emp.mothersName ?? '',
                maritalStatus: emp.maritalStatus ?? '',
                panNo: emp.panNo ?? '',
                aadharNo: emp.aadharNo ?? '',
                previousCompanyName: emp.previousCompanyName ?? '',
                yearsOfExperience: emp.yearsOfExperience ?? '',
                highestEducation: emp.highestEducation ?? '',
                previousCollege: emp.previousCollege ?? '',
                uanNo: emp.uanNo ?? '',


                hourlyRate: emp.hourlyRate ?? '',
                skills: emp.skills ?? '',
                language: emp.language ?? '',
                noticePeriodStartDate: emp.noticePeriodStartDate ? emp.noticePeriodStartDate.split('T')[0] : '',
                noticePeriodEndDate: emp.noticePeriodEndDate ? emp.noticePeriodEndDate.split('T')[0] : '',
                exitDate: emp.exitDate ? emp.exitDate.split('T')[0] : '',
                bankAccountNumber: emp.bankAccountNumber ?? '',
                bankAccountName: emp.bankAccountName ?? '',
                bankName: emp.bankName ?? '',
                bankIfsc: emp.bankIfsc ?? '',
                bankAccountBranch: emp.bankAccountBranch ?? '',
            });
        }
    }, [emp]);

    const mutation = useMutation({
        mutationFn: (payload: any) => api.patch(`/employees/${id}`, payload),
        onSuccess: () => {
            customFieldsRef.current?.save().catch(console.error);
            qc.invalidateQueries({ queryKey: ['employee', id] });
            qc.invalidateQueries({ queryKey: ['employees'] });
            setSelectedPhoto(null);
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        },
        onError: (e: any) => {
            const msg = e.response?.data?.message || 'Save failed';
            toast.error(Array.isArray(msg) ? msg[0] : msg);
        },
    });

    const set = (k: string, v: any) => setForm((f: any) => ({ ...f, [k]: v }));

    const tabHasError = (tabKey: string) => {
        if (tabKey === 'personal') {
            return ['firstName', 'lastName', 'email', 'mobile', 'gender', 'dob', 'bloodGroup'].some(f => errors[f]);
        }
        if (tabKey === 'employment') {
            return ['status', 'employmentType', 'departmentId', 'designationId', 'reportsToId', 'workLocation', 'joiningDate', 'probationEnd', 'confirmationDate'].some(f => errors[f]);
        }
        if (tabKey === 'address') {
            return ['address', 'city', 'state', 'pincode'].some(f => errors[f]);
        }
        if (tabKey === 'emergency') {
            return form.emergencyContacts?.some((c: any) => c.name || c.phone || c.relation) === false; // Or handle validation differently, here we just return false (no error) for now.
        }
        return false;
    };

    if (isLoading || permsLoading) return (
        <div><Topbar title="Edit Employee" />
            <div className="p-6"><div className="h-64 bg-surface-3 rounded-xl animate-pulse" /></div>
        </div>
    );

    if (isError) {
        return (
            <div>
                <Topbar title="Edit Employee" />
                <div className="p-12 text-center flex flex-col items-center justify-center bg-surface rounded-xl shadow-sm border border-line min-h-[400px]">
                    <div className="w-16 h-16 bg-surface-2 rounded-full flex items-center justify-center mb-4">
                        <User className="w-8 h-8 text-fg-subtle" />
                    </div>
                    <h3 className="text-xl font-semibold text-fg mb-2">Something went wrong</h3>
                    <p className="text-fg-muted max-w-sm">We could not fetch the employee details.</p>
                </div>
            </div>
        );
    }

    if (!hasAccess) {
        return (
            <div>
                <Topbar title="Edit Employee" />
                <div className="p-6"><NoPermission action="edit this employee" /></div>
            </div>
        );
    }

    if (!emp) {
        return (
            <div>
                <Topbar title="Edit Employee" />
                <div className="p-12 text-center flex flex-col items-center justify-center bg-surface rounded-xl shadow-sm border border-line min-h-[400px]">
                    <div className="w-16 h-16 bg-surface-2 rounded-full flex items-center justify-center mb-4">
                        <User className="w-8 h-8 text-fg-subtle" />
                    </div>
                    <h3 className="text-xl font-semibold text-fg mb-2">Employee Not Found</h3>
                    <p className="text-fg-muted max-w-sm">The employee you are looking for does not exist or has been removed.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="bg-surface-2 min-h-screen pb-10">
            <Topbar title="Edit Employee" />

            {/* Top Header Section */}
            <div className="bg-surface border-b border-line">
                <div className='px-4 pt-4'>
                    <Link href={isProfileMode ? '/profile' : `/employees/${id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-fg-2 hover:text-fg px-4 py-2">
                        <ArrowLeft className="w-4 h-4" /> Back to profile
                    </Link>
                </div>
                <div className="px-4 sm:px-8 pt-4 pb-4">
                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0 mb-6">
                        <div className="flex items-center gap-4">
                            <div className="flex flex-col items-center gap-1 shrink-0">
                                <div className="relative group shrink-0">
                                    <div
                                        className="relative w-[62px] h-[62px] rounded-full flex items-center justify-center"
                                        style={{ background: `conic-gradient(${getProfileCompletionHexColor(calculateProfileCompletion(emp))} ${calculateProfileCompletion(emp)}%, var(--surface-3) ${calculateProfileCompletion(emp)}%)` }}
                                    >
                                        <div className="w-14 h-14 rounded-full border-[3px] border-white overflow-hidden bg-surface">
                                            {selectedPhoto ? (
                                                <img src={URL.createObjectURL(selectedPhoto)} alt="Profile" className="w-full h-full object-cover" />
                                            ) : emp?.profilePhoto ? (
                                                <img src={`${emp.profilePhoto}${emp.profilePhoto.includes('?') ? '&' : '?'}t=${Date.now()}`} alt="Profile" className="w-full h-full object-cover" />
                                            ) : (
                                                <img src={`https://ui-avatars.com/api/?name=${emp?.firstName}+${emp?.lastName}&background=E0F2FE&color=0284C7`} alt="Profile" className="w-full h-full object-cover" />
                                            )}
                                        </div>
                                    </div>

                                    <label className="absolute -bottom-1 -right-1 bg-surface p-1 rounded-full border border-line shadow-sm cursor-pointer hover:bg-surface-2 transition-colors z-10 text-brand-600">
                                        {uploadingPhoto ? (
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                        ) : (
                                            <Camera className="w-3.5 h-3.5" />
                                        )}
                                        <Input type="file" className="hidden" accept="image/*" onChange={handlePhotoUpload} disabled={uploadingPhoto} />
                                    </label>
                                </div>
                                <span className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">{calculateProfileCompletion(emp)}%</span>
                            </div>
                            <div>
                                <h1 className="text-xl font-semibold text-fg">
                                    {emp?.firstName} {emp?.lastName}
                                    {emp?.employeeCode && (
                                        <span className="text-fg-muted font-normal ml-2 text-lg">({emp.employeeCode})</span>
                                    )}
                                </h1>
                                <div className="flex items-center gap-3">
                                    <p className="text-sm text-fg-muted">
                                        {emp?.designation?.name || 'Employee'}
                                    </p>
                                    {photoError && (
                                        <span className="flex items-center gap-1 text-xs text-red-500 font-medium bg-red-50 px-2 py-0.5 rounded">
                                            <AlertCircle className="w-3 h-3 shrink-0" />
                                            {photoError}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-3 w-full sm:w-auto mt-2 sm:mt-0">
                            <Button
                                onClick={handleSave}
                                disabled={mutation.isPending}
                                label={mutation.isPending ? 'Saving…' : saved ? '✓ Saved!' : 'Save Changes'}
                                icon={<Save className="w-4 h-4" />}
                                className='text-white sm:w-auto w-full'
                            />
                        </div>
                    </div>

                    {/* Tabs */}
                    <div className="flex items-center gap-6 overflow-x-auto w-full pb-1 border-b border-transparent scrollbar-thin">
                        {TABS.map(t => {
                            const hasErr = tabHasError(t.key);
                            return (
                                <button key={t.key} onClick={() => setTab(t.key)}
                                    className={`shrink-0 pb-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap flex items-center gap-1.5 ${tab === t.key
                                        ? hasErr ? 'border-red-600 text-red-600' : 'border-brand-600 text-brand-600'
                                        : hasErr ? 'border-transparent text-red-500 hover:text-red-700 hover:border-red-300' : 'border-transparent text-fg-muted hover:text-fg hover:border-line-strong'
                                        }`}>
                                    <t.icon className="w-4 h-4 shrink-0" />
                                    <span>{t.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            <div className="p-4 sm:px-8 py-4 sm:py-6">
                {/* Tab content */}
                <div className="bg-surface rounded-lg shadow p-4 sm:p-6 space-y-4 sm:space-y-6 border border-line shadow-xs">

                    {tab === 'personal' && (
                        <>
                            <Section title="Basic Information">
                                <Field label="First Name" required error={errors.firstName}>
                                    <Input value={form.firstName || ''} onChange={e => set('firstName', e.target.value)} className={ic} />
                                </Field>
                                <Field label="Last Name" required error={errors.lastName}>
                                    <Input value={form.lastName || ''} onChange={e => set('lastName', e.target.value)} className={ic} />
                                </Field>
                                <Field label="Work Email" required error={errors.email}>
                                    <Input type="email" value={form.email || ''} onChange={e => set('email', e.target.value)} disabled={!canEditHrFields} className={ic} placeholder="work@company.com" />
                                </Field>
                                <Field label="Personal Email *" error={errors.personalEmail}>
                                    <Input type="email" value={form.personalEmail || ''} onChange={e => set('personalEmail', e.target.value)} required className={ic} placeholder="personal@gmail.com" />
                                </Field>
                                <Field label="Mobile" error={errors.mobile}>
                                    <div className="flex gap-2">
                                        <div className="w-[80px] shrink-0">
                                            <Select
                                                value={form.mobilePrefix || '+91'}
                                                onChange={val => set('mobilePrefix', val)}
                                                options={[
                                                    { value: '+91', label: '+91' },
                                                    { value: '+1', label: '+1' },
                                                ]}
                                            />
                                        </div>
                                        <Input value={form.mobile || ''} onChange={e => set('mobile', e.target.value)} className={ic} placeholder="98765 43210" />
                                    </div>
                                </Field>
                                <Field label="Gender" error={errors.gender}>
                                    <Select
                                        value={form.gender || ''}
                                        onChange={val => set('gender', val)}
                                        placeholder="Select"
                                        options={[
                                            { value: 'MALE', label: 'Male' },
                                            { value: 'FEMALE', label: 'Female' },
                                            { value: 'OTHER', label: 'Other' }
                                        ]}
                                    />
                                </Field>
                                <Field label="Date of Birth" error={errors.dob}>
                                    <Input type="date" value={form.dob || ''} onChange={e => set('dob', e.target.value)} className={ic} />
                                </Field>
                                <Field label="Blood Group" error={errors.bloodGroup}>
                                    <Input value={form.bloodGroup || ''} onChange={e => set('bloodGroup', e.target.value)} className={ic} placeholder="A+, B+, O-, AB+" />
                                </Field>
                                <Field label="Father's Name">
                                    <Input value={form.fathersName || ''} onChange={e => set('fathersName', e.target.value)} className={ic} placeholder="John Sr." />
                                </Field>
                                <Field label="Mother's Name">
                                    <Input value={form.mothersName || ''} onChange={e => set('mothersName', e.target.value)} className={ic} placeholder="Jane Doe" />
                                </Field>
                                <Field label="Marital Status">
                                    <Select value={form.maritalStatus || ''} onChange={(val) => set('maritalStatus', val)} placeholder="Select status" options={[{ value: 'SINGLE', label: 'Single' }, { value: 'MARRIED', label: 'Married' }, { value: 'DIVORCED', label: 'Divorced' }, { value: 'WIDOWED', label: 'Widow' }, { value: 'OTHER', label: 'Other' }]} />
                                </Field>
                                <Field label="Language">
                                    <Input value={form.language || ''} onChange={e => set('language', e.target.value)} className={ic} placeholder="English, Hindi" />
                                </Field>
                            </Section>

                            <Section title="Current Address">
                                <div className="md:col-span-2">
                                    <Field label="Street Address" error={errors.address}>
                                        <Textarea value={form.address || ''} onChange={e => set('address', e.target.value)}
                                            rows={3} className={ic + ' resize-none'} placeholder="House no, Street, Area" />
                                    </Field>
                                </div>
                                <Field label="City" error={errors.city}>
                                    <Input value={form.city || ''} onChange={e => set('city', e.target.value)} className={ic} />
                                </Field>
                                <Field label="State" error={errors.state}>
                                    <Select
                                        value={form.state || ''}
                                        onChange={val => set('state', val)}
                                        options={INDIAN_STATES}
                                        placeholder="Select State"
                                    />
                                </Field>
                                <Field label="Pincode" error={errors.pincode}>
                                    <Input value={form.pincode || ''} onChange={e => set('pincode', e.target.value)} className={ic} placeholder="400001" />
                                </Field>
                            </Section>

                            <div className="flex items-center gap-2 mt-6 mb-6">
                                <Input
                                    type="checkbox"
                                    id="sameAsCurrent"
                                    className="rounded border-line-strong text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
                                    onChange={(e) => {
                                        if (e.target.checked) {
                                            set('permanentAddress', form.address || '');
                                            set('permanentCity', form.city || '');
                                            set('permanentState', form.state || '');
                                            set('permanentPincode', form.pincode || '');
                                        }
                                    }}
                                />
                                <label htmlFor="sameAsCurrent" className="text-sm text-fg-2 cursor-pointer font-medium">
                                    Same as Current Address
                                </label>
                            </div>

                            <Section title="Permanent Address">
                                <div className="md:col-span-2">
                                    <Field label="Street Address" error={errors.permanentAddress}>
                                        <Textarea value={form.permanentAddress || ''} onChange={e => set('permanentAddress', e.target.value)}
                                            rows={3} className={ic + ' resize-none'} placeholder="House no, Street, Area" />
                                    </Field>
                                </div>
                                <Field label="City" error={errors.permanentCity}>
                                    <Input value={form.permanentCity || ''} onChange={e => set('permanentCity', e.target.value)} className={ic} />
                                </Field>
                                <Field label="State" error={errors.permanentState}>
                                    <Select
                                        value={form.permanentState || ''}
                                        onChange={val => set('permanentState', val)}
                                        options={INDIAN_STATES}
                                        placeholder="Select State"
                                    />
                                </Field>
                                <Field label="Pincode" error={errors.permanentPincode}>
                                    <Input value={form.permanentPincode || ''} onChange={e => set('permanentPincode', e.target.value)} className={ic} placeholder="400001" />
                                </Field>
                            </Section>
                        </>
                    )}

                    {tab === 'job' && (
                        <>
                            <Section title="Role & Status">
                                <Field label="Status" error={errors.status}>
                                    <Select
                                        value={form.status || ''}
                                        onChange={val => set('status', val)}
                                        disabled={!canEditHrFields}
                                        options={[
                                            { value: 'ACTIVE', label: 'Active' },
                                            { value: 'INACTIVE', label: 'Inactive' },
                                            { value: 'ON_NOTICE', label: 'On Notice' },
                                            { value: 'TERMINATED', label: 'Terminated' }
                                        ]}
                                    />
                                    <PendingAssetsNote employeeId={id as string} status={form.status} enabled={canEditHrFields} />
                                </Field>
                                <Field label="Employment Type" error={errors.employmentType}>
                                    <Select
                                        value={form.employmentType || ''}
                                        onChange={val => set('employmentType', val)}
                                        disabled={!canEditHrFields}
                                        options={[
                                            { value: 'FULL_TIME', label: 'Full Time' },
                                            { value: 'PART_TIME', label: 'Part Time' },
                                            { value: 'CONTRACT', label: 'Contract' },
                                            { value: 'INTERN', label: 'Intern' }
                                        ]}
                                    />
                                </Field>
                                <Field label="Department" error={errors.departmentId}>
                                    <Select
                                        value={form.departmentId || ''}
                                        onChange={val => set('departmentId', val)}
                                        disabled={!canEditHrFields}
                                        placeholder="Select department"
                                        options={(depts || []).map((d: any) => ({ value: d.id, label: d.name }))}
                                    />
                                </Field>
                                <Field label="Designation" error={errors.designationId}>
                                    <Select
                                        value={form.designationId || ''}
                                        onChange={val => set('designationId', val)}
                                        disabled={!canEditHrFields}
                                        placeholder="Select designation"
                                        options={(desigs || []).map((d: any) => ({ value: d.id, label: d.name }))}
                                    />
                                </Field>
                                <Field label="Reporting Manager" error={errors.reportsToId}>
                                    <Select
                                        value={form.reportsToId || ''}
                                        onChange={val => set('reportsToId', val)}
                                        disabled={!canEditHrFields}
                                        placeholder="No manager"
                                        options={(managers || [])
                                            .filter((m: any) => {
                                                if (m.id === id) return false;
                                                const sysRole = m.user?.role;
                                                const isSysManager = ['ORG_ADMIN', 'HR_MANAGER', 'REPORTING_MANAGER'].includes(sysRole);
                                                const isCustomManager = (m.user?.customRoles || []).some((cr: any) =>
                                                    cr.customRole?.name?.toLowerCase().includes('manager') ||
                                                    cr.customRole?.permissions?.includes('employees:write')
                                                );
                                                return isSysManager || isCustomManager;
                                            })
                                            .map((m: any) => ({ value: m.id, label: `${m.firstName} ${m.lastName}` }))}
                                    />
                                </Field>
                                <Field label="Work Location" error={errors.workLocation}>
                                    <Input value={form.workLocation || ''} onChange={e => set('workLocation', e.target.value)} disabled={!canEditHrFields} className={ic} placeholder="Mumbai, Delhi, Remote…" />
                                </Field>
                            </Section>
                            <Section title="Important Dates">
                                <Field label="Joining Date" required error={errors.joiningDate}>
                                    <Input type="date" value={form.joiningDate || ''} onChange={e => set('joiningDate', e.target.value)} disabled={!canEditHrFields} className={ic} />
                                </Field>
                                <Field label="Probation End Date" error={errors.probationEnd}>
                                    <Input type="date" value={form.probationEnd || ''} onChange={e => set('probationEnd', e.target.value)} disabled={!canEditHrFields} className={ic} />
                                </Field>
                                <Field label="Confirmation Date" error={errors.confirmationDate}>
                                    <Input type="date" value={form.confirmationDate || ''} onChange={e => set('confirmationDate', e.target.value)} disabled={!canEditHrFields} className={ic} />
                                </Field>
                                <Field label="Notice Period Start">
                                    <Input type="date" value={form.noticePeriodStartDate || ''} onChange={e => set('noticePeriodStartDate', e.target.value)} disabled={!canEditHrFields} className={ic} />
                                </Field>
                                <Field label="Notice Period End">
                                    <Input type="date" value={form.noticePeriodEndDate || ''} onChange={e => set('noticePeriodEndDate', e.target.value)} disabled={!canEditHrFields} className={ic} />
                                </Field>
                                <Field label="Off Boarding Date">
                                    <Input type="date" value={form.exitDate || ''} onChange={e => set('exitDate', e.target.value)} disabled={!canEditHrFields} className={ic} />
                                </Field>
                            </Section>
                        </>
                    )}

                    {tab === 'job_history' && (
                        <div className="bg-surface rounded-xl border border-line p-6 md:p-8 animate-fade-in">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-lg font-semibold text-fg">Job History</h3>
                                {hasAccess && (
                                    <Button
                                        onClick={() => {
                                            const evt = new CustomEvent('open-job-change-modal', { detail: emp });
                                            window.dispatchEvent(evt);
                                        }}
                                        label="Log Job Change"
                                        icon={<Briefcase className="w-4 h-4" />}
                                        className="text-white"
                                    />
                                )}
                            </div>

                            <div className="relative border-l-2 border-line ml-3 md:ml-4 space-y-8">
                                {emp.assignments?.length ? emp.assignments.map((assignment: any) => (
                                    <div key={assignment.id} className="relative pl-6 md:pl-8 group">
                                        <div className="absolute -left-[9px] top-1.5 w-4 h-4 rounded-full border-2 border-white bg-brand-500 shadow-sm" />

                                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-2 mb-2">
                                            <div>
                                                <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-surface-3 text-fg-2 mr-2 uppercase tracking-wide">
                                                    {assignment.reason?.replace(/_/g, ' ')}
                                                </span>
                                                <h4 className="text-sm md:text-base font-semibold text-fg inline-block">
                                                    {assignment.designation?.name || 'Employee'}
                                                </h4>
                                            </div>
                                            <div className="text-xs text-fg-muted font-medium md:text-right shrink-0">
                                                {formatDate(assignment.effectiveFrom)}
                                                {assignment.effectiveTo ? ` — ${formatDate(assignment.effectiveTo)}` : ' — Present'}
                                            </div>
                                        </div>

                                        <div className="text-sm text-fg-2 grid grid-cols-1 md:grid-cols-2 gap-y-2 mt-3">
                                            {assignment.department && <div><span className="text-fg-subtle text-xs">Department:</span> {assignment.department.name}</div>}
                                            {assignment.level && <div><span className="text-fg-subtle text-xs">Level:</span> {assignment.level.code} - {assignment.level.name}</div>}
                                            {assignment.reportsTo && <div><span className="text-fg-subtle text-xs">Reports to:</span> {assignment.reportsTo.firstName} {assignment.reportsTo.lastName}</div>}
                                            {assignment.employmentType && <div><span className="text-fg-subtle text-xs">Type:</span> {assignment.employmentType}</div>}
                                        </div>
                                        {assignment.notes && (
                                            <div className="mt-3 text-sm text-fg-muted bg-surface-2 p-3 rounded-lg border border-line">
                                                {assignment.notes}
                                            </div>
                                        )}
                                    </div>
                                )) : (
                                    <div className="text-sm text-fg-muted pl-6">No historical job assignments recorded.</div>
                                )}
                            </div>
                        </div>
                    )}

                    {tab === 'skills' && (
                        <>
                            <Section title="Experience & Education">
                                <Field label="Highest Education">
                                    <Select
                                        value={form.highestEducation || ''}
                                        onChange={(val) => set('highestEducation', val)}
                                        placeholder="Select education level"
                                        options={[
                                            { value: 'High School', label: 'High School' },
                                            { value: 'Diploma', label: 'Diploma' },
                                            { value: "Bachelor's", label: "Bachelor's" },
                                            { value: "Master's", label: "Master's" },
                                            { value: 'PhD', label: 'PhD' },
                                            { value: 'Other', label: 'Other' }
                                        ]}
                                    />
                                </Field>
                                <Field label="Previous College">
                                    <Input value={form.previousCollege || ''} onChange={e => set('previousCollege', e.target.value)} className={ic} placeholder="University Name" />
                                </Field>
                                <Field label="Previous Company Name">
                                    <Input value={form.previousCompanyName || ''} onChange={e => set('previousCompanyName', e.target.value)} className={ic} placeholder="Company name" />
                                </Field>
                                <Field label="Years of Experience">
                                    <Input type="number" step="0.1" value={form.yearsOfExperience || ''} onChange={e => set('yearsOfExperience', e.target.value)} className={ic} placeholder="2.5" />
                                </Field>
                                <Field label="Skills">
                                    <Input value={form.skills || ''} onChange={e => set('skills', e.target.value)} className={ic} placeholder="React, Node.js" />
                                </Field>
                            </Section>
                        </>
                    )}

                    {tab === 'finance' && (
                        <>
                            <Section title="Finance & Statutory">
                                <Field label="Bank Name">
                                    <Input value={form.bankName || ''} onChange={e => set('bankName', e.target.value)} className={ic} placeholder="HDFC Bank" />
                                </Field>
                                <Field label="Account Holder Name">
                                    <Input value={form.bankAccountName || ''} onChange={e => set('bankAccountName', e.target.value)} className={ic} placeholder="John Doe" />
                                </Field>
                                <Field label="Bank Account Number">
                                    <Input value={form.bankAccountNumber || ''} onChange={e => set('bankAccountNumber', e.target.value)} className={ic} placeholder="1234567890" />
                                </Field>
                                <Field label="IFSC Code">
                                    <Input value={form.bankIfsc || ''} onChange={e => set('bankIfsc', e.target.value)} className={ic} placeholder="HDFC0001234" />
                                </Field>
                                <Field label="Bank Branch">
                                    <Input value={form.bankAccountBranch || ''} onChange={e => set('bankAccountBranch', e.target.value)} className={ic} placeholder="Main Branch" />
                                </Field>
                                <Field label="PAN No">
                                    <Input value={form.panNo || ''} onChange={e => set('panNo', e.target.value)} className={ic} placeholder="ABCDE1234F" />
                                </Field>
                                <Field label="Aadhar No">
                                    <Input value={form.aadharNo || ''} onChange={e => set('aadharNo', e.target.value)} className={ic} placeholder="1234 5678 9012" />
                                </Field>
                                <Field label="UAN No">
                                    <Input value={form.uanNo || ''} onChange={e => set('uanNo', e.target.value)} disabled={!canEditHrFields} className={ic} placeholder="100000000000" />
                                </Field>
                                <Field label="Hourly Rate">
                                    <Input type="number" step="0.1" value={form.hourlyRate || ''} onChange={e => set('hourlyRate', e.target.value)} disabled={!canEditHrFields} className={ic} placeholder="25" />
                                </Field>
                            </Section>
                        </>
                    )}

                    {tab === 'documents' && (
                        <div>
                            <p className="text-xs text-fg-muted mb-4">
                                Upload and manage employee documents. Medical certificates attached to sick leave requests are automatically stored here.
                            </p>
                            <EmployeeDocuments employeeId={id as string} canUpload={true} />
                        </div>
                    )}

                    {tab === 'assets' && canEditHrFields && (
                        <EmployeeAssetsTab employeeId={id as string} mode="manage" employeeStatus={form.status} />
                    )}

                    {tab === 'emergency' && (
                        <>
                            <Section title="Emergency Contacts">
                                <div className="md:col-span-2 space-y-4">
                                    {form.emergencyContacts?.map((contact: any, index: number) => (
                                        <div key={index} className={`relative border border-line rounded-md p-4 sm:p-6 bg-surface-2/30 ${index > 0 ? 'pt-10 sm:pt-6' : ''}`}>
                                            {index > 0 && (
                                                <button type="button" onClick={() => {
                                                    const newContacts = [...form.emergencyContacts];
                                                    newContacts.splice(index, 1);
                                                    set('emergencyContacts', newContacts);
                                                }} className="absolute top-2 right-2 sm:top-4 sm:right-4 p-1.5 text-fg-subtle hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                                                <Field label="Contact Name">
                                                    <Input value={contact.name} onChange={e => {
                                                        const newContacts = [...form.emergencyContacts];
                                                        newContacts[index].name = e.target.value;
                                                        set('emergencyContacts', newContacts);
                                                    }} className={ic} placeholder="Full name" />
                                                </Field>
                                                <Field label="Relationship">
                                                    <div className="space-y-2">
                                                        <Select
                                                            value={STANDARD_RELATIONS.includes(contact.relation) ? contact.relation : (contact.relation ? 'Other' : '')}
                                                            onChange={val => {
                                                                const newContacts = [...form.emergencyContacts];
                                                                newContacts[index].relation = val === 'Other' ? 'Other' : val;
                                                                set('emergencyContacts', newContacts);
                                                            }}
                                                            options={[
                                                                ...STANDARD_RELATIONS.map(r => ({ value: r, label: r })),
                                                                { value: 'Other', label: 'Other' }
                                                            ]}
                                                            placeholder="Select relationship"
                                                        />
                                                        {(!STANDARD_RELATIONS.includes(contact.relation) && contact.relation !== '') && (
                                                            <Input
                                                                value={contact.relation === 'Other' ? '' : contact.relation}
                                                                onChange={e => {
                                                                    const newContacts = [...form.emergencyContacts];
                                                                    newContacts[index].relation = e.target.value || 'Other';
                                                                    set('emergencyContacts', newContacts);
                                                                }}
                                                                className={ic}
                                                                placeholder="Please specify"
                                                            />
                                                        )}
                                                    </div>
                                                </Field>
                                                <Field label="Contact Phone">
                                                    <div className="flex gap-2">
                                                        <div className="w-[80px] shrink-0">
                                                            <Select
                                                                value={contact.prefix || '+91'}
                                                                onChange={val => {
                                                                    const newContacts = [...form.emergencyContacts];
                                                                    newContacts[index].prefix = val;
                                                                    set('emergencyContacts', newContacts);
                                                                }}
                                                                options={[
                                                                    { value: '+91', label: '+91' },
                                                                    { value: '+1', label: '+1' },
                                                                ]}
                                                            />
                                                        </div>
                                                        <Input value={contact.phone} onChange={e => {
                                                            const newContacts = [...form.emergencyContacts];
                                                            newContacts[index].phone = e.target.value;
                                                            set('emergencyContacts', newContacts);
                                                        }} className={ic} placeholder="98765 43210" />
                                                    </div>
                                                </Field>
                                            </div>
                                        </div>
                                    ))}
                                    <div>
                                        <button type="button" onClick={() => {
                                            set('emergencyContacts', [...(form.emergencyContacts || []), { name: '', relation: '', phone: '', prefix: '+91' }]);
                                        }} className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-700 bg-brand-50 hover:bg-brand-100 px-4 py-2.5 rounded-md transition-colors">
                                            <Plus className="w-4 h-4" /> Add Another Contact
                                        </button>
                                    </div>
                                </div>
                            </Section>
                        </>
                    )}

                    {tab === 'custom_fields' && (
                        <div>
                            <p className="text-xs text-fg-muted mb-4">
                                Custom fields defined in <Link href="/settings/custom-fields" className="text-brand-600 hover:underline">Settings → Custom Fields</Link>.
                            </p>
                            <CustomFieldsForm resource="Employee" entityId={id as string} ref={customFieldsRef} hideSaveButton={true} />
                        </div>
                    )}

                </div>
            </div>

            <JobChangeModal />
        </div>
    );
}