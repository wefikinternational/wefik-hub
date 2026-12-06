'use client';
import { useState, useRef, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { openApiFile } from '@/lib/open-file';
import { Check, X as XIcon, Clock, Receipt, Filter, Plus, FileText, UploadCloud, ScanLine, ShieldCheck, Image as ImageIcon, Eye, ArrowUp, ArrowDown, Wallet, CheckCircle2, ClipboardList, PieChart } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/common/Button';
import { format } from 'date-fns';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';
import Textarea from '@/components/ui/Textarea';
import Pagination from '@/components/ui/Pagination';
import { PieChart as RechartsPieChart, Pie, Cell, Tooltip } from 'recharts';

export default function MyExpensesPage() {
    const qc = useQueryClient();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });

    // Form state
    const [amount, setAmount] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
    const [description, setDescription] = useState('');
    const [receiptUrl, setReceiptUrl] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [viewingExpense, setViewingExpense] = useState<any>(null);
    const [page, setPage] = useState(1);

    const [summaryFilter, setSummaryFilter] = useState('this_month');
    const [categoryFilter, setCategoryFilter] = useState('this_month');

    const filterOptions = [
        { value: 'this_month', label: 'This Month' },
        { value: 'last_month', label: 'Last Month' },
        { value: 'this_year', label: 'This Year' }
    ];

    useEffect(() => {
        if (viewingExpense || isModalOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [viewingExpense, isModalOpen]);

    const { data: expenses = [], isLoading } = useQuery({
        queryKey: ['my-expenses'],
        queryFn: () => api.get('/expenses/my').then(r => r.data?.data || r.data),
    });

    const { data: categories = [] } = useQuery({
        queryKey: ['expense-categories'],
        queryFn: () => api.get('/expenses/categories').then(r => r.data?.data || r.data),
    });

    const submitMutation = useMutation({
        mutationFn: (data: any) => api.post('/expenses', data),
        onSuccess: () => {
            toast.success('Expense claim submitted');
            setIsModalOpen(false);
            setAmount('');
            setDescription('');
            setReceiptUrl('');
            qc.invalidateQueries({ queryKey: ['my-expenses'] });
            qc.invalidateQueries({ queryKey: ['expenses-stats'] });
        },
        onError: (err: any) => toast.error(err.response?.data?.message || 'Failed to submit claim')
    });

    const uploadMutation = useMutation({
        mutationFn: async (file: File) => {
            // Artificial delay for UX so the loader is visible
            await new Promise(resolve => setTimeout(resolve, 800));

            const formData = new FormData();
            formData.append('file', file);
            const res = await api.post('/expenses/upload-receipt', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            return res.data?.data?.url || res.data?.url;
        },
        onSuccess: (url) => {
            setReceiptUrl(url);
            toast.success('Receipt uploaded successfully');
        },
        onError: (err: any) => {
            toast.error(err.response?.data?.message || 'Failed to upload receipt');
        }
    });

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            uploadMutation.mutate(e.target.files[0]);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!categoryId) return toast.error('Please select a category');
        if (!amount || isNaN(Number(amount))) return toast.error('Valid amount required');

        submitMutation.mutate({ categoryId, amount: Number(amount), date, description, receiptUrl });
    };

    const [limit, setLimit] = useState(10);
    const totalPages = Math.max(1, Math.ceil(expenses.length / limit));
    const paginatedExpenses = expenses.slice((page - 1) * limit, page * limit);

    // Compute stats
    const now = new Date();
    const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    const pendingExpenses = expenses.filter((e: any) => e.status === 'PENDING');
    const pendingCount = pendingExpenses.length;
    const pendingAmount = pendingExpenses.reduce((sum: number, e: any) => sum + Number(e.amount), 0);

    const approvedAllTimeExpenses = expenses.filter((e: any) => e.status === 'APPROVED' || e.status === 'REIMBURSED');
    const approvedCount = approvedAllTimeExpenses.length;
    const approvedAmount = approvedAllTimeExpenses.reduce((sum: number, e: any) => sum + Number(e.amount), 0);

    const reimbursedExpenses = expenses.filter((e: any) => e.status === 'REIMBURSED');
    const reimbursedCount = reimbursedExpenses.length;
    const reimbursedAmount = reimbursedExpenses.reduce((sum: number, e: any) => sum + Number(e.amount), 0);

    const rejectedExpenses = expenses.filter((e: any) => e.status === 'REJECTED');
    const rejectedCount = rejectedExpenses.length;
    const rejectedAmount = rejectedExpenses.reduce((sum: number, e: any) => sum + Number(e.amount), 0);

    const thisMonthSpent = expenses.filter((e: any) => (e.status === 'APPROVED' || e.status === 'REIMBURSED') && new Date(e.createdAt || e.date).getMonth() === now.getMonth() && new Date(e.createdAt || e.date).getFullYear() === now.getFullYear()).reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const lastMonthSpent = expenses.filter((e: any) => (e.status === 'APPROVED' || e.status === 'REIMBURSED') && new Date(e.createdAt || e.date).getMonth() === lastMonthDate.getMonth() && new Date(e.createdAt || e.date).getFullYear() === lastMonthDate.getFullYear()).reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const spentGrowth = lastMonthSpent > 0 ? Math.round(((thisMonthSpent - lastMonthSpent) / lastMonthSpent) * 100) : (thisMonthSpent > 0 ? 100 : 0);

    const filterExpensesByTime = (expList: any[], filterValue: string) => {
        return expList.filter(e => {
            const d = new Date(e.createdAt || e.date);
            if (filterValue === 'this_month') {
                return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
            }
            if (filterValue === 'last_month') {
                return d.getMonth() === lastMonthDate.getMonth() && d.getFullYear() === lastMonthDate.getFullYear();
            }
            if (filterValue === 'this_year') {
                return d.getFullYear() === now.getFullYear();
            }
            return true;
        });
    };

    const summaryExpenses = filterExpensesByTime(expenses, summaryFilter);
    const categoryExpenses = filterExpensesByTime(expenses, categoryFilter);

    const summaryTotalSpent = summaryExpenses.filter(e => e.status === 'APPROVED' || e.status === 'REIMBURSED').reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const summaryReimbursedAmount = summaryExpenses.filter(e => e.status === 'REIMBURSED').reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const summaryApprovedAmount = summaryExpenses.filter(e => e.status === 'APPROVED').reduce((sum: number, e: any) => sum + Number(e.amount), 0);
    const summaryPendingAmount = summaryExpenses.filter(e => e.status === 'PENDING').reduce((sum: number, e: any) => sum + Number(e.amount), 0);

    const categoryTotals = categoryExpenses.reduce((acc: any, exp: any) => {
        if (!exp.category?.name) return acc;
        acc[exp.category.name] = (acc[exp.category.name] || 0) + Number(exp.amount);
        return acc;
    }, {});

    const sortedCategories = Object.entries(categoryTotals)
        .map(([name, value]) => ({ name, value: value as number }))
        .sort((a, b) => b.value - a.value);

    const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#f97316', '#64748b'];

    const recentReimbursements = expenses
        .filter((e: any) => e.status === 'REIMBURSED')
        .sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 3);

    return (
        <div>
            <Topbar title="My Expenses" breadcrumb={['Expenses', 'My Claims']} />
            <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">

                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h1 className="text-xl font-bold text-gray-900 tracking-tight">Expense Claims</h1>
                        <p className="text-sm text-gray-500 mt-1">Track and submit your business expenses.</p>
                    </div>
                    <Button
                        label="Submit Expense"
                        onClick={() => setIsModalOpen(true)}
                        icon={<Plus className="w-4 h-4" />}
                        className="bg-brand-600 hover:bg-brand-700 text-white w-full sm:w-auto justify-center"
                    />
                </div>

                {/* Top Stats Cards */}
                {expenses.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* Pending */}
                        <div className="bg-white rounded-md p-5 border border-gray-100 flex items-start gap-4 ">
                            <div className="w-12 h-12 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                                <ClipboardList className="w-6 h-6" />
                            </div>
                            <div>
                                <p className="text-xs text-gray-500 font-medium">Pending</p>
                                <h3 className="text-xl font-bold text-gray-900 mt-1">{pendingCount}</h3>
                                <p className="text-sm font-medium text-gray-700 mt-1">{INR(pendingAmount)}</p>
                                <p className="text-[10px] text-gray-400 mt-1">Awaiting approval</p>
                            </div>
                        </div>

                        {/* Approved */}
                        <div className="bg-white rounded-md p-5 border border-gray-100 flex items-start gap-4">
                            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                <CheckCircle2 className="w-6 h-6" />
                            </div>
                            <div>
                                <p className="text-xs text-gray-500 font-medium">Approved</p>
                                <h3 className="text-xl font-bold text-gray-900 mt-1">{approvedCount}</h3>
                                <p className="text-sm font-medium text-gray-700 mt-1">{INR(approvedAmount)}</p>
                                <p className="text-[10px] text-gray-400 mt-1">All time</p>
                            </div>
                        </div>

                        {/* Reimbursed */}
                        <div className="bg-white rounded-md p-5 border border-gray-100 flex items-start gap-4">
                            <div className="w-12 h-12 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                                <Wallet className="w-6 h-6" />
                            </div>
                            <div>
                                <p className="text-xs text-gray-500 font-medium">Reimbursed</p>
                                <h3 className="text-xl font-bold text-gray-900 mt-1">{reimbursedCount}</h3>
                                <p className="text-sm font-medium text-gray-700 mt-1">{INR(reimbursedAmount)}</p>
                                <p className="text-[10px] text-gray-400 mt-1">Paid to you</p>
                            </div>
                        </div>

                        {/* Rejected */}
                        <div className="bg-white rounded-md p-5 border border-gray-100 flex items-start gap-4">
                            <div className="w-12 h-12 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                                <XIcon className="w-6 h-6" />
                            </div>
                            <div>
                                <p className="text-xs text-gray-500 font-medium">Rejected</p>
                                <h3 className="text-xl font-bold text-gray-900 mt-1">{rejectedCount}</h3>
                                <p className="text-xs text-gray-500 mt-1">Total: {INR(rejectedAmount)}</p>
                            </div>
                        </div>
                    </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                    {/* Left Column - Main Table */}
                    <div className={`space-y-6 ${expenses.length === 0 ? 'lg:col-span-3' : 'lg:col-span-2'}`}>
                        {isLoading ? (
                            <div className="flex justify-center p-10"><span className="loader"></span></div>
                        ) : expenses.length === 0 ? (
                            <div className="bg-white rounded-md p-10 text-center border border-gray-100">
                                <Receipt className="w-10 h-10 mx-auto text-gray-300 mb-3" />
                                <h3 className="text-gray-900 font-medium">No expenses found</h3>
                                <p className="text-gray-500 text-sm mt-1">You haven't submitted any expense claims yet.</p>
                            </div>
                        ) : (
                            <div className="bg-white border border-gray-100 rounded-md overflow-hidden overflow-x-auto scrollbar-none">
                                <table className="min-w-full divide-y divide-gray-200">
                                    <thead className="bg-gray-50">
                                        <tr>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Amount</th>
                                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                                            <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="bg-white divide-y divide-gray-200">
                                        {paginatedExpenses?.map((exp: any) => (
                                            <tr key={exp.id}>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                                                    {format(new Date(exp.date), 'dd MMM yyyy')}
                                                </td>
                                                <td className="px-6 py-4 text-sm text-gray-900">
                                                    <span className="font-medium">{exp.category?.name}</span>
                                                    {exp.description && <p className="text-gray-500 text-xs mt-0.5 truncate max-w-[200px] sm:max-w-[300px]">{exp.description}</p>}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">
                                                    {INR(exp.amount)}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap">
                                                    {exp.status === 'PENDING' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800"><Clock className="w-3 h-3" /> Pending</span>}
                                                    {exp.status === 'APPROVED' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800"><Check className="w-3 h-3" /> Approved</span>}
                                                    {exp.status === 'REIMBURSED' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800"><Check className="w-3 h-3" /> Reimbursed</span>}
                                                    {exp.status === 'REJECTED' && <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800"><XIcon className="w-3 h-3" /> Rejected</span>}
                                                    {exp.payrollMonth && <span className="block mt-1 text-xs text-gray-400">Processed {format(new Date(exp.payrollYear, exp.payrollMonth - 1), 'MMM yyyy')}</span>}
                                                </td>
                                                <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                                                    <button
                                                        onClick={() => setViewingExpense(exp)}
                                                        className="text-brand-600 hover:text-brand-700 font-semibold"
                                                    >
                                                        View
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                                <Pagination
                                    page={page}
                                    totalPages={totalPages}
                                    setPage={setPage}
                                    limit={limit}
                                    setLimit={setLimit}
                                    totalItems={expenses.length}
                                />
                            </div>
                        )}
                    </div>

                    {/* Right Column - Sidebar Stats */}
                    {expenses.length > 0 && (
                        <div className="space-y-6">
                            {/* Expense Summary */}
                            <div className="bg-white rounded-md p-5 border border-gray-100">
                                <div className="flex flex-wrap justify-between items-center mb-5 gap-2">
                                    <h3 className="font-bold text-gray-900 text-sm xl:text-base whitespace-nowrap">Expense Summary</h3>
                                    <Select required options={filterOptions} value={summaryFilter} onChange={setSummaryFilter} className="w-28 xl:w-32 shrink-0" triggerClassName="!h-8 !text-xs w-full" />
                                </div>
                                <div className="space-y-4">
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-500 text-sm">Total Spent</span>
                                        <span className="font-semibold text-gray-900">{INR(summaryTotalSpent)}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-500 text-sm">Reimbursed</span>
                                        <span className="font-semibold text-gray-900">{INR(summaryReimbursedAmount)}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-500 text-sm">Approved</span>
                                        <span className="font-semibold text-gray-900">{INR(summaryApprovedAmount)}</span>
                                    </div>
                                    <div className="flex justify-between items-center">
                                        <span className="text-gray-500 text-sm">Pending</span>
                                        <span className="font-semibold text-gray-900">{INR(summaryPendingAmount)}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Top Categories */}
                            <div className="bg-white rounded-md p-5 border border-gray-100">
                                <div className="flex flex-wrap justify-between items-center mb-5 gap-2">
                                    <h3 className="font-bold text-gray-900 text-sm xl:text-base whitespace-nowrap">Top Categories</h3>
                                    <Select required options={filterOptions} value={categoryFilter} onChange={setCategoryFilter} className="w-28 xl:w-32 shrink-0" triggerClassName="!h-8 !text-xs w-full" />
                                </div>

                                {sortedCategories.length > 0 ? (
                                    <div className="flex items-center justify-between min-w-0">
                                        <div className="w-24 h-24 relative shrink-0">
                                            <RechartsPieChart width={96} height={96}>
                                                <Pie
                                                    data={sortedCategories}
                                                    cx={48}
                                                    cy={48}
                                                    innerRadius={28}
                                                    outerRadius={44}
                                                    paddingAngle={2}
                                                    dataKey="value"
                                                    stroke="none"
                                                >
                                                    {sortedCategories.map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip formatter={(value: number) => INR(value)} />
                                            </RechartsPieChart>
                                        </div>
                                        <div className="flex-1 min-w-0 pl-4 space-y-3">
                                            {sortedCategories.slice(0, 4).map((cat, i) => {
                                                const total = sortedCategories.reduce((s, c) => s + c.value, 0);
                                                const percent = Math.round((cat.value / total) * 100);
                                                return (
                                                    <div key={cat.name} className="flex justify-between items-center text-xs gap-2 min-w-0">
                                                        <div className="flex flex-col min-w-0 flex-1">
                                                            <div className="flex items-center gap-1.5 min-w-0">
                                                                <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: COLORS[i % COLORS.length] }}></div>
                                                                <div className="text-gray-500 truncate">{cat.name}</div>
                                                            </div>
                                                            <div className="text-[10px] text-gray-400 ml-3.5 mt-0.5 truncate">{INR(cat.value)}</div>
                                                        </div>
                                                        <div className="font-medium text-gray-700 shrink-0">{percent}%</div>
                                                    </div>
                                                )
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="text-center text-gray-500 text-sm py-4">No data</div>
                                )}
                            </div>

                            {/* Recent Reimbursements */}
                            <div className="bg-white rounded-md p-5 border border-gray-100">
                                <div className="flex flex-wrap justify-between items-center mb-5 gap-2">
                                    <h3 className="font-bold text-gray-900 text-sm xl:text-base whitespace-nowrap">Recent Reimbursements</h3>
                                    <button className="text-xs text-brand-600 font-semibold hover:text-brand-700 shrink-0">View All</button>
                                </div>

                                {recentReimbursements.length > 0 ? (
                                    <div className="space-y-4">
                                        {recentReimbursements.map((exp: any) => (
                                            <div key={exp.id} className="flex justify-between items-center">
                                                <div>
                                                    <p className="text-sm font-semibold text-gray-900">{exp.category?.name || 'Expense'}</p>
                                                    <p className="text-xs text-gray-500 mt-0.5">{format(new Date(exp.date), 'dd MMM yyyy')}</p>
                                                </div>
                                                <div className="text-right flex flex-col items-end">
                                                    <p className="text-sm font-semibold text-gray-900">{INR(exp.amount)}</p>
                                                    <span className="inline-block mt-1 px-1.5 py-0.5 bg-emerald-50 text-emerald-600 text-[10px] font-medium rounded">Paid</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="text-center text-gray-500 text-sm py-4">No recent reimbursements</div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Submit Modal */}
                {isModalOpen && (
                    <div className="relative z-50">
                        <div className="fixed inset-0 z-50 bg-black/40" aria-hidden="true" onClick={() => setIsModalOpen(false)} />
                        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
                            <div className="mx-auto w-full max-w-3xl rounded-none sm:rounded-md bg-white relative z-10 overflow-hidden min-h-screen sm:min-h-0 my-0 sm:my-8 flex flex-col">
                                <div className="flex justify-between items-center px-4 sm:px-8 py-4 sm:py-5 border-b border-gray-100 bg-white">
                                    <h2 className="text-lg sm:text-xl font-bold text-gray-900">Submit New Claim</h2>
                                    <button type="button" onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600 bg-gray-50 hover:bg-gray-100 p-2 rounded-full transition-colors"><XIcon className="w-5 h-5" /></button>
                                </div>
                                <form onSubmit={handleSubmit} className="p-4 sm:p-8 flex flex-col flex-1">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-10">
                                        {/* Left Column */}
                                        <div className="space-y-6">
                                            <div className="flex items-center gap-3 mb-4">
                                                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                                                    <FileText className="w-5 h-5" />
                                                </div>
                                                <h3 className="text-base font-bold text-gray-900">Basic Information</h3>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-700 mb-2">Date of Expense <span className="text-red-500">*</span></label>
                                                    <Input type="date" required value={date} onChange={e => setDate(e.target.value)} className="!py-2.5" />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-700 mb-2">Expense Category <span className="text-red-500">*</span></label>
                                                    <Select
                                                        options={categories.map((c: any) => ({ value: c.id, label: c.name }))}
                                                        value={categoryId}
                                                        onChange={setCategoryId}
                                                        placeholder="Select category"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-gray-700 mb-2">Amount (₹) <span className="text-red-500">*</span></label>
                                                <Input type="number" step="0.01" required value={amount} onChange={e => setAmount(e.target.value)} className="!py-2.5" placeholder="0.00" />
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-gray-700 mb-2">Description / Purpose <span className="text-red-500">*</span></label>
                                                <Textarea required rows={4} value={description} onChange={e => setDescription(e.target.value)} className="!py-3" placeholder="What was this expense for?" />
                                                <p className="text-right text-[10px] text-gray-400 mt-1.5 font-medium">{description.length} / 250</p>
                                            </div>
                                        </div>

                                        {/* Right Column */}
                                        <div className="space-y-6">
                                            <div className="flex items-center gap-3 mb-4">
                                                <div className="p-2 bg-indigo-50 text-indigo-600 rounded-lg">
                                                    <ImageIcon className="w-5 h-5" />
                                                </div>
                                                <div>
                                                    <h3 className="text-base font-bold text-gray-900 leading-tight">Upload Receipt</h3>
                                                    <p className="text-xs text-gray-500 mt-0.5">Attach invoice, bill or any proof of payment</p>
                                                </div>
                                            </div>

                                            <div
                                                className="border-2 border-dashed border-indigo-200 rounded-md bg-[#F8F9FF] p-4 flex flex-col items-center justify-center text-center cursor-pointer hover:bg-indigo-50/50 transition-colors"
                                                onClick={() => fileInputRef.current?.click()}
                                            >
                                                {uploadMutation.isPending ? (
                                                    <div className="flex flex-col items-center">
                                                        <div className="w-8 h-8 border-4 border-indigo-200 border-t-indigo-500 rounded-full animate-spin mb-3"></div>
                                                        <p className="text-sm font-medium text-gray-700">Uploading...</p>
                                                    </div>
                                                ) : receiptUrl ? (
                                                    <div className="flex flex-col items-center">
                                                        <Check className="w-12 h-12 text-emerald-500 mb-4" />
                                                        <p className="text-sm font-medium text-gray-900 mb-1">Receipt uploaded!</p>
                                                        <p className="text-xs text-brand-600 font-medium hover:underline cursor-pointer" onClick={(e) => { e.stopPropagation(); setReceiptUrl(''); }}>Remove / Replace</p>
                                                    </div>
                                                ) : (
                                                    <>
                                                        <UploadCloud className="w-12 h-12 text-indigo-500 mb-4" />
                                                        <p className="text-sm font-bold text-gray-700 mb-1">Drag & drop your file here</p>
                                                        <p className="text-sm text-gray-500 mb-4">or</p>
                                                        <div className="px-5 py-2 bg-white border border-indigo-200 text-indigo-600 text-sm font-bold rounded-lg hover:bg-gray-50 transition-colors">Browse Files</div>
                                                        <p className="text-xs text-gray-400 mt-5 font-medium">Supports: JPG, PNG, PDF (Max. 10MB)</p>
                                                    </>
                                                )}
                                                <input
                                                    type="file"
                                                    ref={fileInputRef}
                                                    onChange={handleFileChange}
                                                    className="hidden"
                                                    accept="image/jpeg, image/png, application/pdf"
                                                />
                                            </div>

                                        </div>
                                    </div>

                                    <div className="mt-auto sm:mt-10 pt-6 sm:border-t border-gray-100 flex flex-col-reverse sm:flex-row justify-end gap-3">
                                        <Button label="Cancel" type="button" onClick={() => setIsModalOpen(false)} className="w-full sm:w-auto !bg-white !text-gray-700 border border-gray-300 hover:!bg-gray-50 px-6 py-2.5 font-semibold justify-center" />
                                        <Button label="Submit Claim" type="submit" loading={submitMutation.isPending} disabled={submitMutation.isPending} className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-2.5 font-semibold shadow-sm justify-center" />
                                    </div>
                                </form>
                            </div>
                        </div>
                    </div>
                )}

                {/* View Expense Modal */}
                {viewingExpense && (
                    <div className="relative z-50">
                        <div className="fixed inset-0 z-50 bg-black/30" aria-hidden="true" onClick={() => setViewingExpense(null)} />
                        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-0 sm:p-4 overflow-y-auto">
                            <div className="mx-auto w-full max-w-lg rounded-none sm:rounded-md bg-white shadow-xl relative z-10 flex flex-col min-h-screen sm:min-h-0 sm:max-h-[90vh]">
                                <div className="flex justify-between items-center p-4 sm:p-6 border-b border-gray-100 shrink-0">
                                    <div>
                                        <h3 className="text-lg font-bold text-gray-900">Expense Details</h3>
                                        <p className="text-sm text-gray-500">
                                            {viewingExpense.department?.name || 'Department N/A'}
                                            {(viewingExpense.department?.costCenter) && ` • ${viewingExpense.department.costCenter}`}
                                        </p>
                                    </div>
                                    <button type="button" onClick={() => setViewingExpense(null)} className="text-gray-400 hover:text-gray-500"><XIcon className="w-5 h-5" /></button>
                                </div>
                                <div className="p-4 sm:p-6 overflow-y-auto flex-1">
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-4 sm:gap-x-6 text-sm">
                                        <div>
                                            <p className="text-xs text-gray-500 font-medium mb-1">Amount</p>
                                            <p className="font-bold text-brand-600 text-lg">{INR(viewingExpense.amount)}</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-gray-500 font-medium mb-1">Date</p>
                                            <p className="text-gray-900">{format(new Date(viewingExpense.date), 'dd MMM yyyy')}</p>
                                        </div>
                                        <div>
                                            <p className="text-xs text-gray-500 font-medium mb-1">Category</p>
                                            <p className="text-gray-900">{viewingExpense.category?.name}</p>
                                        </div>
                                        <div className="col-span-2">
                                            <p className="text-xs text-gray-500 font-medium mb-1">Description</p>
                                            <p className="text-gray-700 bg-gray-50 p-3 rounded border border-gray-100 min-h-[60px]">
                                                {viewingExpense.description || 'No description provided.'}
                                            </p>
                                        </div>
                                        <div className="col-span-2">
                                            <p className="text-xs text-gray-500 font-medium mb-1">Status</p>
                                            <div>
                                                {viewingExpense.status === 'PENDING' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800">Pending</span>}
                                                {viewingExpense.status === 'APPROVED' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800">Approved</span>}
                                                {viewingExpense.status === 'REIMBURSED' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">Reimbursed</span>}
                                                {viewingExpense.status === 'REJECTED' && <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-100 text-rose-800">Rejected</span>}
                                            </div>
                                            {viewingExpense.rejectionReason && (
                                                <p className="text-xs text-rose-600 mt-2"><span className="font-semibold">Reason:</span> {viewingExpense.rejectionReason}</p>
                                            )}
                                        </div>
                                        {viewingExpense.receiptUrl && (
                                            <div className="col-span-2 mt-4 space-y-2">
                                                <p className="text-xs text-gray-500 font-medium mb-1">Attached Receipt</p>
                                                <button type="button" onClick={() => openApiFile(viewingExpense.receiptUrl).catch(() => toast.error('Could not open receipt'))} className="text-brand-600 hover:underline text-sm font-medium flex items-center gap-1">
                                                    <FileText className="w-4 h-4" /> attachment
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className="p-4 border-t border-gray-100 flex justify-end bg-gray-50 shrink-0 rounded-b">
                                    <Button
                                        label="Close"
                                        onClick={() => setViewingExpense(null)}
                                        className="!bg-white !text-gray-600 border border-gray-300 hover:!bg-gray-100 px-4"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
