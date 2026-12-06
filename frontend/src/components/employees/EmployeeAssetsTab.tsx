'use client';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Lock, Loader2, Package } from 'lucide-react';
import { useRouter } from 'next/navigation';
import api from '@/lib/api';
import InventoryAssignedSection, { countHeld, useInventoryForEmployee } from '@/components/assets/InventoryAssignedSection';

const EXITED_STATUSES = ['INACTIVE', 'SEPARATED', 'EXITED', 'TERMINATED'];

const show = (d: any) =>
    d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';

const unwrap = (res: any) => res?.data?.data ?? res?.data ?? [];

/** Assets of one employee (HR/Admin endpoint). Shared by the tab and the Job-tab exit warning. */
export function useEmployeeAssets(employeeId: string | undefined, enabled = true) {
    return useQuery({
        queryKey: ['employee-assets', employeeId],
        queryFn: async () => unwrap(await api.get(`/employee-assets/employee/${employeeId}`)) as any[],
        enabled: !!employeeId && enabled,
        retry: false,
    });
}

export const countPendingAssets = (assets?: any[]) => (assets || []).filter((a) => !a.returnedOn).length;

/** Small inline warning for the Status field on the Job tab. Renders nothing unless it applies. */
export function PendingAssetsNote({
    employeeId,
    status,
    enabled,
}: {
    employeeId?: string;
    status?: string;
    enabled: boolean;
}) {
    const exited = !!status && EXITED_STATUSES.includes(status);
    const onNotice = status === 'ON_NOTICE';
    const { data } = useEmployeeAssets(employeeId, enabled && (exited || onNotice));
    const inv = useInventoryForEmployee(employeeId, false, enabled && (exited || onNotice));
    const pending = countPendingAssets(data) + countHeld(inv.data);
    if (!enabled || pending === 0 || !(exited || onNotice)) return null;
    return (
        <p className={`mt-2 flex items-start gap-1.5 text-xs font-medium ${exited ? 'text-red-600' : 'text-amber-600'}`}>
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>
                {exited
                    ? `${pending} company asset${pending > 1 ? 's' : ''} not yet returned. Check the Assets tab before closing this employee.`
                    : `${pending} company asset${pending > 1 ? 's' : ''} to collect before the last working day (see Assets tab).`}
            </span>
        </p>
    );
}

function StatusPill({ returnedOn }: { returnedOn?: string }) {
    return returnedOn ? (
        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700">
            Returned {show(returnedOn)}
        </span>
    ) : (
        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700">With employee</span>
    );
}

function ReadOnlyList({ assets, hideEmpty }: { assets: any[]; hideEmpty?: boolean }) {
    if (!assets.length) {
        if (hideEmpty) return null;
        return (
            <div className="text-center py-10">
                <Package className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                <p className="text-gray-500">No company assets have been issued.</p>
            </div>
        );
    }
    return (
        <div className="space-y-4">
            {assets.map((a) => (
                <div key={a.id} className="border border-gray-100 rounded-lg p-4 sm:p-5 bg-gray-50/30">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <p className="font-semibold text-gray-900">{a.name}</p>
                        <StatusPill returnedOn={a.returnedOn} />
                    </div>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3 text-sm">
                        <div><p className="text-xs text-gray-500">Serial / ID no.</p><p className="text-gray-900">{a.serialNo || '—'}</p></div>
                        <div><p className="text-xs text-gray-500">Issued on</p><p className="text-gray-900">{show(a.issuedOn)}</p></div>
                        <div><p className="text-xs text-gray-500">Condition</p><p className="text-gray-900">{a.condition || '—'}</p></div>
                        <div><p className="text-xs text-gray-500">Returned on</p><p className="text-gray-900">{show(a.returnedOn)}</p></div>
                        {(a.details || []).map((d: any, i: number) => (
                            <div key={i}><p className="text-xs text-gray-500">{d.key}</p><p className="text-gray-900">{d.value || '—'}</p></div>
                        ))}
                    </div>
                </div>
            ))}
        </div>
    );
}

