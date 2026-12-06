'use client';
import { useState, useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { Building2, X, Lock, User, CheckCircle2, AlertCircle, Loader2, Eye, EyeOff } from 'lucide-react';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';
import { toast } from 'sonner';

const inputClass = "w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-gray-400 text-gray-900";
const selectClass = "w-full px-3.5 py-2.5 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 cursor-pointer transition-all text-gray-900";

const labelClass = "block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5";

function Field({ label, error, required, children }: { label: string; error?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className={labelClass}>
        {label} {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error && <p className="text-xs text-red-500 font-semibold flex items-center gap-1 mt-1">
        <span className="w-1 h-1 rounded-full bg-red-500" /> {error}
      </p>}
    </div>
  );
}

function slugify(str: string) {
  return str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const INDUSTRIES = [
  'Technology', 'Finance', 'Healthcare', 'Education', 'Manufacturing',
  'Retail', 'Logistics', 'Media', 'Real Estate', 'Consulting', 'Other',
];
const SIZES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+'];
const PLANS = [
  { key: 'STARTER', label: 'Starter', price: '₹2,999/mo', desc: 'Up to 25 employees' },
  { key: 'GROWTH', label: 'Growth', price: '₹7,999/mo', desc: 'Up to 100 employees' },
  { key: 'ENTERPRISE', label: 'Enterprise', price: '₹18,999/mo', desc: 'Unlimited employees' },
];

export default function AddOrganizationModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const [slugEdited, setSlugEdited] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [checkingSlug, setCheckingSlug] = useState(false);
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [form, setForm] = useState({
    name: '',
    slug: '',
    industry: '',
    size: '',
    plan: 'STARTER',
    city: '',
    country: 'India',
    adminEmail: '',
    adminPassword: '',
    adminPasswordConfirm: '',
  });

  useEffect(() => {
    if (isOpen) {
      setForm({
        name: '', slug: '', industry: '', size: '', plan: 'STARTER',
        city: '', country: 'India', adminEmail: '', adminPassword: '', adminPasswordConfirm: ''
      });
      setSlugEdited(false);
      setErrors({});
      setSlugAvailable(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!form.slug.trim()) {
      setSlugAvailable(null);
      setCheckingSlug(false);
      return;
    }

    // Only check if it's a valid format
    if (!/^[a-z0-9-]+$/.test(form.slug)) {
      setSlugAvailable(false);
      setCheckingSlug(false);
      return;
    }

    setCheckingSlug(true);
    const delayDebounceFn = setTimeout(() => {
      api.get(`/organizations/check-slug?slug=${form.slug}`)
        .then(res => {
          const isAvailable = res.data.data.available;
          setSlugAvailable(isAvailable);
          if (!isAvailable) {
            setErrors(e => ({ ...e, slug: 'This slug is already taken.' }));
          } else {
            setErrors(e => { const n = { ...e }; delete n.slug; return n; });
          }
        })
        .catch(() => setSlugAvailable(null))
        .finally(() => setCheckingSlug(false));
    }, 500);

    return () => clearTimeout(delayDebounceFn);
  }, [form.slug]);

  const set = (k: string, v: string) => {
    setForm(f => {
      const next = { ...f, [k]: v };
      // Auto-generate slug from name unless user has manually edited it
      if (k === 'name' && !slugEdited) {
        next.slug = slugify(v);
      }
      return next;
    });
    if (errors[k]) setErrors(e => { const n = { ...e }; delete n[k]; return n; });
  };

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.name.trim()) e.name = 'Organization name is required';
    if (!form.slug.trim()) e.slug = 'Slug is required';
    if (!/^[a-z0-9-]+$/.test(form.slug)) e.slug = 'Slug must be lowercase letters, numbers, and hyphens only';
    if (!form.adminEmail.trim()) e.adminEmail = 'Admin email is required';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.adminEmail)) e.adminEmail = 'Enter a valid email';
    if (!form.adminPassword) e.adminPassword = 'Password is required';
    if (form.adminPassword.length < 8) e.adminPassword = 'Minimum 8 characters';
    if (form.adminPassword !== form.adminPasswordConfirm) e.adminPasswordConfirm = 'Passwords do not match';
    return e;
  };

  const mutation = useMutation({
    mutationFn: (data: any) => api.post('/organizations', data),
    onSuccess: () => {
      toast.success('Organization created successfully');
      qc.invalidateQueries({ queryKey: ['orgs-plan-overview'] });
      setForm({
        name: '', slug: '', industry: '', size: '', plan: 'STARTER',
        city: '', country: 'India', adminEmail: '', adminPassword: '', adminPasswordConfirm: ''
      });
      setSlugEdited(false);
      setErrors({});
      onClose();
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message;
      if (typeof msg === 'string' && msg.toLowerCase().includes('slug')) {
        setErrors({ slug: 'This slug is already taken. Try a different one.' });
      } else if (typeof msg === 'string' && msg.toLowerCase().includes('email')) {
        setErrors({ adminEmail: 'This email is already in use.' });
      } else {
        setErrors({ _form: msg || 'Failed to create organization. Please try again.' });
      }
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    console.log(e)
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length) { setErrors(errs); return; }

    const { adminPasswordConfirm, ...payload } = form;
    const clean: any = { ...payload };
    if (!clean.industry) delete clean.industry;
    if (!clean.size) delete clean.size;
    if (!clean.city) delete clean.city;
    mutation.mutate(clean);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[100] p-4 sm:p-6 overflow-y-auto" onClick={onClose}>
      <div className="bg-gray-50 rounded-md h-[calc(100vh-4rem)] w-full max-w-4xl flex flex-col relative" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="px-6 py-4 bg-white border-b border-gray-100 flex items-center justify-between rounded-t-2xl">
          <div>
            <h2 className="text-lg font-bold text-gray-900">New Organization</h2>
            <p className="text-xs text-gray-500">Create a new tenant organization</p>
          </div>
          <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Content */}
        <div className="p-6 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-200">
          <form id="add-org-form" onSubmit={handleSubmit} className="space-y-6 max-w-3xl mx-auto">
            {errors._form && (
              <div className="bg-red-50 text-red-600 p-4 rounded-xl text-sm font-medium border border-red-100 flex gap-2">
                <span className="w-5 h-5 flex-shrink-0 flex items-center justify-center bg-red-100 rounded-full text-red-500 font-bold">!</span>
                {errors._form}
              </div>
            )}

            {/* Organization Details */}
            <div className="bg-white rounded-lg p-6">
              <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                <div className="p-2 bg-brand-50 rounded-xl text-brand-600">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Organization Details</h2>
                  <p className="text-[11px] text-gray-400">Basic organization information</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <Field label="Organization Name" required error={errors.name}>
                    <Input
                      value={form.name}
                      onChange={e => set('name', e.target.value)}
                      placeholder="Acme Corporation"
                      className={inputClass}
                    />
                  </Field>
                </div>

                <div className="md:col-span-2">
                  <Field label="URL Slug" required error={errors.slug}>
                    <div className="flex items-stretch rounded-md overflow-hidden bg-gray-50 border border-gray-200 focus-within:ring-2 focus-within:ring-brand-500/20 focus-within:border-brand-500/30 transition-all">
                      <div className="px-3.5 py-2.5 text-sm text-gray-500 border-r border-gray-200 font-medium">
                        hr.wefik.in/
                      </div>
                      <input
                        type="text"
                        value={form.slug}
                        onChange={e => {
                          setSlugEdited(true);
                          let val = e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+/, '');
                          set('slug', val);
                        }}
                        className="flex-1 px-3.5 py-2.5 bg-transparent text-sm text-gray-900 focus:outline-none"
                        placeholder="acme-corporation"
                      />
                      <div className="flex items-center justify-center pr-3.5">
                        {checkingSlug && <Loader2 className="w-4 h-4 text-brand-600 animate-spin" />}
                        {!checkingSlug && slugAvailable === true && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                        {!checkingSlug && slugAvailable === false && form.slug.length > 0 && <AlertCircle className="w-4 h-4 text-red-500" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-gray-400 mt-1">Lowercase letters, numbers, and hyphens only. Cannot be changed later.</p>
                  </Field>
                </div>

                <Field label="Industry">
                  <Select
                    value={form.industry}
                    onChange={val => set('industry', val)}
                    placeholder="Select industry"
                    options={INDUSTRIES.map(i => ({ value: i, label: i }))}
                  />
                </Field>

                <Field label="Company Size">
                  <Select
                    value={form.size}
                    onChange={val => set('size', val)}
                    placeholder="Select size"
                    options={SIZES.map(s => ({ value: s, label: `${s} employees` }))}
                  />
                </Field>

                <Field label="City">
                  <Input
                    value={form.city}
                    onChange={e => set('city', e.target.value)}
                    placeholder="Bengaluru"
                    className={inputClass}
                  />
                </Field>

                <Field label="Country">
                  <Input
                    value={form.country}
                    onChange={e => set('country', e.target.value)}
                    placeholder="India"
                    className={inputClass}
                  />
                </Field>

                <div className="md:col-span-2 mt-2">
                  <Field label="Plan" required>
                    <Select
                      value={form.plan}
                      onChange={val => set('plan', val)}
                      options={PLANS.map(p => ({ value: p.key, label: `${p.label} — ${p.desc} (${p.price})` }))}
                    />
                  </Field>
                </div>
              </div>
            </div>

            {/* Admin Account */}
            <div className="bg-white rounded-lg p-6">
              <div className="flex items-center gap-3 mb-6 border-b border-gray-50 pb-4">
                <div className="p-2 bg-emerald-50 rounded-xl text-emerald-600">
                  <User className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-gray-900">Organization Admin Account</h2>
                  <p className="text-[11px] text-gray-400">This person will manage the organization and can invite HR managers.</p>
                </div>
              </div>

              <div className="space-y-4">
                <Field label="Admin Email" required error={errors.adminEmail}>
                  <div className="relative">
                    <Input
                      type="email"
                      value={form.adminEmail}
                      onChange={e => set('adminEmail', e.target.value)}
                      placeholder="admin@acme.com"
                      className={`${inputClass} pl-10`}
                      autoComplete="new-email"
                    />
                    <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                  </div>
                </Field>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Field label="Password" required error={errors.adminPassword}>
                    <div className="relative">
                      <Input
                        type={showPassword ? "text" : "password"}
                        value={form.adminPassword}
                        onChange={e => set('adminPassword', e.target.value)}
                        placeholder="••••••••"
                        className={`${inputClass} pl-10 pr-10`}
                        autoComplete="new-password"
                      />
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3.5 top-3 text-gray-400 hover:text-gray-600 focus:outline-none transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </Field>
                  <Field label="Confirm Password" required error={errors.adminPasswordConfirm}>
                    <div className="relative">
                      <Input
                        type={showConfirmPassword ? "text" : "password"}
                        value={form.adminPasswordConfirm}
                        onChange={e => set('adminPasswordConfirm', e.target.value)}
                        placeholder="••••••••"
                        className={`${inputClass} pl-10 pr-10`}
                        autoComplete="new-password"
                      />
                      <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3.5 top-3 text-gray-400 hover:text-gray-600 focus:outline-none transition-colors"
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </Field>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3 rounded-b-2xl">
          <Button
            className='bg-gray-100 hover:bg-gray-200 text-gray-600 hover:text-gray-900'
            label='Cancel'
            onClick={onClose}
          />
          <Button
            type='submit'
            form='add-org-form'
            disabled={mutation.isPending || checkingSlug || slugAvailable === false}
            label={mutation.isPending ? 'Creating...' : 'Create Organization'}
            loading={mutation.isPending}
            className="text-white bg-brand-600 hover:bg-brand-700"
          />
        </div>
      </div>
    </div>
  );
}
