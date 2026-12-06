'use client';
import { showCredentials, showCredentialsFromResponse } from '@/components/employees/CredentialsDialog';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import { completeChecklistStep } from '@/lib/checklist';
import {
    ArrowLeft, Save, Eye, EyeOff, User, Mail, Phone,
    Calendar, Briefcase, Sparkles, Lock, Building2, Award, Users, Wand2
} from 'lucide-react';
import { toast } from 'sonner';
import CustomFieldsForm from '@/components/ui/CustomFieldsForm';
import Link from 'next/link';
import { formatDate, getAvatarUrl, employmentTypeLabel } from '@/lib/utils';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';

const Field = ({ label, error, children }: any) => (
    <div className="space-y-1.5">
        <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider">{label}</label>
        {children}
        {error && <p className="text-xs text-red-500 font-semibold flex items-center gap-1 mt-1">
            <span className="w-1 h-1 rounded-full bg-red-500" /> {error}
        </p>}
    </div>
);

const inputClass = "w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-gray-400 text-gray-900";
const selectClass = "w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 cursor-pointer transition-all text-gray-900";

const generatePassword = () => {
    const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*";
    let pwd = "";
    for (let i = 0; i < 12; i++) pwd += chars[Math.floor(Math.random() * chars.length)];
    return pwd;
};

