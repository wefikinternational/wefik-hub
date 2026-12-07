'use client';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Lock, Package, Pencil, Plus, Search, Tags, Trash2, UserPlus, X } from 'lucide-react';
import api from '@/lib/api';
import {
    AssetStatus, CONDITIONS, InventoryAsset, STATUS_LABEL, STATUS_STYLE,
    day, ic, showDate, toastErr, todayYmd, unwrap,
} from './assetUtils';

type Category = { id: string; name: string; assetCount: number };
type Counts = { total: number; inStock: number; assigned: number; inRepair: number; retired: number };
type EmpHit = { id: string; firstName: string; lastName: string; employeeCode: string };

const KEY = ['asset-inventory'];

function useDebounced<T>(value: T, ms = 300) {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
}

function Pill({ status }: { status: AssetStatus }) {
    return <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4 overflow-y-auto">
            <div className={`bg-surface rounded-xl w-full ${wide ? 'max-w-3xl' : 'max-w-lg'} p-5 sm:p-6 shadow-xl my-8 border border-line shadow-xs`}>
                <div className="flex items-center justify-between mb-4 gap-3">
                    <h3 className="text-lg font-semibold text-fg min-w-0 break-words">{title}</h3>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-fg-subtle hover:text-fg-2 shrink-0"><X className="w-5 h-5" /></button>
                </div>
                {children}
            </div>
        </div>
    );
}

const Label = ({ children }: { children: React.ReactNode }) => (
    <label className="block text-xs font-semibold text-fg-2 mb-1.5">{children}</label>
);

