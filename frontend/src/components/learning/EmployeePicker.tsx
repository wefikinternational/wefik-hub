'use client';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, Search } from 'lucide-react';
import api from '@/lib/api';
import { inputCls, unwrap } from './shared';

export type PickedEmployee = { id: string; name: string; code?: string };

/** Search-as-you-type employee picker (single or multi). */
export default function EmployeePicker({
  value,
  onChange,
  multi = true,
}: {
  value: PickedEmployee[];
  onChange: (v: PickedEmployee[]) => void;
  multi?: boolean;
}) {
  const [q, setQ] = useState('');
  const list = useQuery({
    queryKey: ['learning', 'employee-picker', q],
    queryFn: async () => {
      const res = await api.get('/employees', { params: { search: q || undefined, limit: 30, page: 1, status: 'ACTIVE' } });
      return ((unwrap(res) ?? []) as any[]).map((e) => ({
        id: e.id,
        name: `${e.firstName} ${e.lastName}`,
        code: e.employeeCode,
        dept: e.department?.name,
      }));
    },
  });
  const selected = new Set(value.map((v) => v.id));
  const toggle = (e: PickedEmployee) => {
    if (!multi) return onChange([e]);
    onChange(selected.has(e.id) ? value.filter((v) => v.id !== e.id) : [...value, e]);
  };

  return (
    <div>
      {multi && value.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {value.map((v) => (
            <button key={v.id} type="button" onClick={() => toggle(v)} className="px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 text-xs font-medium hover:bg-brand-100">
              {v.name} ×
            </button>
          ))}
        </div>
      )}
      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input className={`${inputCls} pl-9`} placeholder="Search by name, code or email" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="mt-2 max-h-56 overflow-y-auto border border-gray-100 rounded-md divide-y divide-gray-50">
        {list.isLoading && <p className="p-3 text-sm text-gray-400">Loading…</p>}
        {list.data?.length === 0 && <p className="p-3 text-sm text-gray-400">No employees found</p>}
        {list.data?.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => toggle(e)}
            className="w-full flex items-center justify-between px-3 py-2 text-left text-sm hover:bg-gray-50"
          >
            <span>
              <span className="font-medium text-gray-800">{e.name}</span>
              <span className="text-xs text-gray-400 ml-2">{e.code}{e.dept ? ` · ${e.dept}` : ''}</span>
            </span>
            {selected.has(e.id) && <Check className="w-4 h-4 text-brand-600" />}
          </button>
        ))}
      </div>
    </div>
  );
}
