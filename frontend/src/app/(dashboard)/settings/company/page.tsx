'use client';
import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { completeChecklistStep } from '@/lib/checklist';
import { Save, Building2, FileText, CreditCard, MapPin, Check, Hash } from 'lucide-react';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';

const ic = " bg-surface";

function Section({ title, icon: Icon, children }: any) {
  return (
    <div className="bg-surface rounded-lg border border-line">
      <div className="px-5 py-3 border-b border-line bg-surface-2 flex items-center gap-2 rounded-t-lg">
        <Icon className="w-4 h-4 text-fg-muted" />
        <p className="text-xs font-semibold text-fg-2 uppercase tracking-wide">{title}</p>
      </div>
      <div className="p-5">{children}</div>
    </div>
  );
}

function Field({ label, required, hint, children }: any) {
  return (
    <div>
      <label className="block text-xs font-medium text-fg-2 mb-1.5">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {hint && <p className="text-[10px] text-fg-subtle mt-1">{hint}</p>}
    </div>
  );
}

export default function CompanyProfilePage() {
  const { isHR, loading: roleLoading } = useEffectiveRole();
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({
    name: '', logoUrl: '', industry: '', address: '', city: '', state: '',
    pincode: '', country: 'India', phone: '', email: '', website: '',
    cinNumber: '', gstNumber: '', panNumber: '', epfNumber: '', esiNumber: '',
  });

  const { data: org, isLoading } = useQuery({
    queryKey: ['my-org'],
    queryFn: () => api.get('/organizations/current').then(r => r.data.data || r.data),
  });

  useEffect(() => {
    if (org) setForm({
      name: org.name || '',
      logoUrl: org.logoUrl || '',
      industry: org.industry || '',
      address: org.address || '',
      city: org.city || '',
      state: org.state || '',
      pincode: org.pincode || '',
      country: org.country || 'India',
      phone: org.phone || '',
      email: org.email || '',
      website: org.website || '',
      cinNumber: org.cinNumber || '',
      gstNumber: org.gstNumber || '',
      panNumber: org.panNumber || '',
      epfNumber: org.epfNumber || '',
      esiNumber: org.esiNumber || '',
    });
  }, [org]);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const mutation = useMutation({
    mutationFn: () => api.patch('/organizations/current', form),
    onSuccess: () => {
      completeChecklistStep('company_profile');
      qc.invalidateQueries({ queryKey: ['my-org'] });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    },
  });

  if (!roleLoading && !isHR) return (
    <div>
      <Topbar title="Company Profile" breadcrumb={['Settings']} />
      <NoPermission action="edit company profile" />
    </div>
  );

  if (isLoading) return (
    <div className="p-5 space-y-4">
      {[...Array(3)].map((_, i) => <div key={i} className="h-48 bg-surface-3 rounded-xl animate-pulse" />)}
    </div>
  );

  return (
    <div>
      <Topbar title="Company Profile" breadcrumb={['Settings']} />
      <div className="px-5 py-4 space-y-5 max-w-4xl mx-auto">

        <Section title="Company Information" icon={Building2}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="col-span-1 sm:col-span-2">
              <Field label="Company Name" required>
                <Input value={form.name} onChange={e => set('name', e.target.value)} className={ic} placeholder="Acme Corporation" />
              </Field>
            </div>
            <Field label="Industry">
              <Select
                value={form.industry}
                onChange={val => set('industry', val)}
                placeholder="Select industry"
                options={['Technology', 'Finance', 'Healthcare', 'Education', 'Manufacturing', 'Retail', 'Logistics', 'Consulting', 'Other'].map(i => ({ value: i, label: i }))}
              />
            </Field>
            <Field label="Logo URL" hint="Direct https link to a PNG or JPEG — shown on payslips and learning certificates">
              <div className="flex gap-2">
                <Input value={form.logoUrl} onChange={e => set('logoUrl', e.target.value)}
                  className={`${ic} flex-1`} placeholder="https://company.com/logo.png" />
                {form.logoUrl && (
                  <img src={form.logoUrl} alt="Preview"
                    className="w-9 h-9 rounded-lg object-contain border border-line bg-surface-2 shrink-0"
                    onError={(e: any) => { e.target.style.display = 'none'; }} />
                )}
              </div>
            </Field>
          </div>
        </Section>

        <Section title="Address & Contact" icon={MapPin}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="col-span-1 sm:col-span-2">
              <Field label="Registered Address">
                <Input value={form.address} onChange={e => set('address', e.target.value)} className={ic} placeholder="123, Business Park, Sector 5" />
              </Field>
            </div>
            {[
              { key: 'city', label: 'City', ph: 'Bengaluru' },
              { key: 'state', label: 'State', ph: 'Karnataka' },
              { key: 'pincode', label: 'Pincode', ph: '560001' },
              { key: 'country', label: 'Country', ph: 'India' },
              { key: 'phone', label: 'Phone', ph: '+91 80 1234 5678' },
              { key: 'email', label: 'Email', ph: 'hr@company.com' },
              { key: 'website', label: 'Website', ph: 'https://company.com' },
            ].map(({ key, label, ph }) => (
              <Field key={key} label={label}>
                <Input value={form[key] || ''} onChange={e => set(key, e.target.value)} className={ic} placeholder={ph} />
              </Field>
            ))}
          </div>
        </Section>

        <Section title="Statutory & Compliance Numbers" icon={FileText}>
          <p className="text-xs text-fg-muted mb-4">These numbers appear on payslips and compliance filings.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { key: 'cinNumber', label: 'CIN Number', ph: 'U12345KA2020PTC123456', hint: 'Corporate Identification Number' },
              { key: 'panNumber', label: 'Company PAN', ph: 'AAAPL1234C' },
              { key: 'gstNumber', label: 'GST Number', ph: '29AAAPL1234C1Z5' },
              { key: 'epfNumber', label: 'EPFO Registration', ph: 'KN/BN/12345', hint: 'Employer PF registration number' },
              { key: 'esiNumber', label: 'ESI Registration', ph: '52-00-123456-000-0001' },
            ].map(({ key, label, ph, hint }) => (
              <Field key={key} label={label} hint={hint}>
                <Input value={form[key] || ''} onChange={e => set(key, e.target.value.toUpperCase())}
                  className={`${ic} font-mono tracking-wide`} placeholder={ph} />
              </Field>
            ))}
          </div>
        </Section>

        <EmployeeCodeSection />

        {/* Payslip preview */}
        <Section title="Payslip Header Preview" icon={CreditCard}>
          <div className="bg-stone-900 rounded-xl p-5 mb-3">
            <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
              <div className="flex items-start gap-4 w-full sm:w-auto min-w-0">
                {form.logoUrl ? (
                  <img src={form.logoUrl} alt="Logo"
                    className="w-12 h-12 rounded-lg object-contain bg-surface p-1 shrink-0"
                    onError={(e: any) => { e.target.style.display = 'none'; }} />
                ) : (
                  <div className="w-12 h-12 bg-brand-600 rounded-lg flex items-center justify-center shrink-0">
                    <span className="text-white font-semibold text-xl">{(form.name || 'C').charAt(0)}</span>
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-white font-semibold text-lg leading-tight truncate">{form.name || 'Company Name'}</p>
                  <p className="text-fg-subtle text-xs mt-0.5 truncate">
                    {[form.address, form.city, form.state, form.pincode].filter(Boolean).join(', ') || 'Registered Address'}
                  </p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
                    {form.cinNumber && <span className="text-fg-subtle text-[10px]">CIN: {form.cinNumber}</span>}
                    {form.panNumber && <span className="text-fg-subtle text-[10px]">PAN: {form.panNumber}</span>}
                    {form.gstNumber && <span className="text-fg-subtle text-[10px]">GST: {form.gstNumber}</span>}
                  </div>
                </div>
              </div>
              <div className="text-left sm:text-right shrink-0 w-full sm:w-auto flex flex-row sm:flex-col justify-between items-center sm:items-end border-t border-stone-800 sm:border-0 pt-3 sm:pt-0">
                <p className="text-fg-subtle text-sm font-semibold">PAYSLIP</p>
                <div className="flex items-center sm:items-end gap-2 mt-0 sm:mt-0.5">
                  <p className="text-fg-subtle text-xs">June 2026</p>
                  <span className="text-[10px] bg-emerald-900 text-emerald-300 px-2 py-0.5 rounded-full">Paid</span>
                </div>
              </div>
            </div>
          </div>
          <p className="text-xs text-fg-subtle">Live preview of your payslip header. Updates as you type.</p>
        </Section>

        {/* Save */}
        <div className="flex items-center gap-3 pb-4">
          <button onClick={() => mutation.mutate()} disabled={mutation.isPending}
            className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-60 text-white text-sm font-medium px-5 py-2.5 rounded-lg transition-colors">
            {saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {mutation.isPending ? 'Saving…' : saved ? 'Saved!' : 'Save Changes'}
          </button>
          {saved && <span className="text-xs text-emerald-600 font-medium flex items-center gap-1"><Check className="w-3.5 h-3.5" />Changes saved</span>}
          {mutation.isError && <span className="text-xs text-red-600">{(mutation.error as any)?.response?.data?.message || 'Save failed'}</span>}
        </div>
      </div>
    </div>
  );
}

/** Prefix for new employee codes (company setting, saved on its own). Existing codes never change. */
function EmployeeCodeSection() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['org-settings'],
    queryFn: () => api.get('/organizations/current/settings').then(r => r.data.data || r.data),
  });
  const [prefix, setPrefix] = useState<string | null>(null);
  const current: string = data?.settings?.employeeCodePrefix ?? 'IB_';
  const value = prefix ?? current;
  const valid = /^[A-Za-z0-9_-]{0,10}$/.test(value.trim());
  const save = useMutation({
    mutationFn: () => api.patch('/organizations/current/settings', { employeeCodePrefix: value.trim() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['org-settings'] }); setPrefix(null); },
  });
  const example = `${value.trim().toUpperCase()}PK${String(new Date().getMonth() + 1).padStart(2, '0')}${new Date().getFullYear()}001`;
  return (
    <Section title="Employee Codes" icon={Hash}>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-48">
          <Field label="Code prefix" hint="Letters, digits, _ or -, up to 10">
            <Input value={value} maxLength={10} aria-label="Employee code prefix" onChange={(e: any) => setPrefix(e.target.value)} className={ic} />
          </Field>
        </div>
        <button onClick={() => save.mutate()} disabled={!valid || save.isPending || value.trim().toUpperCase() === current}
          className="flex items-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg mb-5">
          <Save className="w-4 h-4" /> {save.isPending ? 'Saving…' : 'Save prefix'}
        </button>
      </div>
      <p className="text-xs text-fg-muted">
        New employees get codes like <span className="font-mono">{example}</span> (prefix, type, location, joining month and year, number).
        Existing codes are not changed. A code given in an import file is used as it is.
      </p>
      {save.isError && <p className="text-xs text-red-600 mt-1">{(save.error as any)?.response?.data?.message || 'Save failed'}</p>}
      {save.isSuccess && prefix === null && <p className="text-xs text-emerald-600 mt-1">Prefix saved.</p>}
    </Section>
  );
}
