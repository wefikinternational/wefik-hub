'use client';
import Textarea from '@/components/ui/Textarea';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Save, FileText, Trash2, UploadCloud, AlertTriangle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import Select from '@/components/ui/Select';
import { differenceInCalendarDays } from 'date-fns';
import api from '@/lib/api';
import Input from '@/components/ui/Input';

interface HRApplyLeaveModalProps {
	isOpen: boolean;
	onClose: () => void;
}

export function HRApplyLeaveModal({ isOpen, onClose }: HRApplyLeaveModalProps) {
	const qc = useQueryClient();
	const [selectedEmployee, setSelectedEmployee] = useState('');

	const [form, setForm] = useState({
		leaveType: '',
		fromDate: '',
		toDate: '',
		isHalfDay: false,
		session: 'FIRST_HALF',
		reason: '',
	});
	const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
	const [error, setError] = useState('');

	// Fetch employees
	const { data: employeesData } = useQuery({
		queryKey: ['employees', 'basic'],
		queryFn: async () => {
			const res = await api.get('/employees?limit=1000');
			return res.data?.data || res.data || [];
		},
		enabled: isOpen,
	});

	// Fetch selected employee's balances
	const { data: balancesData } = useQuery({
		queryKey: ['leave-balances', selectedEmployee],
		queryFn: async () => {
			const res = await api.get(`/leaves/balances/${selectedEmployee}`);
			return res.data?.data || res.data || [];
		},
		enabled: !!selectedEmployee && isOpen,
	});

	const { data: policiesData } = useQuery({
		queryKey: ['leave-policies'],
		queryFn: async () => {
			const res = await api.get('/leaves/policies');
			return res.data?.data || res.data || [];
		},
		enabled: isOpen,
	});

	const balances = balancesData || [];
	const policies = policiesData || [];

	const days = form.isHalfDay
		? 0.5
		: form.fromDate && form.toDate
			? differenceInCalendarDays(new Date(form.toDate), new Date(form.fromDate)) + 1
			: 0;

	const selectedBalanceInfo = balances.find((b: any) => b.leaveType === form.leaveType);
	const availableBalance = selectedBalanceInfo?.balance ?? 0;

	const mutation = useMutation({
		mutationFn: async (formData: FormData) => {
			const token = localStorage.getItem('accessToken');
			const res = await fetch('/api/v1/leaves/apply', {
				method: 'POST',
				headers: { 'Authorization': `Bearer ${token}` },
				body: formData
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.message || 'Failed to apply leave');
			return data;
		},
		onSuccess: () => {
			toast.success('Leave applied successfully');
			qc.invalidateQueries({ queryKey: ['leave-requests'] });
			handleClose();
		},
		onError: (err: any) => {
			setError(err.message || 'An error occurred while applying for leave');
		}
	});

	const isCompensatory = (type: string) => {
		if (!type) return false;
		const t = type.toLowerCase();
		return t.includes('comp');
	};

	const handleApply = () => {
		if (!selectedEmployee) { setError('Please select an employee'); return; }
		if (!form.leaveType) { setError('Please select a leave type'); return; }
		if (!form.reason.trim()) { setError('Reason is required'); return; }
		if (!form.fromDate) { setError('Please select a date'); return; }

		const isComp = isCompensatory(form.leaveType);
		if (!isComp) {
			if (availableBalance === 0) {
				setError('Employee has 0 days available for this leave type.');
				return;
			}
			if (days > availableBalance) {
				setError(`Cannot apply for ${days} days. Only ${availableBalance} days available.`);
				return;
			}
		}

		setError('');

		const formData = new FormData();
		formData.append('employeeId', selectedEmployee);
		formData.append('leaveType', form.leaveType);
		if (form.isHalfDay) formData.append('isHalfDay', 'true');
		formData.append('fromDate', form.fromDate);
		formData.append('toDate', form.toDate || form.fromDate);
		if (form.isHalfDay) formData.append('session', form.session);
		formData.append('reason', form.reason);

		selectedFiles.forEach(file => formData.append('files', file));

		mutation.mutate(formData);
	};

	const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
		const files = Array.from(e.target.files || []);
		if (!files.length) return;
		if (files.some(f => f.size > 5 * 1024 * 1024)) {
			setError('Each file size must be less than 5MB');
			return;
		}
		setError('');
		setSelectedFiles(prev => [...prev, ...files]);
		if (e.target) e.target.value = '';
	};

	const removeFile = (index: number) => {
		setSelectedFiles(prev => prev.filter((_, i) => i !== index));
	};

	const toggleHalfDay = (v: boolean) => {
		setForm(f => ({
			...f, isHalfDay: v,
			toDate: v ? f.fromDate : f.toDate,
		}));
	};

	const handleClose = () => {
		setSelectedEmployee('');
		setForm({ leaveType: '', fromDate: '', toDate: '', isHalfDay: false, session: 'FIRST_HALF', reason: '' });
		setSelectedFiles([]);
		setError('');
		onClose();
	};

	if (!isOpen) return null;

	const ic = "";

	return (
		<div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
			<div className="bg-white animate-scale-up rounded-md w-full max-w-lg flex flex-col max-h-[80vh] overflow-hidden">
				<div className="flex items-center justify-between p-6 border-b border-gray-100 shrink-0">
					<h2 className="text-base font-semibold text-gray-900">Apply Leave on Behalf</h2>
					<button onClick={handleClose} className="p-1 hover:bg-gray-100 rounded-lg"><X className="w-4 h-4" /></button>
				</div>

				<div className="p-6 overflow-y-auto flex-1 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
					<div className="space-y-4">
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-1.5">Select Employee *</label>
							<Select
								value={selectedEmployee}
								onChange={val => {
									setSelectedEmployee(val);
									setError('');
								}}
								placeholder="-- Choose Employee --"
								options={employeesData?.map((emp: any) => ({
									value: emp.id,
									label: `${emp.firstName} ${emp.lastName} (${emp.department?.name || 'No Dept'})`
								})) || []}
							/>
						</div>

						{/* Leave type */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-1.5">Leave Type *</label>
							<Select
								value={form.leaveType}
								onChange={(val) => {
									setForm(f => ({ ...f, leaveType: val }));
									if (selectedEmployee) {
										const b = balances.find((x: any) => x.leaveType === val);
										const isComp = isCompensatory(val);
										if (!isComp && (!b || b.balance === 0)) setError(`Employee has 0 days available for ${val.replace('_', ' ')}`);
										else setError('');
									}
								}}
								placeholder="Select Leave Type"
								options={policies.map((p: any) => {
									if (!selectedEmployee) return { value: p.leaveType, label: p.leaveType.replace('_', ' ') };
									const isComp = isCompensatory(p.leaveType);
									if (isComp) return { value: p.leaveType, label: `${p.leaveType.replace('_', ' ')} (No Balance Deduction)` };
									const b = balances.find((x: any) => x.leaveType === p.leaveType);
									return {
										value: p.leaveType,
										label: `${p.leaveType.replace('_', ' ')} (${b?.balance ?? 0} days available)`
									};
								})}
							/>
						</div>

						{/* Full day / Half day toggle */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-1.5">Duration</label>
							<div className="flex gap-2">
								{[
									{ v: false, label: 'Full Day(s)' },
									{ v: true, label: 'Half Day' },
								].map(opt => (
									<button key={String(opt.v)}
										onClick={() => toggleHalfDay(opt.v)}
										className={`flex-1 py-2 rounded-lg border text-sm font-medium transition-all ${form.isHalfDay === opt.v
											? 'border-brand-500 bg-brand-50 text-brand-700'
											: 'border-gray-200 text-gray-600 hover:border-gray-300'
											}`}>
										{opt.label}
									</button>
								))}
							</div>
						</div>

						{/* Date(s) */}
						{form.isHalfDay ? (
							<div>
								<label className="block text-sm font-medium text-gray-700 mb-1.5">Date *</label>
								<Input type="date" value={form.fromDate}
									onChange={e => setForm(f => ({ ...f, fromDate: e.target.value, toDate: e.target.value }))}
									className={ic} />
							</div>
						) : (
							<div className="grid grid-cols-2 gap-3">
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1.5">From *</label>
									<Input type="date" value={form.fromDate}
										onChange={e => setForm(f => ({ ...f, fromDate: e.target.value, toDate: f.toDate < e.target.value ? e.target.value : f.toDate }))}
										className={ic} />
								</div>
								<div>
									<label className="block text-sm font-medium text-gray-700 mb-1.5">To *</label>
									<Input type="date" value={form.toDate} min={form.fromDate}
										onChange={e => setForm(f => ({ ...f, toDate: e.target.value }))}
										className={ic} />
								</div>
							</div>
						)}

						{/* Session selector — only for half day */}
						{form.isHalfDay && (
							<div>
								<label className="block text-sm font-medium text-gray-700 mb-1.5">Session</label>
								<div className="grid grid-cols-2 gap-2">
									{[
										{ v: 'FIRST_HALF', label: 'First Half', sub: 'Morning session' },
										{ v: 'SECOND_HALF', label: 'Second Half', sub: 'Afternoon session' },
									].map(s => (
										<button key={s.v}
											onClick={() => setForm(f => ({ ...f, session: s.v }))}
											className={`text-left px-3 py-2.5 rounded-lg border text-sm transition-all ${form.session === s.v
												? 'border-brand-500 bg-brand-50'
												: 'border-gray-200 hover:border-gray-300'
												}`}>
											<p className={`font-medium ${form.session === s.v ? 'text-brand-700' : 'text-gray-800'}`}>{s.label}</p>
											<p className="text-xs text-gray-400 mt-0.5">{s.sub}</p>
										</button>
									))}
								</div>
							</div>
						)}

						{/* Summary pill */}
						{selectedEmployee && form.leaveType && (days > 0 || form.isHalfDay) && form.fromDate && (
							<div className={`flex items-center justify-between rounded-lg px-4 py-3 text-sm ${!isCompensatory(form.leaveType) && days > availableBalance
								? 'bg-red-50 border border-red-200'
								: 'bg-brand-50 border border-brand-100'
								}`}>
								<div className="flex items-center gap-2">
									<span className="font-semibold text-gray-900">
										{form.isHalfDay ? '0.5 day' : `${days} day${days > 1 ? 's' : ''}`}
									</span>
									{form.isHalfDay && (
										<span className="text-xs bg-brand-100 text-brand-700 px-2 py-0.5 rounded-full font-medium">
											{form.session === 'FIRST_HALF' ? 'First Half' : 'Second Half'}
										</span>
									)}
								</div>
								{!isCompensatory(form.leaveType) ? (
									<span className={`text-xs font-medium ${days > availableBalance ? 'text-red-600' : 'text-brand-600'}`}>
										{availableBalance} days available
									</span>
								) : (
									<span className="text-xs font-medium text-brand-600">
										No Balance Deduction
									</span>
								)}
							</div>
						)}

						{/* Reason */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-1.5">Reason <span className="text-red-500">*</span></label>
							<Textarea value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))}
								rows={3} placeholder="Required — provide reason for your leave request"
								className="resize-none" />
						</div>

						{/* Attachments */}
						<div>
							<label className="block text-sm font-medium text-gray-700 mb-1.5">Attachments (Optional)</label>
							<div className="space-y-3">
								{selectedFiles.map((file, idx) => (
									<div key={idx} className="flex items-center justify-between p-3 bg-gray-50 border border-gray-200 rounded-lg">
										<div className="flex items-center gap-3 min-w-0">
											<FileText className="w-4 h-4 text-brand-500 shrink-0" />
											<div className="min-w-0 flex-1">
												<p className="text-xs font-medium text-gray-900 truncate">{file.name}</p>
												<p className="text-[10px] text-gray-500">{(file.size / 1024).toFixed(1)} KB</p>
											</div>
										</div>
										<button onClick={() => removeFile(idx)} className="text-gray-400 hover:text-red-500 p-1 shrink-0 ml-2">
											<Trash2 className="w-4 h-4" />
										</button>
									</div>
								))}

								<div>
									<Input type="file" id="hr-leave-attachment" multiple className="hidden" onChange={handleFileSelect} accept=".pdf,.png,.jpg,.jpeg" />
									<label htmlFor="hr-leave-attachment" className="flex items-center justify-center gap-2 w-full py-2.5 border-2 border-dashed border-gray-300 rounded-lg text-sm text-gray-600 hover:border-brand-500 hover:text-brand-600 cursor-pointer transition-colors bg-gray-50/50 hover:bg-brand-50/50">
										<UploadCloud className="w-4 h-4" />
										Click to attach document(s)
									</label>
									<p className="text-[11px] text-gray-400 text-center mt-1.5">Supported formats: PDF, JPG, PNG (Max 5MB each)</p>
								</div>
							</div>
						</div>

						{error && (
							<div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2.5 text-sm">
								<AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
								<p>{error}</p>
							</div>
						)}
					</div>
				</div>

				<div className="flex gap-3 p-6 border-t border-gray-100 bg-gray-50/50 shrink-0">
					<button
						onClick={handleApply}
						disabled={!selectedEmployee || !form.leaveType || !form.fromDate || (form.isHalfDay ? false : !form.toDate || days <= 0) || !form.reason.trim() || mutation.isPending}
						className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-medium py-2.5 rounded-lg transition-colors">
						{mutation.isPending ? (
							<>
								<Loader2 className="w-4 h-4 animate-spin" />
								Submitting…
							</>
						) : (
							<>
								<Save className="w-4 h-4" />
								Submit Request
							</>
						)}
					</button>
					<button onClick={handleClose}
						className="px-4 py-2.5 border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 bg-white">
						Cancel
					</button>
				</div>
			</div>
		</div>
	);
}
