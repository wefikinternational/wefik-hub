'use client';
import { Package } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { showDate, unwrap } from './assetUtils';

/**
 * Inventory assets of one employee, for the profile Assets tab.
 *  self=true  -> own items (current + returned) from /asset-inventory/my, inventory rows only
 *  self=false -> HR/Admin: items the employee currently holds
 * Errors (e.g. a viewer without HR access) simply hide the section.
 */
export function useInventoryForEmployee(employeeId: string | undefined, self: boolean, enabled = true) {
    return useQuery({
        queryKey: self ? ['asset-inventory', 'my'] : ['asset-inventory', 'assigned', employeeId],
        queryFn: async () => {
            if (self) {
                const all = (unwrap(await api.get('/asset-inventory/my')) || []) as any[];
                return all.filter((a) => a.source === 'INVENTORY');
            }
            return ((unwrap(await api.get(`/asset-inventory/employee/${employeeId}/assigned`)) || []) as any[]).map((a) => ({
                key: a.id,
                name: a.name,
                tagNo: a.tagNo,
                category: a.category?.name ?? null,
                serialNo: a.serialNo,
                issuedOn: a.assignedOn,
                returnedOn: null,
                condition: a.condition,
                details: a.details,
            }));
        },
        enabled: enabled && (self || !!employeeId),
        retry: false,
    });
}

export const countHeld = (items?: any[]) => (items || []).filter((a) => !a.returnedOn).length;

export default function InventoryAssignedSection({ items }: { items?: any[] }) {
    if (!items || items.length === 0) return null;
    return (
        <div className="mt-6">
            <div className="flex items-center gap-2 border-b border-line pb-2 mb-3">
                <Package className="w-4 h-4 text-fg-subtle" />
                <h4 className="text-xs font-semibold text-fg-muted uppercase tracking-widest">From the asset inventory</h4>
            </div>
            <div className="space-y-3">
                {items.map((a) => (
                    <div key={a.key} className="border border-line rounded-lg p-4 bg-surface-2/30">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <p className="font-semibold text-fg">
                                {a.name} {a.tagNo && <span className="text-xs font-normal text-fg-subtle ml-1">{a.tagNo}</span>}
                            </p>
                            {a.returnedOn ? (
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
                                    Returned {showDate(a.returnedOn)}
                                </span>
                            ) : (
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">With employee</span>
                            )}
                        </div>
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-2 text-sm">
                            <div><p className="text-xs text-fg-muted">Category</p><p className="text-fg">{a.category || '—'}</p></div>
                            <div><p className="text-xs text-fg-muted">Serial / ID no.</p><p className="text-fg">{a.serialNo || '—'}</p></div>
                            <div><p className="text-xs text-fg-muted">Issued on</p><p className="text-fg">{showDate(a.issuedOn)}</p></div>
                            <div><p className="text-xs text-fg-muted">Condition</p><p className="text-fg">{a.condition || '—'}</p></div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}