// ───────────────────────────── main ─────────────────────────────
export default function AssetInventoryHR() {
    const qc = useQueryClient();
    const [search, setSearch] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [status, setStatus] = useState('');
    const debounced = useDebounced(search);

    const [addOpen, setAddOpen] = useState(false);
    const [assign, setAssign] = useState<{ preselect: string[] } | null>(null);
    const [detailId, setDetailId] = useState<string | null>(null);
    const [catsOpen, setCatsOpen] = useState(false);

    const list = useQuery({
        queryKey: [...KEY, 'assets', debounced, categoryId, status],
        queryFn: async () =>
            unwrap(await api.get('/asset-inventory/assets', {
                params: { search: debounced || undefined, categoryId: categoryId || undefined, status: status || undefined },
            })) as { counts: Counts; items: InventoryAsset[] },
        placeholderData: (prev: any) => prev,
    });
    const cats = useQuery({
        queryKey: [...KEY, 'categories'],
        queryFn: async () => (unwrap(await api.get('/asset-inventory/categories')) || []) as Category[],
    });

    const counts = list.data?.counts;
    const items = list.data?.items || [];
    const refresh = () => qc.invalidateQueries({ queryKey: KEY });

    const stat = (label: string, value: number | undefined, tone: string, onClick?: () => void, active?: boolean) => (
        <button
            type="button"
            onClick={onClick}
            className={`text-left bg-surface border rounded-xl px-4 py-3 transition-colors ${active ? 'border-brand-500 ring-1 ring-brand-500/30' : 'border-line hover:border-line-strong'}`}
        >
            <p className={`text-2xl font-semibold ${tone}`}>{value ?? '–'}</p>
            <p className="text-xs text-fg-muted mt-0.5">{label}</p>
        </button>
    );

    return (
        <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
            <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-xl font-semibold text-fg tracking-tight">Asset Inventory</h1>
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full">
                            <Lock className="w-3 h-3" /> HR &amp; Admin only
                        </span>
                    </div>
                    <p className="text-sm text-fg-muted mt-1">Every company item in one list: who has it, what is in stock, what is being repaired.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => setCatsOpen(true)} className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium border border-line bg-surface rounded-md hover:bg-surface-2">
                        <Tags className="w-4 h-4" /> Categories
                    </button>
                    <button type="button" onClick={() => setAssign({ preselect: [] })} className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium border border-line bg-surface rounded-md hover:bg-surface-2">
                        <UserPlus className="w-4 h-4" /> Assign assets
                    </button>
                    <button type="button" onClick={() => setAddOpen(true)} className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md">
                        <Plus className="w-4 h-4" /> Add asset
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {stat('Total assets', counts?.total, 'text-fg', () => setStatus(''), status === '')}
                {stat('In stock', counts?.inStock, 'text-emerald-600', () => setStatus('IN_STOCK'), status === 'IN_STOCK')}
                {stat('Assigned', counts?.assigned, 'text-indigo-600', () => setStatus('ASSIGNED'), status === 'ASSIGNED')}
                {stat('In repair', counts?.inRepair, 'text-amber-600', () => setStatus('IN_REPAIR'), status === 'IN_REPAIR')}
            </div>

            <div className="bg-surface border border-line rounded-xl overflow-hidden">
                <div className="flex flex-col sm:flex-row gap-3 p-3 border-b border-line">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-fg-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                        <input className={`${ic} pl-9`} placeholder="Search name, tag, serial or employee…" value={search} onChange={(e) => setSearch(e.target.value)} />
                    </div>
                    <select className={`${ic} sm:w-48`} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                        <option value="">All categories</option>
                        {(cats.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    <select className={`${ic} sm:w-44`} value={status} onChange={(e) => setStatus(e.target.value)}>
                        <option value="">All statuses</option>
                        {(Object.keys(STATUS_LABEL) as AssetStatus[]).map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                    </select>
                </div>

                {list.isLoading ? (
                    <div className="flex justify-center py-14 text-fg-subtle"><Loader2 className="w-5 h-5 animate-spin" /></div>
                ) : list.isError ? (
                    <div className="text-center py-12 text-sm text-fg-muted">Could not load the inventory. You may not have access.</div>
                ) : items.length === 0 ? (
                    <div className="text-center py-14">
                        <Package className="w-8 h-8 text-fg-subtle mx-auto mb-2" />
                        <p className="font-semibold text-fg-2">{counts?.total ? 'No assets match these filters' : 'No assets yet'}</p>
                        {!counts?.total && <p className="text-sm text-fg-muted mt-1">Click “Add asset” to create your first category and items.</p>}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm min-w-[760px]">
                            <thead>
                                <tr className="text-left text-[11px] uppercase tracking-wide text-fg-muted border-b border-line">
                                    <th className="px-4 py-3 font-semibold">Tag</th>
                                    <th className="px-4 py-3 font-semibold">Asset</th>
                                    <th className="px-4 py-3 font-semibold">Category</th>
                                    <th className="px-4 py-3 font-semibold">Serial</th>
                                    <th className="px-4 py-3 font-semibold">Status</th>
                                    <th className="px-4 py-3 font-semibold">Assigned to</th>
                                    <th className="px-4 py-3" />
                                </tr>
                            </thead>
                            <tbody>
                                {items.map((a) => (
                                    <tr key={a.id} className="border-b border-line last:border-0 hover:bg-surface-2/60">
                                        <td className="px-4 py-3 text-fg-muted whitespace-nowrap">{a.tagNo}</td>
                                        <td className="px-4 py-3">
                                            <button type="button" onClick={() => setDetailId(a.id)} className="font-semibold text-fg hover:text-brand-600 text-left">{a.name}</button>
                                        </td>
                                        <td className="px-4 py-3 text-fg-2">{a.category?.name || '—'}</td>
                                        <td className="px-4 py-3 text-fg-2">{a.serialNo || '—'}</td>
                                        <td className="px-4 py-3"><Pill status={a.status} /></td>
                                        <td className="px-4 py-3 text-fg-2">
                                            {a.assignedTo ? <>{a.assignedTo.name} <span className="text-xs text-fg-subtle">({a.assignedTo.employeeCode})</span></> : a.status === 'ASSIGNED' ? <span className="text-fg-subtle">Former employee</span> : <span className="text-fg-subtle">—</span>}
                                        </td>
                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                            {a.status === 'IN_STOCK' && (
                                                <button type="button" onClick={() => setAssign({ preselect: [a.id] })} className="text-brand-600 font-semibold text-sm hover:underline mr-3">Assign</button>
                                            )}
                                            <button type="button" onClick={() => setDetailId(a.id)} className="text-fg-2 font-semibold text-sm hover:underline">View</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {addOpen && <AssetFormModal categories={cats.data || []} onClose={() => setAddOpen(false)} onSaved={refresh} />}
            {assign && <AssignModal preselect={assign.preselect} onClose={() => setAssign(null)} onSaved={refresh} />}
            {detailId && <DetailModal id={detailId} categories={cats.data || []} onClose={() => setDetailId(null)} onChanged={refresh} />}
            {catsOpen && <CategoriesModal onClose={() => setCatsOpen(false)} onChanged={refresh} />}
        </div>
    );
}

// ───────────────────────── add / edit asset ─────────────────────────
function AssetFormModal({ categories, onClose, onSaved, asset }: { categories: Category[]; onClose: () => void; onSaved: () => void; asset?: InventoryAsset }) {
    const editing = !!asset;
    const [categoryId, setCategoryId] = useState(asset?.category?.id || categories[0]?.id || '');
    const [newCat, setNewCat] = useState('');
    const [name, setName] = useState(asset?.name || '');
    const [qty, setQty] = useState('1');
    const [serial, setSerial] = useState(asset?.serialNo || '');
    const [condition, setCondition] = useState(asset?.condition || 'New');
    const [purchase, setPurchase] = useState(day(asset?.purchaseDate));
    const [warranty, setWarranty] = useState(day(asset?.warrantyUntil));
    const [notes, setNotes] = useState(asset?.notes || '');
    const [details, setDetails] = useState<{ key: string; value: string }[]>(asset?.details?.map((d) => ({ ...d })) || []);
    const qc = useQueryClient();

    const count = Math.max(1, Math.min(100, parseInt(qty, 10) || 1));
    const creatingCat = categoryId === '__new__';

    const save = useMutation({
        mutationFn: async () => {
            let catId = categoryId;
            if (creatingCat) {
                const c = unwrap(await api.post('/asset-inventory/categories', { name: newCat.trim() }));
                catId = c.id;
            }
            const cleanDetails = details.filter((d) => d.key.trim());
            if (editing) {
                return unwrap(await api.patch(`/asset-inventory/assets/${asset!.id}`, {
                    categoryId: catId, name: name.trim(), serialNo: serial, condition, purchaseDate: purchase, warrantyUntil: warranty, notes, details: cleanDetails,
                }));
            }
            return unwrap(await api.post('/asset-inventory/assets', {
                categoryId: catId, name: name.trim(), quantity: count, serialNo: count === 1 ? serial : undefined, condition,
                purchaseDate: purchase || undefined, warrantyUntil: warranty || undefined, notes: notes || undefined, details: cleanDetails,
            }));
        },
        onSuccess: (res: any) => {
            qc.invalidateQueries({ queryKey: KEY });
            if (editing) toast.success('Asset updated');
            else toast.success(count > 1 ? `Added ${count} assets (${res[0].tagNo} to ${res[res.length - 1].tagNo})` : `Added ${res[0].tagNo}`);
            onSaved();
            onClose();
        },
        onError: (e: any) => toastErr(e, 'Could not save the asset'),
    });

    const submit = () => {
        if (creatingCat && !newCat.trim()) return toast.error('Enter a name for the new category');
        if (!creatingCat && !categoryId) return toast.error('Choose a category');
        if (!name.trim()) return toast.error('Enter the asset name or model');
        if (purchase && warranty && warranty < purchase) return toast.error('Warranty end cannot be before the purchase date');
        save.mutate();
    };

    return (
        <Modal title={editing ? `Edit ${asset!.tagNo}` : 'Add asset'} onClose={onClose}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <Label>Category *</Label>
                    <select className={ic} value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                        {categories.length === 0 && <option value="">No categories yet</option>}
                        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                        <option value="__new__">+ Create new category…</option>
                    </select>
                    {creatingCat && <input className={`${ic} mt-2`} placeholder="New category name (e.g. Laptop)" value={newCat} onChange={(e) => setNewCat(e.target.value)} maxLength={60} autoFocus />}
                </div>
                <div>
                    <Label>Name / model *</Label>
                    <input className={ic} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dell Latitude 5440" maxLength={200} />
                </div>
                {!editing && (
                    <div>
                        <Label>Quantity to add</Label>
                        <input type="number" min={1} max={100} className={ic} value={qty} onChange={(e) => setQty(e.target.value)} />
                    </div>
                )}
                <div>
                    <Label>Condition</Label>
                    <select className={ic} value={condition} onChange={(e) => setCondition(e.target.value)}>
                        {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                    </select>
                </div>
                <div>
                    <Label>Purchase date</Label>
                    <input type="date" className={ic} value={purchase} onChange={(e) => setPurchase(e.target.value)} />
                </div>
                <div>
                    <Label>Warranty until</Label>
                    <input type="date" className={ic} value={warranty} min={purchase || undefined} onChange={(e) => setWarranty(e.target.value)} />
                </div>
            </div>

            {!editing && count > 1 ? (
                <p className="mt-3 text-sm text-emerald-700 bg-emerald-50 rounded-md px-3 py-2">
                    Creates {count} separate records, all “In stock”. Serial numbers can be added later, one by one.
                </p>
            ) : (
                <div className="mt-3">
                    <Label>Serial / ID no.</Label>
                    <input className={ic} value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="Optional" maxLength={200} />
                </div>
            )}

            <div className="mt-3">
                <Label>Extra details <span className="font-normal text-fg-subtle">(anything: RAM, IMEI, size…)</span></Label>
                <div className="space-y-2">
                    {details.map((d, i) => (
                        <div key={i} className="flex gap-2">
                            <input className={ic} placeholder="Detail name" value={d.key} maxLength={100} onChange={(e) => setDetails((ds) => ds.map((x, j) => (j === i ? { ...x, key: e.target.value } : x)))} />
                            <input className={ic} placeholder="Value" value={d.value} maxLength={500} onChange={(e) => setDetails((ds) => ds.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} />
                            <button type="button" aria-label="Remove detail" onClick={() => setDetails((ds) => ds.filter((_, j) => j !== i))} className="px-2 text-fg-subtle hover:text-red-500"><X className="w-4 h-4" /></button>
                        </div>
                    ))}
                </div>
                <button type="button" onClick={() => setDetails((ds) => [...ds, { key: '', value: '' }])} className="mt-2 text-sm font-semibold text-brand-600 hover:underline">+ Add detail</button>
            </div>

            <div className="mt-3">
                <Label>Notes <span className="font-normal text-fg-subtle">(HR only, employees never see this)</span></Label>
                <textarea className={ic} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} />
            </div>

            <div className="flex justify-end gap-3 mt-6">
                <button type="button" onClick={onClose} className="px-4 py-2 text-sm border border-line rounded-md hover:bg-surface-2">Cancel</button>
                <button type="button" disabled={save.isPending} onClick={submit} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md disabled:opacity-60 inline-flex items-center gap-2">
                    {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                    {editing ? 'Save changes' : count > 1 ? `Add ${count} assets` : 'Add asset'}
                </button>
            </div>
        </Modal>
    );
}

// ───────────────────────────── assign ─────────────────────────────
function AssignModal({ preselect, onClose, onSaved }: { preselect: string[]; onClose: () => void; onSaved: () => void }) {
    const qc = useQueryClient();
    const [empSearch, setEmpSearch] = useState('');
    const [emp, setEmp] = useState<EmpHit | null>(null);
    const [pickSearch, setPickSearch] = useState('');
    const [pickCat, setPickCat] = useState('');
    const [selected, setSelected] = useState<string[]>(preselect);
    const [issuedOn, setIssuedOn] = useState(todayYmd());
    const [condition, setCondition] = useState('');
    const [remarks, setRemarks] = useState('');
    const dEmp = useDebounced(empSearch);
    const dPick = useDebounced(pickSearch);

    const emps = useQuery({
        queryKey: ['asset-inventory', 'emp-search', dEmp],
        queryFn: async () => (unwrap(await api.get('/employees', { params: { search: dEmp, limit: 8, status: 'ACTIVE' } })) || []) as EmpHit[],
        enabled: !emp && dEmp.trim().length >= 1,
    });
    const stock = useQuery({
        queryKey: [...KEY, 'stock', dPick, pickCat],
        queryFn: async () =>
            unwrap(await api.get('/asset-inventory/assets', { params: { status: 'IN_STOCK', search: dPick || undefined, categoryId: pickCat || undefined } })) as { items: InventoryAsset[] },
        placeholderData: (prev: any) => prev,
    });
    const cats = useQuery({
        queryKey: [...KEY, 'categories'],
        queryFn: async () => (unwrap(await api.get('/asset-inventory/categories')) || []) as Category[],
    });

    // Preselected items might not be in the current filtered page; keep their labels.
    const [known, setKnown] = useState<Record<string, InventoryAsset>>({});
    useEffect(() => {
        const items = stock.data?.items || [];
        if (items.length) setKnown((k) => ({ ...k, ...Object.fromEntries(items.map((a) => [a.id, a])) }));
    }, [stock.data]);

    const grouped = useMemo(() => {
        const g: Record<string, InventoryAsset[]> = {};
        for (const a of stock.data?.items || []) (g[a.category?.name || 'Other'] ||= []).push(a);
        return Object.entries(g).sort(([x], [y]) => x.localeCompare(y));
    }, [stock.data]);

    const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

    const save = useMutation({
        mutationFn: async () =>
            unwrap(await api.post('/asset-inventory/assets/assign', {
                employeeId: emp!.id, assetIds: selected, issuedOn, condition: condition || undefined, remarks: remarks || undefined,
            })),
        onSuccess: (r: any) => {
            toast.success(`${r.assigned} asset${r.assigned > 1 ? 's' : ''} assigned to ${r.employee}`);
            qc.invalidateQueries({ queryKey: KEY });
            onSaved();
            onClose();
        },
        onError: (e: any) => {
            toastErr(e, 'Could not assign the assets');
            qc.invalidateQueries({ queryKey: [...KEY, 'stock'] });
        },
    });

    const submit = () => {
        if (!emp) return toast.error('Choose an employee');
        if (selected.length === 0) return toast.error('Tick at least one asset');
        save.mutate();
    };

    const label = (id: string) => known[id] ? `${known[id].name} (${known[id].tagNo})` : id.slice(0, 8);

    return (
        <Modal title="Assign assets" onClose={onClose}>
            <div>
                <Label>1 · Employee *</Label>
                {emp ? (
                    <div className="flex items-center justify-between border border-line rounded-md px-3 py-2.5 bg-surface-2">
                        <span className="text-sm text-fg">{emp.firstName} {emp.lastName} <span className="text-fg-subtle">({emp.employeeCode})</span></span>
                        <button type="button" className="text-xs font-semibold text-brand-600 hover:underline" onClick={() => { setEmp(null); setEmpSearch(''); }}>Change</button>
                    </div>
                ) : (
                    <>
                        <input className={ic} placeholder="Type a name or employee code…" value={empSearch} onChange={(e) => setEmpSearch(e.target.value)} autoFocus />
                        {dEmp.trim() && (
                            <div className="mt-1 border border-line rounded-md max-h-44 overflow-auto bg-surface">
                                {emps.isFetching && <p className="px-3 py-2 text-xs text-fg-subtle">Searching…</p>}
                                {!emps.isFetching && (emps.data || []).length === 0 && <p className="px-3 py-2 text-xs text-fg-subtle">No active employee found</p>}
                                {(emps.data || []).map((e) => (
                                    <button key={e.id} type="button" onClick={() => setEmp(e)} className="w-full text-left px-3 py-2 text-sm hover:bg-surface-2">
                                        {e.firstName} {e.lastName} <span className="text-fg-subtle">({e.employeeCode})</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>

            <div className="mt-4">
                <Label>2 · Pick assets from stock * <span className="font-normal text-fg-subtle">(tick one or several)</span></Label>
                <div className="flex flex-col sm:flex-row gap-2 mb-2">
                    <input className={ic} placeholder="Search in-stock items…" value={pickSearch} onChange={(e) => setPickSearch(e.target.value)} />
                    <select className={`${ic} sm:w-44`} value={pickCat} onChange={(e) => setPickCat(e.target.value)}>
                        <option value="">All categories</option>
                        {(cats.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                </div>
                <div className="border border-line rounded-md max-h-56 overflow-auto">
                    {stock.isLoading && <div className="flex justify-center py-6 text-fg-subtle"><Loader2 className="w-4 h-4 animate-spin" /></div>}
                    {!stock.isLoading && grouped.length === 0 && <p className="px-3 py-6 text-center text-sm text-fg-subtle">Nothing in stock matches. Add assets first.</p>}
                    {grouped.map(([cat, list]) => (
                        <div key={cat}>
                            <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle bg-surface-2 sticky top-0">{cat} · {list.length} in stock</p>
                            {list.map((a) => (
                                <label key={a.id} className="flex items-start gap-2.5 px-3 py-2 text-sm hover:bg-surface-2 cursor-pointer">
                                    <input type="checkbox" className="mt-0.5" checked={selected.includes(a.id)} onChange={() => toggle(a.id)} />
                                    <span><b className="font-semibold text-fg">{a.name}</b> <span className="text-fg-muted">· {a.tagNo}{a.serialNo ? ` · SN ${a.serialNo}` : ''}</span></span>
                                </label>
                            ))}
                        </div>
                    ))}
                </div>
                {selected.length > 0 && (
                    <p className="mt-2 text-sm text-emerald-700 bg-emerald-50 rounded-md px-3 py-2">
                        {selected.length} selected: {selected.map(label).join(', ')}
                    </p>
                )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                <div>
                    <Label>3 · Issued on *</Label>
                    <input type="date" className={ic} value={issuedOn} max={todayYmd()} onChange={(e) => setIssuedOn(e.target.value)} />
                </div>
                <div>
                    <Label>Condition at issue</Label>
                    <select className={ic} value={condition} onChange={(e) => setCondition(e.target.value)}>
                        <option value="">Keep as is</option>
                        {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                    </select>
                </div>
            </div>
            <div className="mt-3">
                <Label>Remarks</Label>
                <textarea className={ic} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="Optional" maxLength={1000} />
            </div>

            <div className="flex justify-end gap-3 mt-6">
                <button type="button" onClick={onClose} className="px-4 py-2 text-sm border border-line rounded-md hover:bg-surface-2">Cancel</button>
                <button type="button" disabled={save.isPending} onClick={submit} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md disabled:opacity-60 inline-flex items-center gap-2">
                    {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                    Assign {selected.length || ''} asset{selected.length === 1 ? '' : 's'}
                </button>
            </div>
        </Modal>
    );
}

// ───────────────────── detail, history, actions ─────────────────────
function DetailModal({ id, categories, onClose, onChanged }: { id: string; categories: Category[]; onClose: () => void; onChanged: () => void }) {
    const qc = useQueryClient();
    const [mode, setMode] = useState<'view' | 'edit' | 'return'>('view');
    const q = useQuery({
        queryKey: [...KEY, 'asset', id],
        queryFn: async () => unwrap(await api.get(`/asset-inventory/assets/${id}`)) as InventoryAsset,
    });
    const a = q.data;

    const done = () => { qc.invalidateQueries({ queryKey: KEY }); onChanged(); };

    const statusMut = useMutation({
        mutationFn: async (s: AssetStatus) => unwrap(await api.post(`/asset-inventory/assets/${id}/status`, { status: s })),
        onSuccess: () => { toast.success('Status updated'); done(); },
        onError: (e: any) => toastErr(e, 'Could not change the status'),
    });
    const delMut = useMutation({
        mutationFn: async () => api.delete(`/asset-inventory/assets/${id}`),
        onSuccess: () => { toast.success('Asset deleted'); done(); onClose(); },
        onError: (e: any) => toastErr(e, 'Could not delete the asset'),
    });

    if (q.isLoading || !a) {
        return <Modal title="Asset" onClose={onClose}><div className="flex justify-center py-10 text-fg-subtle"><Loader2 className="w-5 h-5 animate-spin" /></div></Modal>;
    }
    if (mode === 'edit') return <AssetFormModal asset={a} categories={categories} onClose={() => setMode('view')} onSaved={done} />;
    if (mode === 'return') return <ReturnModal asset={a} onClose={() => setMode('view')} onSaved={done} />;

    const neverAssigned = !(a.history || []).some((h) => h.type === 'ASSIGNED');
    const evLabel = (h: NonNullable<InventoryAsset['history']>[number]) =>
        h.type === 'ADDED' ? 'Added to stock'
            : h.type === 'ASSIGNED' ? `Assigned to ${h.employeeName || 'employee'}`
                : h.type === 'RETURNED' ? `Returned by ${h.employeeName || 'employee'}${h.toStatus && h.toStatus !== 'IN_STOCK' ? ` → ${STATUS_LABEL[h.toStatus as AssetStatus] || h.toStatus}` : ''}`
                    : `Status: ${STATUS_LABEL[h.fromStatus as AssetStatus] || h.fromStatus} → ${STATUS_LABEL[h.toStatus as AssetStatus] || h.toStatus}`;

    return (
        <Modal title={`${a.tagNo} · ${a.name}`} onClose={onClose} wide>
            <div className="flex flex-wrap gap-2 mb-4">
                <button type="button" onClick={() => setMode('edit')} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm border border-line rounded-md hover:bg-surface-2"><Pencil className="w-3.5 h-3.5" /> Edit</button>
                {a.status === 'ASSIGNED' && <button type="button" onClick={() => setMode('return')} className="px-3 py-1.5 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md">Return asset</button>}
                {a.status === 'IN_STOCK' && <button type="button" disabled={statusMut.isPending} onClick={() => statusMut.mutate('IN_REPAIR')} className="px-3 py-1.5 text-sm border border-line rounded-md hover:bg-surface-2">Send to repair</button>}
                {a.status === 'IN_REPAIR' && <button type="button" disabled={statusMut.isPending} onClick={() => statusMut.mutate('IN_STOCK')} className="px-3 py-1.5 text-sm border border-line rounded-md hover:bg-surface-2">Back to stock</button>}
                {(a.status === 'IN_STOCK' || a.status === 'IN_REPAIR') && <button type="button" disabled={statusMut.isPending} onClick={() => statusMut.mutate('RETIRED')} className="px-3 py-1.5 text-sm border border-line rounded-md hover:bg-surface-2">Retire</button>}
                {a.status === 'RETIRED' && <button type="button" disabled={statusMut.isPending} onClick={() => statusMut.mutate('IN_STOCK')} className="px-3 py-1.5 text-sm border border-line rounded-md hover:bg-surface-2">Back to stock</button>}
                {a.status !== 'ASSIGNED' && neverAssigned && (
                    <button type="button" disabled={delMut.isPending} onClick={() => { if (window.confirm('Delete this asset permanently? This cannot be undone.')) delMut.mutate(); }} className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm text-red-600 border border-red-100 rounded-md hover:bg-red-50 ml-auto"><Trash2 className="w-3.5 h-3.5" /> Delete</button>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="border border-line rounded-lg p-4">
                    <h4 className="text-xs font-semibold text-fg-muted uppercase tracking-widest mb-3">Details</h4>
                    <dl className="grid grid-cols-[130px_1fr] gap-y-2 text-sm">
                        <dt className="text-fg-muted">Status</dt><dd><Pill status={a.status} /></dd>
                        <dt className="text-fg-muted">Assigned to</dt><dd className="text-fg">{a.assignedTo ? `${a.assignedTo.name} (${a.assignedTo.employeeCode})` : a.status === 'ASSIGNED' ? 'Former employee' : '—'}</dd>
                        {a.status === 'ASSIGNED' && (<><dt className="text-fg-muted">Issued on</dt><dd className="text-fg">{showDate(a.assignedOn)}</dd></>)}
                        <dt className="text-fg-muted">Category</dt><dd className="text-fg">{a.category?.name || '—'}</dd>
                        <dt className="text-fg-muted">Serial / ID no.</dt><dd className="text-fg">{a.serialNo || '—'}</dd>
                        <dt className="text-fg-muted">Condition</dt><dd className="text-fg">{a.condition || '—'}</dd>
                        <dt className="text-fg-muted">Purchased</dt><dd className="text-fg">{showDate(a.purchaseDate)}</dd>
                        <dt className="text-fg-muted">Warranty until</dt><dd className="text-fg">{showDate(a.warrantyUntil)}</dd>
                        {(a.details || []).map((d, i) => (<Fragment key={i}><dt className="text-fg-muted">{d.key}</dt><dd className="text-fg">{d.value || '—'}</dd></Fragment>))}
                        {a.notes && (<><dt className="text-fg-muted">Notes</dt><dd className="text-fg whitespace-pre-line">{a.notes}</dd></>)}
                    </dl>
                </div>
                <div className="border border-line rounded-lg p-4">
                    <h4 className="text-xs font-semibold text-fg-muted uppercase tracking-widest mb-3">History</h4>
                    <ol className="border-l-2 border-line ml-1.5 pl-4 space-y-4">
                        {(a.history || []).map((h) => (
                            <li key={h.id} className="relative">
                                <span className="absolute -left-[22px] top-1.5 w-2.5 h-2.5 rounded-full bg-brand-500" />
                                <p className="text-sm font-semibold text-fg">{evLabel(h)}</p>
                                <p className="text-xs text-fg-muted">{showDate(h.eventDate)}{h.condition ? ` · ${h.condition}` : ''}{h.byName ? ` · by ${h.byName}` : ''}</p>
                                {h.remarks && <p className="text-xs text-fg-2 mt-0.5">{h.remarks}</p>}
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </Modal>
    );
}

function ReturnModal({ asset, onClose, onSaved }: { asset: InventoryAsset; onClose: () => void; onSaved: () => void }) {
    const qc = useQueryClient();
    const [returnedOn, setReturnedOn] = useState(todayYmd());
    const [condition, setCondition] = useState(asset.condition || 'Good');
    const [moveTo, setMoveTo] = useState<'IN_STOCK' | 'IN_REPAIR' | 'RETIRED'>('IN_STOCK');
    const [remarks, setRemarks] = useState('');

    const save = useMutation({
        mutationFn: async () => unwrap(await api.post(`/asset-inventory/assets/${asset.id}/return`, { returnedOn, condition, moveTo, remarks: remarks || undefined })),
        onSuccess: () => { toast.success('Asset returned'); qc.invalidateQueries({ queryKey: KEY }); onSaved(); onClose(); },
        onError: (e: any) => toastErr(e, 'Could not return the asset'),
    });

    return (
        <Modal title={`Return ${asset.tagNo} · ${asset.name}`} onClose={onClose}>
            <p className="text-sm text-fg-muted -mt-2 mb-4">From {asset.assignedTo?.name || 'former employee'}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                    <Label>Returned on *</Label>
                    <input type="date" className={ic} value={returnedOn} min={day(asset.assignedOn) || undefined} max={todayYmd()} onChange={(e) => setReturnedOn(e.target.value)} />
                </div>
                <div>
                    <Label>Condition on return</Label>
                    <select className={ic} value={condition} onChange={(e) => setCondition(e.target.value)}>
                        {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
                    </select>
                </div>
                <div className="sm:col-span-2">
                    <Label>Move the item to</Label>
                    <select className={ic} value={moveTo} onChange={(e) => setMoveTo(e.target.value as any)}>
                        <option value="IN_STOCK">In stock (ready to reassign)</option>
                        <option value="IN_REPAIR">In repair</option>
                        <option value="RETIRED">Retired</option>
                    </select>
                </div>
            </div>
            <div className="mt-3">
                <Label>Remarks</Label>
                <textarea className={ic} rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} maxLength={1000} />
            </div>
            <div className="flex justify-end gap-3 mt-6">
                <button type="button" onClick={onClose} className="px-4 py-2 text-sm border border-line rounded-md hover:bg-surface-2">Cancel</button>
                <button type="button" disabled={save.isPending || !returnedOn} onClick={() => save.mutate()} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md disabled:opacity-60 inline-flex items-center gap-2">
                    {save.isPending && <Loader2 className="w-4 h-4 animate-spin" />} Confirm return
                </button>
            </div>
        </Modal>
    );
}

// ───────────────────────────── categories ─────────────────────────────
function CategoriesModal({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
    const qc = useQueryClient();
    const [name, setName] = useState('');
    const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
    const cats = useQuery({
        queryKey: [...KEY, 'categories'],
        queryFn: async () => (unwrap(await api.get('/asset-inventory/categories')) || []) as Category[],
    });
    const after = () => { qc.invalidateQueries({ queryKey: KEY }); onChanged(); };
    const add = useMutation({
        mutationFn: async () => api.post('/asset-inventory/categories', { name: name.trim() }),
        onSuccess: () => { setName(''); toast.success('Category added'); after(); },
        onError: (e: any) => toastErr(e, 'Could not add the category'),
    });
    const rename = useMutation({
        mutationFn: async () => api.patch(`/asset-inventory/categories/${editing!.id}`, { name: editing!.name.trim() }),
        onSuccess: () => { setEditing(null); toast.success('Category renamed'); after(); },
        onError: (e: any) => toastErr(e, 'Could not rename the category'),
    });
    const del = useMutation({
        mutationFn: async (id: string) => api.delete(`/asset-inventory/categories/${id}`),
        onSuccess: () => { toast.success('Category deleted'); after(); },
        onError: (e: any) => toastErr(e, 'Could not delete the category'),
    });

    return (
        <Modal title="Manage categories" onClose={onClose}>
            <div className="flex gap-2 mb-4">
                <input className={ic} placeholder="New category (e.g. Laptop, Monitor, Mouse)" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) add.mutate(); }} />
                <button type="button" disabled={!name.trim() || add.isPending} onClick={() => add.mutate()} className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md disabled:opacity-60 shrink-0">Add</button>
            </div>
            {cats.isLoading && <div className="flex justify-center py-6 text-fg-subtle"><Loader2 className="w-4 h-4 animate-spin" /></div>}
            {(cats.data || []).length === 0 && !cats.isLoading && <p className="text-sm text-fg-subtle text-center py-4">No categories yet.</p>}
            <ul className="divide-y divide-line border border-line rounded-md">
                {(cats.data || []).map((c) => (
                    <li key={c.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                        {editing?.id === c.id ? (
                            <>
                                <input className={ic} value={editing.name} maxLength={60} autoFocus onChange={(e) => setEditing({ id: c.id, name: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter' && editing.name.trim()) rename.mutate(); if (e.key === 'Escape') setEditing(null); }} />
                                <button type="button" disabled={!editing.name.trim() || rename.isPending} onClick={() => rename.mutate()} className="text-brand-600 font-semibold hover:underline shrink-0">Save</button>
                                <button type="button" onClick={() => setEditing(null)} className="text-fg-muted hover:underline shrink-0">Cancel</button>
                            </>
                        ) : (
                            <>
                                <span className="font-medium text-fg flex-1 min-w-0 truncate">{c.name}</span>
                                <span className="text-xs text-fg-subtle shrink-0">{c.assetCount} item{c.assetCount === 1 ? '' : 's'}</span>
                                <button type="button" onClick={() => setEditing({ id: c.id, name: c.name })} className="text-fg-muted hover:text-brand-600 shrink-0" aria-label={`Rename ${c.name}`}><Pencil className="w-3.5 h-3.5" /></button>
                                <button type="button" disabled={c.assetCount > 0} title={c.assetCount > 0 ? 'Move or delete its assets first' : 'Delete'} onClick={() => del.mutate(c.id)} className="text-fg-subtle hover:text-red-500 disabled:opacity-30 disabled:hover:text-fg-subtle shrink-0" aria-label={`Delete ${c.name}`}><Trash2 className="w-3.5 h-3.5" /></button>
                            </>
                        )}
                    </li>
                ))}
            </ul>
        </Modal>
    );
}