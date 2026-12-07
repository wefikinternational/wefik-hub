'use client';
import { showCredentials, showCredentialsFromResponse } from '@/components/employees/CredentialsDialog';
import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useParams, useRouter } from 'next/navigation';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import EmployeeDocuments from '@/components/ui/EmployeeDocuments';
import EmployeeTimeOffTab from '@/components/employees/EmployeeTimeOffTab';
import EmployeePayHistoryTab from '@/components/employees/EmployeePayHistoryTab';
import EmployeeAssetsTab from '@/components/employees/EmployeeAssetsTab';
import JobChangeModal from '@/components/employees/JobChangeModal';
import CustomFieldsForm from '@/components/ui/CustomFieldsForm';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from 'sonner';
import { formatDate, getAvatarUrl, statusConfig, calculateProfileCompletion, getProfileCompletionHexColor } from '@/lib/utils';
import { ArrowLeft, Mail, Phone, MapPin, Calendar, Briefcase, User, Pencil, Award, DollarSign, FileText, Shield, Key, CheckCircle2, Lock, AlertCircle, X, Loader2, Package } from 'lucide-react';
import Link from 'next/link';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/common/Button';
import NoPermission from '@/components/ui/NoPermission';

const InfoRow = ({ icon: Icon, label, value }: any) => (
	<div className="flex items-start gap-3 py-0.5 sm:py-2 min-w-0">
		<div className="w-7 h-7 bg-surface-3 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
			<Icon className="w-3.5 h-3.5 text-fg-muted" />
		</div>
		<div className="min-w-0 flex-1">
			<p className="text-xs text-fg-subtle truncate">{label}</p>
			<p className="text-sm text-fg font-medium break-words">{value || '—'}</p>
		</div>
	</div>
);


