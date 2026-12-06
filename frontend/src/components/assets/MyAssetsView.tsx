'use client';
import { Loader2, Package } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { showDate, unwrap } from './assetUtils';

type MyAsset = {
    key: string;
    source: 'INVENTORY' | 'PROFILE';
    name: string;
    tagNo: string | null;
    category: string | null;
    serialNo: string | null;
    issuedOn: string | null;
    returnedOn: string | null;
    condition: string | null;
    details: { key: string; value: string }[];
};

/** Read-only list of everything the company has given the signed-in employee. */
export default function MyAssetsView() {
    const q = useQuery({
        queryKey: ['asset-inventory', 'my'],
        queryFn: async () => (unwrap(await api.get('/asset-inventory/my')) || []) as MyAsset[],
    });
    const items = q.data || [];

    return (
        <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
            <div>
                <h1 className="text-xl font-bold text-gray-900 tracking-tight">My Assets</h1>
                <p className="text-sm text-gray-500 mt-1">Everything the company has given you. This list is read-only. Please contact HR if anything looks wrong.</p>
            </div>

            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                {q.isLoading ? (
                    <div className="flex justify-center py-14 text-gray-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
                ) : q.isError ? (
                    <div className="text-center py-12 text-sm text-gray-500">Your assets could not be loaded.</div>
                ) : items.length === 0 ? (
                    <div className="text-center py-14">
                        <Package className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                        <p className="font-semibold text-gray-700">No assets assigned to you</p>
                        <p className="text-sm text-gray-500 mt-1">Items issued to you will appear here.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[640px]">
                            <thead>
                                <tr className="text-left text-[11px] uppercase tracking-wide text-gray-500 border-b border-gray-100">
                                    <th className="px-4 py-3 font-semibold">Asset</th>
                                    <th className="px-4 py-3 font-semibold">Category</th>
                                    <th className="px-4 py-3 font-semibold">Serial / ID no.</th>
                                    <th className="px-4 py-3 font-semibold">Issued on</th>
                                    <th className="px-4 py-3 font-semibold">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((a) => (
                                    <tr key={a.key} className="border-b border-gray-50 last:border-0 align-top">
                                        <td className="px-4 py-3">
                                            <p className="font-semibold text-gray-900">{a.name}</p>
                                            <p className="text-xs text-gray-400">
                                                {a.source === 'INVENTORY' ? a.tagNo : 'Added by HR on your profile'}
                                                {(a.details || []).filter((d) => d.key).map((d) => ` · ${d.key}: ${d.value}`).join('')}
                                            </p>
                                        </td>
                                        <td className="px-4 py-3 text-gray-700">{a.category || '—'}</td>
                                        <td className="px-4 py-3 text-gray-700">{a.serialNo || '—'}</td>
                                        <td className="px-4 py-3 text-gray-700 whitespace-nowrap">{showDate(a.issuedOn)}</td>
                                        <td className="px-4 py-3">
                                            {a.returnedOn ? (
                                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 whitespace-nowrap">Returned {showDate(a.returnedOn)}</span>
                                            ) : (
                                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 whitespace-nowrap">With you</span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}