/**
 * mode="view"   read-only list. self=true reads /employee-assets/my (own assets), otherwise the HR endpoint.
 * mode="manage" HR/Admin overview. Assets are now added, assigned and returned under Workplace > Asset Inventory;
 *               older free-form records stay visible here (read-only) so nothing is lost.
 */
export default function EmployeeAssetsTab({
    employeeId,
    mode,
    self = false,
    employeeStatus,
}: {
    employeeId: string;
    mode: 'view' | 'manage';
    self?: boolean;
    employeeStatus?: string;
}) {
    const router = useRouter();

    const mine = useQuery({
        queryKey: ['employee-assets', 'my'],
        queryFn: async () => unwrap(await api.get('/employee-assets/my')) as any[],
        enabled: mode === 'view' && self,
        retry: false,
    });
    const hr = useEmployeeAssets(employeeId, !(mode === 'view' && self));

    const query = mode === 'view' && self ? mine : hr;
    const inv = useInventoryForEmployee(employeeId, mode === 'view' && self, true);
    const invItems = inv.data || [];
    const legacy = (query.data as any[]) || [];

    if (query.isLoading) {
        return (
            <div className="flex items-center justify-center py-12 text-gray-400">
                <Loader2 className="w-5 h-5 animate-spin" />
            </div>
        );
    }
    if (query.isError) {
        return (
            <div className="text-center py-10 text-sm text-gray-500">
                You don&apos;t have access to company assets, or they could not be loaded.
            </div>
        );
    }

    // ---------- read-only ----------
    if (mode === 'view') {
        return (
            <div className="animate-fade-in">
                <div className="bg-white rounded-2xl p-4 sm:p-6">
                    <h3 className="text-lg font-bold text-gray-900 mb-1">{self ? 'My Assets' : 'Company Assets'}</h3>
                    <p className="text-sm text-gray-500 mb-4 sm:mb-6">
                        {self ? 'Items the company has issued to you. Contact HR for any change.' : 'Items issued to this employee.'}
                    </p>
                    <ReadOnlyList assets={legacy} hideEmpty={invItems.length > 0} />
                    <InventoryAssignedSection items={invItems} />
                </div>
            </div>
        );
    }

    // ---------- manage (HR / Admin): overview only ----------
    const pending = countPendingAssets(legacy) + countHeld(invItems);
    const exited = !!employeeStatus && EXITED_STATUSES.includes(employeeStatus);

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest">Company Assets</h3>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full">
                    <Lock className="w-3 h-3" /> Visible to HR &amp; Admin only
                </span>
            </div>

            {exited && pending > 0 && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>
                        This employee is no longer active and <b>{pending}</b> asset{pending > 1 ? 's are' : ' is'} not marked as
                        returned. Collect and return them under Workplace &gt; Asset Inventory.
                    </span>
                </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-gray-50 px-4 py-3 text-sm text-gray-600">
                <span>To assign or return assets, use Asset Inventory under Workplace.</span>
                <button
                    type="button"
                    onClick={() => router.push('/assets')}
                    className="font-semibold text-brand-600 hover:text-brand-700"
                >
                    Open Asset Inventory
                </button>
            </div>

            <InventoryAssignedSection items={invItems} />

            {legacy.length > 0 && (
                <div>
                    <div className="flex items-center gap-2 border-b border-gray-100 pb-2 mb-3">
                        <Package className="w-4 h-4 text-gray-400" />
                        <h4 className="text-xs font-bold text-gray-500 uppercase tracking-widest">Earlier records (read-only)</h4>
                    </div>
                    <ReadOnlyList assets={legacy} />
                </div>
            )}

            {legacy.length === 0 && invItems.length === 0 && (
                <div className="text-center py-8 text-gray-500 text-sm">No assets assigned to this employee.</div>
            )}
        </div>
    );
}