// Inline custom fields for new employee form (no entityId yet)
function CustomFieldsInlineForm({ values, onChange }: {
    values: Record<string, any>;
    onChange: (v: Record<string, any>) => void;
}) {
    const { data: fields } = useQuery({
        queryKey: ['custom-fields', 'Employee'],
        queryFn: () => api.get('/custom-fields', { params: { resource: 'Employee' } })
            .then(r => r.data.data || r.data),
        retry: false,
        throwOnError: false,
    });

    if (!fields?.length) return (
        <p className="text-xs text-gray-400">
            No custom fields defined yet.{' '}
            <a href="/settings/custom-fields" className="text-brand-500 hover:underline font-bold">Add fields in Settings</a>.
        </p>
    );

    const set = (key: string, val: any) => onChange({ ...values, [key]: val });

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {fields.map((field: any) => (
                <div key={field.id}>
                    <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                        {field.label}{field.isRequired && <span className="text-red-500 ml-0.5">*</span>}
                    </label>
                    {field.fieldType === 'text' && (
                        <Input type="text" value={values[field.fieldKey] ?? ''} placeholder={field.placeholder}
                            onChange={e => set(field.fieldKey, e.target.value)} className={inputClass} />
                    )}
                    {field.fieldType === 'number' && (
                        <Input type="number" value={values[field.fieldKey] ?? ''} placeholder={field.placeholder}
                            onChange={e => set(field.fieldKey, e.target.value ? Number(e.target.value) : null)} className={inputClass} />
                    )}
                    {field.fieldType === 'date' && (
                        <Input type="date" value={values[field.fieldKey] ?? ''}
                            onChange={e => set(field.fieldKey, e.target.value || null)} className={inputClass} />
                    )}
                    {field.fieldType === 'url' && (
                        <Input type="url" value={values[field.fieldKey] ?? ''} placeholder={field.placeholder || 'https://'}
                            onChange={e => set(field.fieldKey, e.target.value)} className={inputClass} />
                    )}
                    {field.fieldType === 'boolean' && (
                        <div className="flex items-center gap-3 mt-1">
                            <div onClick={() => set(field.fieldKey, !values[field.fieldKey])}
                                className={`w-10 h-5 rounded-full relative transition-colors cursor-pointer ${values[field.fieldKey] ? 'bg-brand-500' : 'bg-gray-300'}`}>
                                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${values[field.fieldKey] ? 'translate-x-5' : 'translate-x-0.5'}`} />
                            </div>
                            <span className="text-sm text-gray-600 font-medium">{values[field.fieldKey] ? 'Yes' : 'No'}</span>
                        </div>
                    )}
                    {field.fieldType === 'dropdown' && (
                        <Select
                            value={values[field.fieldKey] ?? ''}
                            onChange={(val) => set(field.fieldKey, val || null)}
                            placeholder={field.placeholder || 'Select…'}
                            options={(field.options as string[] ?? []).map((o: string) => ({ value: o, label: o }))}
                        />
                    )}
                    {field.fieldType === 'multiselect' && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                            {(field.options as string[] ?? []).map((o: string) => {
                                const sel: string[] = Array.isArray(values[field.fieldKey]) ? values[field.fieldKey] : [];
                                return (
                                    <button key={o} type="button"
                                        onClick={() => set(field.fieldKey, sel.includes(o) ? sel.filter((s: string) => s !== o) : [...sel, o])}
                                        className={`text-xs px-2.5 py-1 rounded-full border font-medium transition-colors ${sel.includes(o) ? 'bg-brand-500 text-white border-brand-500' : 'border-gray-300 text-gray-600 hover:border-brand-300'}`}>
                                        {o}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
}

export default function NewEmployeePage() {
    const { isHR, loading } = useEffectiveRole();
    const router = useRouter();
    const [form, setForm] = useState<any>({
        firstName: '', lastName: '', email: '', personalEmail: '', mobile: '', mobilePrefix: '+91', joiningDate: '', employmentType: 'FULL_TIME', departmentId: '', designationId: '', shiftId: '', gender: '', createAccount: false, sendToPersonalEmail: false,
        fathersName: '', mothersName: '', maritalStatus: '', panNo: '', aadharNo: '', previousCompanyName: '', yearsOfExperience: '', highestEducation: '', previousCollege: '', uanNo: '', hourlyRate: '', skills: '', language: '', noticePeriodStartDate: '', noticePeriodEndDate: '', exitDate: '', bankAccountNumber: '', bankAccountName: '', bankName: '', bankIfsc: '', bankAccountBranch: ''
    });
    const [errors, setErrors] = useState<any>({});
    const [customValues, setCustomValues] = useState<Record<string, any>>({});

    const { data: depts } = useQuery({ queryKey: ['departments'], queryFn: () => api.get('/departments').then(r => r.data.data || r.data) });
    const { data: desigs } = useQuery({ queryKey: ['designations'], queryFn: () => api.get('/designations').then(r => r.data.data || r.data) });
    const { data: shifts } = useQuery({ queryKey: ['shifts'], queryFn: () => api.get('/shifts').then(r => r.data.data || r.data) });

    const mutation = useMutation({
        mutationFn: (data: any) => api.post('/employees', data),
        onSuccess: (res: any) => {
            toast.success('Employee created successfully');
            showCredentialsFromResponse(res, {}, 'New employee login');
            router.push('/employees');
        },
        onError: (err: any) => {
            const msg = err.response?.data?.message || 'Failed to create employee';
            if (Array.isArray(msg)) {
                const errs: any = {};
                msg.forEach((m: string) => { if (m.includes('email')) errs.email = m; });
                setErrors(errs);
                toast.error('Validation error. Please check the fields.');
            } else {
                toast.error(msg);
            }
        },
    });

    if (!loading && !isHR) return (
        <div><Topbar title="New Employee" /><NoPermission action="add employees" /></div>
    );

    const set = (k: string, v: any) => setForm(f => ({ ...f, [k]: v }));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload: any = { ...form, metadata: customValues };
        if (payload.mobile) {
            payload.mobile = `${payload.mobilePrefix} ${payload.mobile.replace(/^(\+\d+\s*)?/, '')}`;
        } else {
            payload.mobile = '';
        }
        delete payload.mobilePrefix;
        if (!payload.departmentId) delete payload.departmentId;
        if (!payload.designationId) delete payload.designationId;
        if (!payload.shiftId) delete payload.shiftId;
        if (!payload.gender) delete payload.gender;
        if (!payload.maritalStatus) delete payload.maritalStatus;
        if (!payload.highestEducation) delete payload.highestEducation;

        if (!payload.createAccount) { delete payload.createAccount; }
        if (payload.yearsOfExperience) payload.yearsOfExperience = Number(payload.yearsOfExperience);
        if (payload.hourlyRate) payload.hourlyRate = Number(payload.hourlyRate);

        const errs: any = {};
        if (payload.panNo?.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/i.test(payload.panNo.trim())) {
            errs.panNo = 'PAN Number must be 10 characters (e.g. ABCDE1234F)';
        }
        if (payload.aadharNo?.trim() && !/^\d{12}$/.test(payload.aadharNo.trim())) {
            errs.aadharNo = 'Aadhar Number must be exactly 12 digits';
        }
        if (payload.uanNo?.trim() && !/^\d{12}$/.test(payload.uanNo.trim())) {
            errs.uanNo = 'UAN Number must be exactly 12 digits';
        }
        if (Object.keys(errs).length > 0) {
            toast.error(Object.values(errs)[0] as string);
            setErrors(errs);
            return;
        }

        mutation.mutate(payload);
    };

    const selectedDeptName = depts?.find((d: any) => d.id === form.departmentId)?.name;
    const selectedDesigName = desigs?.find((d: any) => d.id === form.designationId)?.name;

    return (
        <div>
            <Topbar title="Add Employee" />
            <div className="p-6 max-w-6xl mx-auto">
                <Link href="/employees" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700 mb-6 transition-colors group font-semibold">
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" /> Back to employees
                </Link>

                <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">

                    {/* Form Fields (Left Column) */}
                    <div className="lg:col-span-2 space-y-6">

                        {/* Personal Information */}
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm hover:shadow-md transition-shadow duration-300">
                            <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                                    <User className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-gray-900">Personal Information</h2>
                                    <p className="text-[11px] text-gray-400">Primary contact and identity details</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Field label="First Name *" error={errors.firstName}>
                                    <Input value={form.firstName} onChange={e => set('firstName', e.target.value)} required className={inputClass} placeholder="John" />
                                </Field>
                                <Field label="Last Name *">
                                    <Input value={form.lastName} onChange={e => set('lastName', e.target.value)} required className={inputClass} placeholder="Doe" />
                                </Field>
                                <Field label="Work Email *" error={errors.email}>
                                    <Input type="email" value={form.email} onChange={e => set('email', e.target.value)} required className={inputClass} placeholder="john.doe@company.com" autoComplete="new-email" />
                                </Field>
                                <Field label="Personal Email *" error={errors.personalEmail}>
                                    <Input type="email" value={form.personalEmail} onChange={e => set('personalEmail', e.target.value)} required className={inputClass} placeholder="john.doe@gmail.com" />
                                </Field>
                                <Field label="Mobile">
                                    <div className="flex gap-2">
                                        <div className="w-[110px]">
                                            <Select
                                                value={form.mobilePrefix}
                                                onChange={(val) => set('mobilePrefix', val)}
                                                options={[
                                                    { value: '+91', label: '+91' },
                                                    { value: '+1', label: '+1' },
                                                ]}
                                            />
                                        </div>
                                        <Input
                                            value={form.mobile}
                                            onChange={e => set('mobile', e.target.value)}
                                            className={inputClass}
                                            placeholder="9876543210"
                                        />
                                    </div>
                                </Field>
                                <Field label="Gender">
                                    <Select
                                        value={form.gender || ''}
                                        onChange={(val) => set('gender', val)}
                                        placeholder="Select gender"
                                        options={[
                                            { value: 'MALE', label: 'Male' },
                                            { value: 'FEMALE', label: 'Female' },
                                            { value: 'OTHER', label: 'Other' },
                                        ]}
                                    />
                                </Field>
                                <Field label="Father's Name">
                                    <Input value={form.fathersName} onChange={e => set('fathersName', e.target.value)} className={inputClass} placeholder="John Sr." />
                                </Field>
                                <Field label="Mother's Name">
                                    <Input value={form.mothersName} onChange={e => set('mothersName', e.target.value)} className={inputClass} placeholder="Jane Doe" />
                                </Field>
                                <Field label="Marital Status">
                                    <Select value={form.maritalStatus || ''} onChange={(val) => set('maritalStatus', val)} placeholder="Select status" options={[{ value: 'SINGLE', label: 'Single' }, { value: 'MARRIED', label: 'Married' }, { value: 'DIVORCED', label: 'Divorced' }, { value: 'WIDOWED', label: 'Widow' }, { value: 'OTHER', label: 'Other' }]} />
                                </Field>
                                <Field label="Language">
                                    <Input value={form.language} onChange={e => set('language', e.target.value)} className={inputClass} placeholder="English, Hindi" />
                                </Field>
                            </div>
                            
                            <div className="md:col-span-2 mt-4 space-y-4">
                                <h4 className="text-sm font-medium text-gray-700">Permanent Address</h4>
                            </div>
                        </div>

                        {/* Experience & Education */}
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm hover:shadow-md transition-shadow duration-300">
                            <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                                    <Sparkles className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-gray-900">Experience & Education</h2>
                                    <p className="text-[11px] text-gray-400">Past experience and education</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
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
                                    <Input value={form.previousCollege} onChange={e => set('previousCollege', e.target.value)} className={inputClass} placeholder="University Name" />
                                </Field>
                                <Field label="Previous Company Name">
                                    <Input value={form.previousCompanyName} onChange={e => set('previousCompanyName', e.target.value)} className={inputClass} placeholder="Acme Corp" />
                                </Field>
                                <Field label="Years of Experience">
                                    <Input type="number" step="0.1" value={form.yearsOfExperience} onChange={e => set('yearsOfExperience', e.target.value)} className={inputClass} placeholder="2.5" />
                                </Field>
                                <Field label="Skills">
                                    <Input value={form.skills} onChange={e => set('skills', e.target.value)} className={inputClass} placeholder="React, Node.js" />
                                </Field>
                            </div>
                        </div>

                        {/* Employment Details */}
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm hover:shadow-md transition-shadow duration-300">
                            <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                                    <Briefcase className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-gray-900">Employment Details</h2>
                                    <p className="text-[11px] text-gray-400">Role, department, and contract type</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Field label="Joining Date *">
                                    <Input type="date" value={form.joiningDate} onChange={e => set('joiningDate', e.target.value)} required className={inputClass} />
                                </Field>
                                <Field label="Employment Type *">
                                    <Select
                                        value={form.employmentType || ''}
                                        onChange={(val) => set('employmentType', val)}
                                        options={[
                                            { value: 'FULL_TIME', label: 'Full Time' },
                                            { value: 'PART_TIME', label: 'Part Time' },
                                            { value: 'CONTRACT', label: 'Contract' },
                                            { value: 'INTERN', label: 'Intern' },
                                        ]}
                                    />
                                </Field>
                                <Field label="Department">
                                    <Select
                                        value={form.departmentId || ''}
                                        onChange={(val) => {
                                            set('departmentId', val);
                                            set('designationId', '');
                                        }}
                                        placeholder="Select department"
                                        options={(depts || []).map((d: any) => ({ value: d.id, label: d.name }))}
                                    />
                                </Field>
                                <Field label="Designation">
                                    <Select
                                        value={form.designationId || ''}
                                        onChange={(val) => set('designationId', val)}
                                        placeholder="Select designation"
                                        options={(desigs || [])
                                            .filter((d: any) => !form.departmentId || d.departments?.some((dept: any) => dept.departmentId === form.departmentId))
                                            .map((d: any) => ({ value: d.id, label: d.name }))}
                                    />
                                </Field>
                                <Field label="Shift">
                                    <Select
                                        value={form.shiftId || ''}
                                        onChange={(val) => set('shiftId', val)}
                                        placeholder="Select shift"
                                        options={(shifts || []).map((s: any) => ({ value: s.id, label: `${s.name} (${s.startTime} - ${s.endTime})` }))}
                                    />
                                </Field>
                                <Field label="Notice Period Start">
                                    <Input type="date" value={form.noticePeriodStartDate} onChange={e => set('noticePeriodStartDate', e.target.value)} className={inputClass} />
                                </Field>
                                <Field label="Notice Period End">
                                    <Input type="date" value={form.noticePeriodEndDate} onChange={e => set('noticePeriodEndDate', e.target.value)} className={inputClass} />
                                </Field>
                                <Field label="Off Boarding Date">
                                    <Input type="date" value={form.exitDate} onChange={e => set('exitDate', e.target.value)} className={inputClass} />
                                </Field>


                            </div>
                        </div>

                        {/* Finance & Statutory */}
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm hover:shadow-md transition-shadow duration-300">
                            <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                                    <Building2 className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-gray-900">Finance & Statutory</h2>
                                    <p className="text-[11px] text-gray-400">Bank and statutory details</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <Field label="Bank Name">
                                    <Input value={form.bankName} onChange={e => set('bankName', e.target.value)} className={inputClass} placeholder="HDFC Bank" />
                                </Field>
                                <Field label="Account Holder Name">
                                    <Input value={form.bankAccountName} onChange={e => set('bankAccountName', e.target.value)} className={inputClass} placeholder="John Doe" />
                                </Field>
                                <Field label="Bank Account Number">
                                    <Input value={form.bankAccountNumber} onChange={e => set('bankAccountNumber', e.target.value)} className={inputClass} placeholder="1234567890" />
                                </Field>
                                <Field label="IFSC Code">
                                    <Input value={form.bankIfsc} onChange={e => set('bankIfsc', e.target.value)} className={inputClass} placeholder="HDFC0001234" />
                                </Field>
                                <Field label="Bank Branch">
                                    <Input value={form.bankAccountBranch} onChange={e => set('bankAccountBranch', e.target.value)} className={inputClass} placeholder="Main Branch" />
                                </Field>
                                <Field label="PAN No">
                                    <Input value={form.panNo} onChange={e => set('panNo', e.target.value)} className={inputClass} placeholder="ABCDE1234F" />
                                </Field>
                                <Field label="Aadhar No">
                                    <Input value={form.aadharNo} onChange={e => set('aadharNo', e.target.value)} className={inputClass} placeholder="1234 5678 9012" />
                                </Field>
                                <Field label="UAN No">
                                    <Input value={form.uanNo} onChange={e => set('uanNo', e.target.value)} className={inputClass} placeholder="100000000000" />
                                </Field>
                                <Field label="Hourly Rate">
                                    <Input type="number" step="0.1" value={form.hourlyRate} onChange={e => set('hourlyRate', e.target.value)} className={inputClass} placeholder="25" />
                                </Field>
                            </div>
                        </div>

                        {/* Custom Fields */}
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm hover:shadow-md transition-shadow duration-300">
                            <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                                    <Sparkles className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-gray-900">Custom Fields</h2>
                                    <p className="text-[11px] text-gray-400">Additional organization-specific details</p>
                                </div>
                            </div>
                            <CustomFieldsInlineForm
                                values={customValues}
                                onChange={setCustomValues}
                            />
                        </div>

                        {/* Login Account */}
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm hover:shadow-md transition-shadow duration-300">
                            <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                                    <Lock className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-gray-900">Login Account</h2>
                                    <p className="text-[11px] text-gray-400">Configure portal login access</p>
                                </div>
                            </div>

                            <div className="bg-brand-50/50 rounded-xl p-4 border border-brand-100/50">
                                <label className="flex items-start gap-3 cursor-pointer group">
                                    <div className="relative flex items-center pt-0.5">
                                        <Input
                                            type="checkbox"
                                            checked={form.createAccount}
                                            onChange={e => set('createAccount', e.target.checked)}
                                            className="w-4 h-4 text-brand-600 border-gray-300 rounded focus:ring-brand-500 cursor-pointer"
                                        />
                                    </div>
                                    <div>
                                        <span className="text-sm font-semibold text-brand-900 block mb-0.5 group-hover:text-brand-700 transition-colors">Create User Account</span>
                                        <span className="text-xs text-brand-600/80">A secure random password will be generated and shown to you once (and emailed too, if email is set up). The employee sets their own password at first sign-in.</span>
                                    </div>
                                </label>

                                {form.createAccount && (
                                    <label className="flex items-start gap-3 cursor-pointer group mt-4 pl-7">
                                        <div className="relative flex items-center pt-0.5">
                                            <Input
                                                type="checkbox"
                                                checked={form.sendToPersonalEmail}
                                                onChange={e => set('sendToPersonalEmail', e.target.checked)}
                                                className="w-4 h-4 text-brand-600 border-gray-300 rounded focus:ring-brand-500 cursor-pointer"
                                            />
                                        </div>
                                        <div>
                                            <span className="text-sm font-semibold text-brand-900 block mb-0.5 group-hover:text-brand-700 transition-colors">Send credentials to Personal Email</span>
                                        </div>
                                    </label>
                                )}
                            </div>
                        </div>

                        {/* Submit Bar */}
                        {mutation.error && (
                            <div className="p-4 bg-rose-50 border border-rose-100 rounded-2xl text-xs text-rose-600 font-semibold flex items-center gap-2">
                                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0" />
                                {(mutation.error as any).response?.data?.message || 'Failed to create employee'}
                            </div>
                        )}

                        <div className="flex items-center gap-3 pt-2">
                            <button
                                type="submit"
                                disabled={mutation.isPending}
                                className="flex items-center justify-center gap-2 bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 text-white text-sm font-extrabold px-6 py-3 rounded-2xl shadow-sm hover:shadow-md transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                            >
                                {mutation.isPending ? (
                                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                ) : (
                                    <Save className="w-4 h-4" />
                                )}
                                Save Employee
                            </button>
                            <Link href="/employees" className="text-sm font-bold text-gray-500 hover:text-gray-700 px-5 py-3 rounded-2xl hover:bg-gray-50 transition-colors">
                                Cancel
                            </Link>
                        </div>
                    </div>

                    {/* Sticky Live Preview (Right Column) */}
                    <div className="lg:col-span-1 sticky top-6">
                        <div className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm overflow-hidden relative">
                            {/* Decorative Glow */}
                            <div className="absolute -right-16 -top-16 w-48 h-48 bg-brand-50 rounded-full blur-3xl opacity-55 pointer-events-none" />

                            <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-400 mb-6 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-brand-500 animate-pulse" /> Live Profile Preview
                            </h3>

                            <div className="flex flex-col items-center text-center relative z-10">
                                <div className="w-20 h-20 rounded-full bg-gradient-to-tr from-brand-500 to-indigo-500 flex items-center justify-center text-white text-2xl font-black shadow-md mb-4 ring-4 ring-brand-50">
                                    {form.firstName || form.lastName ? (
                                        `${form.firstName.charAt(0)}${form.lastName.charAt(0)}`.toUpperCase()
                                    ) : (
                                        <User className="w-8 h-8 opacity-75" />
                                    )}
                                </div>

                                <h4 className="text-base font-bold text-gray-900 truncate max-w-full leading-tight">
                                    {form.firstName || form.lastName ? `${form.firstName} ${form.lastName}` : 'New Employee'}
                                </h4>
                                <p className="text-xs text-brand-600 font-semibold mt-1 truncate max-w-full">
                                    {selectedDesigName || 'Designation not selected'}
                                </p>

                                <div className="mt-4 flex flex-wrap gap-1.5 justify-center">
                                    <span className="text-[9px] font-black px-2.5 py-1 rounded-full bg-brand-50 text-brand-700 border border-brand-100 uppercase tracking-wider">
                                        {employmentTypeLabel[form.employmentType as keyof typeof employmentTypeLabel] || 'Full Time'}
                                    </span>
                                    {selectedDeptName && (
                                        <span className="text-[9px] font-black px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100 uppercase tracking-wider">
                                            {selectedDeptName}
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="border-t border-gray-100 my-6" />

                            <div className="space-y-3.5 text-xs text-gray-500">
                                <div className="flex items-center gap-2.5">
                                    <Mail className="w-4 h-4 text-gray-400 shrink-0" />
                                    <span className="truncate">{form.email || 'work.email@company.com'}</span>
                                </div>
                                <div className="flex items-center gap-2.5">
                                    <Phone className="w-4 h-4 text-gray-400 shrink-0" />
                                    <span className="truncate">{form.mobile || 'Contact number not set'}</span>
                                </div>
                                <div className="flex items-center gap-2.5">
                                    <Calendar className="w-4 h-4 text-gray-400 shrink-0" />
                                    <span>Joined: {form.joiningDate ? formatDate(form.joiningDate) : 'Not set'}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                </form>
            </div>
        </div>
    );
}