export function EmployeeProfileContent({ employeeId, isProfileMode = false }: { employeeId: string, isProfileMode?: boolean }) {
	const router = useRouter();
	const { canManageEmployees, canEditEmployees } = useEffectiveRole();
	const [activeTab, setActiveTab] = useState('personal');
	const tabsRef = useRef<HTMLDivElement>(null);
	const [isDragging, setIsDragging] = useState(false);
	const [startX, setStartX] = useState(0);
	const [scrollLeft, setScrollLeft] = useState(0);

	const handleMouseDown = (e: React.MouseEvent) => {
		if (!tabsRef.current) return;
		setIsDragging(true);
		setStartX(e.pageX - tabsRef.current.offsetLeft);
		setScrollLeft(tabsRef.current.scrollLeft);
	};

	const handleMouseLeave = () => {
		setIsDragging(false);
	};

	const handleMouseUp = () => {
		setIsDragging(false);
	};

	const handleMouseMove = (e: React.MouseEvent) => {
		if (!isDragging || !tabsRef.current) return;
		e.preventDefault();
		const x = e.pageX - tabsRef.current.offsetLeft;
		const walk = (x - startX) * 2;
		tabsRef.current.scrollLeft = scrollLeft - walk;
	};

	const { user } = useAuth();
	const { isLoading: permsLoading } = usePermissions();
	const qc = useQueryClient();
	const [showResetConfirm, setShowResetConfirm] = useState(false);
	const [resetSendTo, setResetSendTo] = useState<'WORK' | 'PERSONAL' | 'BOTH'>('WORK');
	const [sendToPersonalEmail, setSendToPersonalEmail] = useState(false);

	const resetPasswordMutation = useMutation({
		mutationFn: () => api.post(`/employees/${employeeId}/reset-password`, { sendTo: resetSendTo }),
		onSuccess: (res: any) => {
			const d = res?.data?.data ?? res?.data;
			toast.success(d?.credentialsEmailed ? 'Password reset and emailed.' : 'Password reset.');
			setShowResetConfirm(false);
			showCredentialsFromResponse(res, {}, 'New temporary password');
		},
		onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to reset password'),
	});

	const createAccountMutation = useMutation({
		mutationFn: () => {
			const fd = new FormData();
			fd.append('createAccount', 'true');
			if (sendToPersonalEmail) fd.append('sendToPersonalEmail', 'true');
			return api.patch(`/employees/${employeeId}`, fd);
		},
		onSuccess: (res: any) => {
			toast.success('Login account created.');
			showCredentialsFromResponse(res, {}, 'New employee login');
			qc.invalidateQueries({ queryKey: ['employee', employeeId] });
		},
		onError: (e: any) => toast.error(e.response?.data?.message || 'Failed to create account'),
	});

	const hasAccess = canManageEmployees || user?.employeeId === employeeId;

	const { data, isLoading, isError, error } = useQuery({
		queryKey: ['employee', employeeId],
		queryFn: () => api.get(`/employees/${employeeId}`).then(r => r.data.data || r.data),
		enabled: !permsLoading && hasAccess
	});

	if (permsLoading) return null;

	if (!hasAccess) {
		return <div className="p-6"><NoPermission action="view this employee" /></div>;
	}

	if (isLoading) return (
		<div className="p-6"><div className="h-64 bg-surface-3 rounded-xl animate-pulse" /></div>
	);

	if (isError) {
		return (
			<div className="p-12 text-center flex flex-col items-center justify-center bg-surface rounded-xl shadow-sm border border-line min-h-[400px]">
				<div className="w-16 h-16 bg-surface-2 rounded-full flex items-center justify-center mb-4">
					<User className="w-8 h-8 text-fg-subtle" />
				</div>
				<h3 className="text-xl font-semibold text-fg mb-2">Something went wrong</h3>
				<p className="text-fg-muted max-w-sm">We could not fetch the employee details.</p>
			</div>
		);
	}

	const emp = data;

	if (!emp) return (
		<div className="p-12 text-center flex flex-col items-center justify-center bg-surface rounded-xl shadow-sm border border-line min-h-[400px]">
			<div className="w-16 h-16 bg-surface-2 rounded-full flex items-center justify-center mb-4">
				<User className="w-8 h-8 text-fg-subtle" />
			</div>
			<h3 className="text-xl font-semibold text-fg mb-2">Employee Not Found</h3>
			<p className="text-fg-muted max-w-sm">The employee you are looking for does not exist or has been removed.</p>
		</div>
	);

	const tabs = [
		{ id: 'personal', label: 'Personal Details', icon: User },
		{ id: 'job', label: 'Job Information', icon: Briefcase },
		{ id: 'skills', label: 'Skill & Qualification', icon: Award },
		{ id: 'finance', label: 'Finance', icon: DollarSign },
		{ id: 'emergency', label: 'Emergency Contact', icon: Phone },
		...((isProfileMode || canManageEmployees || canEditEmployees) ? [{ id: 'assets', label: isProfileMode ? 'My Assets' : 'Assets', icon: Package }] : []),
		{ id: 'documents', label: 'Document', icon: FileText },
		{ id: 'timeoff', label: 'Time Off', icon: Calendar },
		{ id: 'history', label: 'Pay History', icon: Briefcase },
		...((canManageEmployees || canEditEmployees) ? [{ id: 'security', label: 'Security', icon: Key }] : []),
		{ id: 'custom_fields', label: 'Custom Field', icon: Shield },
	];

	return (
		<div className="bg-surface-2 min-h-screen pb-10">
			<Topbar title="Employee Details" />
			{/* Top Header Section */}
			<div className="bg-surface border-b border-line">
				<div className='px-4 pt-4'>
					{!isProfileMode && (
						<Link href="/employees" className="inline-flex items-center gap-1.5 text-sm font-medium text-fg-2 hover:text-fg px-4 py-2">
							<ArrowLeft className="w-4 h-4" /> Back to List
						</Link>
					)}
				</div>
				<div className="px-4 sm:px-8 pt-4 pb-4">
					<div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-0 mb-6">
						<div className="flex items-center gap-4">
							<div className="flex flex-col items-center gap-1 shrink-0">
								<div
									className="relative w-[62px] h-[62px] rounded-full flex items-center justify-center"
									style={{ background: `conic-gradient(${getProfileCompletionHexColor(calculateProfileCompletion(emp))} ${calculateProfileCompletion(emp)}%, var(--surface-3) ${calculateProfileCompletion(emp)}%)` }}
								>
									<div className="w-14 h-14 rounded-full border-[3px] border-white overflow-hidden bg-surface">
										<img
											src={emp.profilePhoto || getAvatarUrl(`${emp.firstName} ${emp.lastName}`)}
											alt=""
											className="w-full h-full object-cover"
										/>
									</div>
								</div>
								<span className="text-[10px] font-semibold text-fg-muted uppercase tracking-wide">{calculateProfileCompletion(emp)}%</span>
							</div>
							<div>
								<h1 className="text-xl font-semibold text-fg leading-tight">
									{emp.firstName} {emp.lastName}
									{emp.employeeCode && (
										<span className="text-fg-muted font-normal ml-2 text-lg">({emp.employeeCode})</span>
									)}
								</h1>
								<p className="text-sm text-fg-muted mt-0.5">
									{emp.designation?.name || 'Employee'}
								</p>
							</div>
						</div>

						<div className="flex items-center gap-3 w-full sm:w-auto">
							{(canEditEmployees || user?.employeeId === employeeId) && (
								<Button
									onClick={() => router.push(isProfileMode ? `/profile/edit` : `/employees/${employeeId}/edit`)}
									label='Edit Profile'
									icon={<Pencil className="w-3.5 h-3.5" />}
									className='text-white sm:w-auto w-full'
								/>
							)}
						</div>
					</div>

					{/* Tabs */}
					<div
						ref={tabsRef}
						onMouseDown={handleMouseDown}
						onMouseLeave={handleMouseLeave}
						onMouseUp={handleMouseUp}
						onMouseMove={handleMouseMove}
						className={`flex items-center gap-6 overflow-x-auto w-full pb-1 border-b border-transparent scrollbar-hide ${isDragging ? 'cursor-grabbing select-none' : ''}`}
					>
						{tabs.map(tab => (
							<button
								key={tab.id}
								onClick={() => setActiveTab(tab.id)}
								className={`shrink-0 pb-3 text-sm font-medium transition-colors border-b-2 whitespace-nowrap flex items-center gap-1.5 ${activeTab === tab.id
									? 'border-brand-600 text-brand-600'
									: 'border-transparent text-fg-muted hover:text-fg hover:border-line-strong'
									}`}
							>
								<tab.icon className="w-4 h-4 shrink-0" />
								{tab.label}
							</button>
						))}
					</div>
				</div>
			</div>

			{/* Tab Content */}
			<div className="p-4 sm:p-8">
				{activeTab === 'personal' && (
					<>
						<div className="bg-surface rounded-2xl p-4 sm:p-6 animate-fade-in border border-line shadow-xs">
							<h3 className="text-lg font-semibold text-fg mb-4 sm:mb-6">Personal Details</h3>
							<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-y-4 sm:gap-y-6 gap-x-6 sm:gap-x-10">
								<InfoRow icon={Mail} label="Work Email" value={emp.email} />
								<InfoRow icon={Mail} label="Personal Email" value={emp.personalEmail || "-"} />
								<InfoRow icon={Phone} label="Mobile" value={emp.mobile} />
								<InfoRow icon={User} label="Gender" value={emp.gender} />
								<InfoRow icon={Calendar} label="Date of Birth" value={emp.dob ? formatDate(emp.dob) : "-"} />
								<InfoRow icon={User} label="Marital Status" value={emp.maritalStatus || "-"} />
								<InfoRow icon={User} label="Father's Name" value={emp.fathersName || "-"} />
								<InfoRow icon={User} label="Mother's Name" value={emp.mothersName || "-"} />
								<InfoRow icon={Calendar} label="Work Anniversary" value={emp.joiningDate ? formatDate(emp.joiningDate) : "-"} />
								<InfoRow icon={Mail} label="Language" value={emp.language || "-"} />

								{(emp.address || emp.city) && <InfoRow icon={MapPin} label="Current Address" value={[emp.address, emp.city, emp.state, emp.pincode].filter(Boolean).join(', ')} />}
								{(emp.permanentAddress || emp.permanentCity) && <InfoRow icon={MapPin} label="Permanent Address" value={[emp.permanentAddress, emp.permanentCity, emp.permanentState, emp.permanentPincode].filter(Boolean).join(', ')} />}
							</div>
						</div>

					</>
				)}

				{activeTab === 'skills' && (
					<div className="animate-fade-in">
						{/* Skill & Qualification */}
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<h3 className="text-lg font-semibold text-fg mb-4 sm:mb-6">Skill & Qualification</h3>
							<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-y-4 sm:gap-y-6 gap-x-6 sm:gap-x-10">
								<InfoRow icon={Briefcase} label="Highest Education" value={emp.highestEducation || "-"} />
								<InfoRow icon={Briefcase} label="College/University" value={emp.previousCollege || "-"} />
								<InfoRow icon={Briefcase} label="Previous Company" value={emp.previousCompanyName || "-"} />
								<InfoRow icon={Calendar} label="Years of Experience" value={emp.yearsOfExperience !== null && emp.yearsOfExperience !== undefined ? emp.yearsOfExperience.toString() : "-"} />
								<InfoRow icon={Briefcase} label="Skills" value={emp.skills || "-"} />
							</div>
						</div>
					</div>
				)}

				{activeTab === 'job' && (
					<div className="space-y-4 sm:space-y-6 animate-fade-in">
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<h3 className="text-lg font-semibold text-fg mb-4 sm:mb-6">Job Information</h3>
							<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-y-4 sm:gap-y-6 gap-x-6 sm:gap-x-10">
								<InfoRow icon={Briefcase} label="Employment Type" value={{ 'FULL_TIME': 'Full Time', 'PART_TIME': 'Part Time', 'CONTRACT': 'Contract', 'INTERN': 'Intern' }[emp.employmentType as string] ?? emp.employmentType} />
								<InfoRow icon={Calendar} label="Joining Date" value={formatDate(emp.joiningDate)} />
								<InfoRow icon={MapPin} label="Work Location" value={emp.workLocation} />
								<InfoRow icon={User} label="Reports To" value={emp.reportsTo ? `${emp.reportsTo.firstName} ${emp.reportsTo.lastName}` : null} />
								<InfoRow icon={User} label="Department" value={emp.department?.name || 'No department'} />
								<InfoRow icon={Calendar} label="Probation End" value={emp.probationEnd ? formatDate(emp.probationEnd) : "-"} />
								<InfoRow icon={Calendar} label="Notice Period Start" value={emp.noticePeriodStartDate ? formatDate(emp.noticePeriodStartDate) : "-"} />
								<InfoRow icon={Calendar} label="Notice Period End" value={emp.noticePeriodEndDate ? formatDate(emp.noticePeriodEndDate) : "-"} />
								<InfoRow icon={Calendar} label="Exit Date" value={emp.exitDate ? formatDate(emp.exitDate) : "-"} />
								<InfoRow icon={User} label="Status" value={<span className={`text-xs font-medium px-2 py-0.5 rounded-full ${statusConfig[emp.status]?.color}`}>{statusConfig[emp.status]?.label}</span>} />
							</div>
						</div>

						{/* Direct reports */}
						{emp.reports?.length > 0 && (
							<div className="bg-surface rounded-2xl p-4 sm:p-6 mt-6 border border-line shadow-xs">
								<h3 className="text-[15px]  font-medium text-fg mb-3">Direct Reports ({emp.reports.length})</h3>
								<div className="flex flex-wrap gap-2">
									{emp.reports.map((r: any) => (
										<Link key={r.id} href={`/employees/${r.id}`}
											className="flex items-center gap-2 bg-surface-2 hover:bg-surface-3 border border-line rounded-lg px-3 py-2 transition-colors">
											<img src={r.profilePhoto || getAvatarUrl(`${r.firstName} ${r.lastName}`)} alt="" className="w-6 h-6 rounded-full object-cover" />
											<span className="text-xs font-medium text-fg-2">{r.firstName} {r.lastName}</span>
										</Link>
									))}
								</div>
							</div>
						)}

						{/* Job History */}
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<div className="flex items-center justify-between mb-6">
								<h3 className="text-lg font-semibold text-fg">Job History</h3>
							</div>

							<div className="relative border-l-2 border-line ml-3 md:ml-4 space-y-8">
								{emp.assignments?.length ? emp.assignments.map((assignment: any, index: number) => (
									<div key={assignment.id} className="relative pl-6 md:pl-8 group">
										<div className="absolute -left-[9px] top-1.5 w-4 h-4 rounded-full border-2 border-white bg-brand-500 shadow-sm" />

										<div className="flex flex-col md:flex-row md:items-start justify-between gap-2 mb-2">
											<div>
												<span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-surface-3 text-fg-2 mr-2 uppercase tracking-wide">
													{assignment.reason?.replace(/_/g, ' ')}
												</span>
												<h4 className="text-sm md:text-base font-semibold text-fg inline-block">
													{assignment.designation?.name || 'Employee'}
												</h4>
											</div>
											<div className="text-xs text-fg-muted font-medium md:text-right shrink-0">
												{formatDate(assignment.effectiveFrom)}
												{assignment.effectiveTo ? ` — ${formatDate(assignment.effectiveTo)}` : ' — Present'}
											</div>
										</div>

										<div className="text-sm text-fg-2 grid grid-cols-1 md:grid-cols-2 gap-y-2 mt-3">
											{assignment.department && <div><span className="text-fg-subtle text-xs">Department:</span> {assignment.department.name}</div>}
											{assignment.level && <div><span className="text-fg-subtle text-xs">Level:</span> {assignment.level.code} - {assignment.level.name}</div>}
											{assignment.reportsTo && <div><span className="text-fg-subtle text-xs">Reports to:</span> {assignment.reportsTo.firstName} {assignment.reportsTo.lastName}</div>}
											{assignment.employmentType && <div><span className="text-fg-subtle text-xs">Type:</span> {assignment.employmentType}</div>}
										</div>
										{assignment.notes && (
											<div className="mt-3 text-sm text-fg-muted bg-surface-2 p-3 rounded-lg border border-line">
												{assignment.notes}
											</div>
										)}
									</div>
								)) : (
									<div className="text-sm text-fg-muted pl-6">No historical job assignments recorded.</div>
								)}
							</div>
						</div>
					</div>
				)}

				{activeTab === 'finance' && (
					<div className="animate-fade-in">
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<h3 className="text-lg font-semibold text-fg mb-4 sm:mb-6">Finance</h3>
							<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-y-4 sm:gap-y-6 gap-x-6 sm:gap-x-10">
								<InfoRow icon={Briefcase} label="PAN No" value={emp.panNo || "-"} />
								<InfoRow icon={Briefcase} label="Aadhar No" value={emp.aadharNo || "-"} />
								<InfoRow icon={Briefcase} label="UAN No" value={emp.uanNo || "-"} />
								<InfoRow icon={User} label="Bank Name" value={emp.bankName || "-"} />
								<InfoRow icon={User} label="Account Holder Name" value={emp.bankAccountName || "-"} />
								<InfoRow icon={Briefcase} label="Bank Account Number" value={emp.bankAccountNumber || "-"} />
								<InfoRow icon={Briefcase} label="Bank IFSC Code" value={emp.bankIfsc || "-"} />
								<InfoRow icon={MapPin} label="Bank Branch" value={emp.bankAccountBranch || "-"} />
								<InfoRow icon={Briefcase} label="Hourly Rate" value={emp.hourlyRate !== null && emp.hourlyRate !== undefined ? `₹${emp.hourlyRate}` : "-"} />
							</div>
						</div>
					</div>
				)}

				{activeTab === 'emergency' && (
					<div className="animate-fade-in">
						<div className="bg-surface rounded-2xl p-4 sm:p-6 border border-line shadow-xs">
							<h3 className="text-lg font-semibold text-fg mb-4 sm:mb-6">Emergency Contact</h3>
							{emp.emergencyContacts && emp.emergencyContacts.length > 0 ? (
								<div className="space-y-4">
									{emp.emergencyContacts.map((contact: any, index: number) => (
										<div key={index} className="border border-line rounded-lg p-4 sm:p-6 bg-surface-2/30">
											<div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-y-4 sm:gap-y-6 gap-x-6 sm:gap-x-10">
												<InfoRow icon={User} label="Contact Name" value={contact.name} />
												<InfoRow icon={Phone} label="Relationship" value={contact.relation} />
												<InfoRow icon={Phone} label="Contact Phone" value={contact.phone?.replace(/^(undefined\s*)+/, '')} />
											</div>
										</div>
									))}
								</div>
							) : (
								<div className="text-center py-8">
									<p className="text-fg-muted">No emergency contact information added</p>
								</div>
							)}
						</div>
					</div>
				)}

				{activeTab === 'assets' && (isProfileMode || canManageEmployees || canEditEmployees) && (
					<EmployeeAssetsTab employeeId={employeeId} mode="view" self={isProfileMode} />
				)}

				{activeTab === 'custom_fields' && (
					<div className="bg-surface rounded-2xl p-4 sm:p-6 animate-fade-in border border-line shadow-xs">
						<CustomFieldsForm resource="Employee" entityId={employeeId} readOnly={true} />
					</div>
				)}

				{activeTab === 'security' && (canManageEmployees || canEditEmployees) && (
					<div className="bg-surface rounded-2xl p-4 sm:p-6 animate-fade-in space-y-6 border border-line shadow-xs">
						<div className="flex items-center justify-between border-b border-line pb-4">
							<div>
								<h3 className="text-lg font-semibold text-fg">Security & Account Access</h3>
								<p className="text-xs text-fg-muted mt-1">Manage user account credentials and password resets</p>
							</div>
						</div>

						<div className="border border-line rounded-xl p-5 bg-surface-2/50 space-y-4">
							<div className="flex items-center justify-between">
								<div className="flex items-center gap-3">
									<div className="w-10 h-10 bg-brand-50 rounded-xl flex items-center justify-center text-brand-600">
										<Key className="w-5 h-5" />
									</div>
									<div>
										<h4 className="text-sm font-semibold text-fg">Login Account</h4>
										<p className="text-xs text-fg-muted">
											{emp.user ? `Account created (${emp.user.email})` : 'No login account created yet'}
										</p>
									</div>
								</div>
								{emp.user ? (
									<span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
										<CheckCircle2 className="w-3.5 h-3.5" /> Active Account
									</span>
								) : (
									<span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
										<AlertCircle className="w-3.5 h-3.5" /> No Account
									</span>
								)}
							</div>

							{!emp.user ? (
								<div className="pt-3 border-t border-line/60 space-y-3">
									<div className="flex items-center gap-2">
										<input
											type="checkbox"
											id="sendToPersonal"
											checked={sendToPersonalEmail}
											onChange={e => setSendToPersonalEmail(e.target.checked)}
											className="rounded border-line-strong text-brand-600 focus:ring-brand-500 w-4 h-4 cursor-pointer"
										/>
										<label htmlFor="sendToPersonal" className="text-xs text-fg-2 cursor-pointer">
											Also send login credentials to personal email ({emp.personalEmail || 'N/A'})
										</label>
									</div>
									<Button
										onClick={() => createAccountMutation.mutate()}
										disabled={createAccountMutation.isPending}
										label={createAccountMutation.isPending ? 'Creating Account…' : 'Create User Account'}
										icon={<Key className="w-4 h-4" />}
										className="text-white text-xs py-2"
									/>
								</div>
							) : (
								<div className="pt-3 border-t border-line/60 flex items-center justify-between gap-4">
									<div>
										<p className="text-xs font-medium text-fg-2">Reset Password</p>
										<p className="text-xs text-fg-muted">Create a new temporary password (shown to you once)</p>
									</div>
									<Button
										onClick={() => setShowResetConfirm(true)}
										loading={resetPasswordMutation.isPending}
										label={resetPasswordMutation.isPending ? 'Resetting…' : 'Reset Password'}
										icon={<Lock className="w-3.5 h-3.5" />}
										className="text-xs py-1.5 bg-surface hover:bg-surface-2 text-fg-2 border border-line-strong"
									/>
								</div>
							)}
						</div>
					</div>
				)}

				{activeTab === 'timeoff' && <EmployeeTimeOffTab employeeId={employeeId} />}

				{activeTab === 'documents' && (
					<div className="bg-surface rounded-2xl p-4 sm:p-6 animate-fade-in border border-line shadow-xs">
						<h3 className="text-lg font-semibold text-fg mb-4 sm:mb-6">Document</h3>
						<EmployeeDocuments employeeId={employeeId} canUpload={canEditEmployees || user?.employeeId === employeeId} />
					</div>
				)}

				{activeTab === 'history' && <EmployeePayHistoryTab employeeId={employeeId} />}

				{['salary', 'performance'].includes(activeTab) && (
					<div className="bg-surface rounded-xl border border-line p-8 sm:p-12 text-center animate-fade-in">
						<h3 className="text-lg font-semibold text-fg mb-2">Coming Soon</h3>
						<p className="text-fg-muted">This section is currently under development.</p>
					</div>
				)}

				<JobChangeModal />

				{showResetConfirm && (
					<div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4" onClick={() => !resetPasswordMutation.isPending && setShowResetConfirm(false)}>
						<div className="bg-surface rounded-md w-full max-w-md p-6 animate-scale-up border border-line relative" onClick={e => e.stopPropagation()}>
							<button
								onClick={() => !resetPasswordMutation.isPending && setShowResetConfirm(false)}
								className="absolute right-4 top-4 p-1 hover:bg-surface-2 rounded-lg text-fg-subtle hover:text-fg-2 transition-colors cursor-pointer"
							>
								<X className="w-4 h-4" />
							</button>
							<div className="flex items-center gap-3 mb-4">
								<div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0 text-rose-600">
									<Key className="w-5 h-5" />
								</div>
								<div>
									<h3 className="text-fg font-semibold text-base leading-snug">Reset Employee Password</h3>
									<p className="text-fg-muted text-xs mt-0.5">New temporary password for {emp.firstName} {emp.lastName}; shown to you once, old sessions end</p>
								</div>
							</div>

							<div className="py-3 border-t border-b border-line space-y-3 my-4">
								<label className="block text-xs font-semibold text-fg-2">If email is set up, also email it to:</label>
								<div className="space-y-2">
									<label className="flex items-center gap-2.5 cursor-pointer text-xs text-fg-2 bg-surface-2 p-2.5 rounded-lg border border-line/60 hover:bg-surface-3/80 transition-colors">
										<input
											type="radio"
											name="resetSendTo"
											value="WORK"
											checked={resetSendTo === 'WORK'}
											onChange={() => setResetSendTo('WORK')}
											className="text-brand-600 focus:ring-brand-500"
										/>
										<div>
											<span className="font-medium text-fg">Work Email</span>
											<span className="block text-[11px] text-fg-muted">{emp.email || 'N/A'}</span>
										</div>
									</label>
									{emp.personalEmail && (
										<label className="flex items-center gap-2.5 cursor-pointer text-xs text-fg-2 bg-surface-2 p-2.5 rounded-lg border border-line/60 hover:bg-surface-3/80 transition-colors">
											<input
												type="radio"
												name="resetSendTo"
												value="PERSONAL"
												checked={resetSendTo === 'PERSONAL'}
												onChange={() => setResetSendTo('PERSONAL')}
												className="text-brand-600 focus:ring-brand-500"
											/>
											<div>
												<span className="font-medium text-fg">Personal Email</span>
												<span className="block text-[11px] text-fg-muted">{emp.personalEmail}</span>
											</div>
										</label>
									)}
									{emp.personalEmail && (
										<label className="flex items-center gap-2.5 cursor-pointer text-xs text-fg-2 bg-surface-2 p-2.5 rounded-lg border border-line/60 hover:bg-surface-3/80 transition-colors">
											<input
												type="radio"
												name="resetSendTo"
												value="BOTH"
												checked={resetSendTo === 'BOTH'}
												onChange={() => setResetSendTo('BOTH')}
												className="text-brand-600 focus:ring-brand-500"
											/>
											<div>
												<span className="font-medium text-fg">Both Emails</span>
												<span className="block text-[11px] text-fg-muted">Work ({emp.email}) & Personal ({emp.personalEmail})</span>
											</div>
										</label>
									)}
								</div>
							</div>

							<div className="flex gap-2.5 mt-6 w-full">
								<button
									onClick={() => setShowResetConfirm(false)}
									disabled={resetPasswordMutation.isPending}
									className="flex-1 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2 py-2 font-medium disabled:opacity-50"
								>
									Cancel
								</button>
								<Button
									onClick={() => {
										resetPasswordMutation.mutate();
									}}
									loading={resetPasswordMutation.isPending}
									disabled={resetPasswordMutation.isPending}
									label={resetPasswordMutation.isPending ? 'Resetting…' : 'Reset Password'}
									className="flex-1 text-white text-sm py-2 bg-red-600 hover:bg-red-700"
								/>
							</div>
						</div>
					</div>
				)}
			</div>
		</div >
	);
}