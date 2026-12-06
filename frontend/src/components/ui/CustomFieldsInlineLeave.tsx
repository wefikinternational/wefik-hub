'use client';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';

// Simple inline custom fields for leave apply form
export function LeaveCustomFields({ values, onChange }: {
  values: Record<string, any>;
  onChange: (v: Record<string, any>) => void;
}) {
  const { data: fields } = useQuery({
    queryKey: ['custom-fields', 'LeaveRequest'],
    queryFn: () => api.get('/custom-fields', { params: { resource: 'LeaveRequest' } })
      .then(r => r.data.data || r.data),
    staleTime: 5 * 60 * 1000,
    retry: false,
    throwOnError: false,
  });

  if (!fields?.length) return null;

  const ic = "";
  const set = (key: string, val: any) => onChange({ ...values, [key]: val });

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Additional Information</p>
      {fields.map((field: any) => (
        <div key={field.id}>
          <label className="block text-sm font-medium text-gray-700 mb-1.5">
            {field.label}{field.isRequired && <span className="text-red-500 ml-0.5">*</span>}
          </label>
          {field.fieldType === 'text' && (
            <Input type="text" value={values[field.fieldKey] ?? ''} placeholder={field.placeholder}
              onChange={e => set(field.fieldKey, e.target.value)} className={ic} />
          )}
          {field.fieldType === 'dropdown' && (
            <Select 
              value={values[field.fieldKey] ?? ''} 
              onChange={val => set(field.fieldKey, val || null)} 
              placeholder={field.placeholder || 'Select…'}
              options={(field.options as string[] ?? []).map((o: string) => ({ value: o, label: o }))}
            />
          )}
          {field.fieldType === 'boolean' && (
            <div className="flex items-center gap-3">
              <div onClick={() => set(field.fieldKey, !values[field.fieldKey])}
                className={`w-10 h-5 rounded-full relative transition-colors cursor-pointer ${values[field.fieldKey] ? 'bg-brand-500' : 'bg-gray-300'}`}>
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${values[field.fieldKey] ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </div>
              <span className="text-sm text-gray-600">{values[field.fieldKey] ? 'Yes' : 'No'}</span>
            </div>
          )}
          {field.fieldType === 'number' && (
            <Input type="number" value={values[field.fieldKey] ?? ''} placeholder={field.placeholder}
              onChange={e => set(field.fieldKey, e.target.value ? Number(e.target.value) : null)} className={ic} />
          )}
        </div>
      ))}
    </div>
  );
}

export default LeaveCustomFields;
