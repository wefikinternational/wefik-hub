'use client';

import { X, Clock, AlertCircle, AlertTriangle, Users, Star, LogIn, LogOut, Info, FileText, Edit3, Contact, XIcon, WifiOff } from 'lucide-react';
import { format } from 'date-fns';
import { getAvatarUrl } from '@/lib/utils';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import { Button } from '../common/Button';

interface Props {
	isOpen: boolean;
	onClose: () => void;
	record: any;
	user: any;
	myEmployeeData: any;
	date: Date;
	canEditAttendance?: boolean;
	onEdit?: () => void;
	onResolveConflict?: (action: 'MARK_PRESENT' | 'MARK_ABSENT') => void;
}

export default function AttendanceDetailsModal({ isOpen, onClose, record, user, myEmployeeData, date, canEditAttendance, onEdit, onResolveConflict }: Props) {
	const { systemRole } = useEffectiveRole();
	const hasEditAccess = canEditAttendance || systemRole === 'HR_MANAGER' || systemRole === 'ORG_ADMIN';
	const canViewIp = hasEditAccess || systemRole === 'REPORTING_MANAGER';

	if (!isOpen) return null;

	const clockIn = record?.checkIn && !isNaN(new Date(record.checkIn).getTime()) ? new Date(record.checkIn) : null;
	const clockOut = record?.checkOut && !isNaN(new Date(record.checkOut).getTime()) ? new Date(record.checkOut) : null;

	let hoursStr = '0h 0m';
	if (record?.totalMinutes) {
		hoursStr = `${Math.floor(record.totalMinutes / 60)}h ${record.totalMinutes % 60}m`;
	} else if (clockIn && clockOut) {
		const diff = (clockOut.getTime() - clockIn.getTime()) / (1000 * 60);
		hoursStr = `${Math.floor(diff / 60)}h ${Math.floor(diff % 60)}m`;
	} else if (clockIn && !clockOut) {
		const diff = (Date.now() - clockIn.getTime()) / (1000 * 60);
		hoursStr = `${Math.floor(diff / 60)}h ${Math.floor(diff % 60)}m`;
	}

	return (
		<div className="fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[120] p-4 " onClick={onClose}>
			<div className="bg-surface animate-scale-up rounded-md w-full max-w-5xl flex flex-col overflow-hidden max-h-[95dvh] border border-line shadow-xs" onClick={e => e.stopPropagation()}>
				{/* Header */}
				<div className="px-4 sm:px-6 py-4 sm:py-5 flex items-start justify-between bg-surface gap-4 shrink-0 z-10 border-b border-line">
					<div>
						<h2 className="text-lg sm:text-xl font-semibold text-fg">Attendance Details</h2>
						<div className="flex flex-wrap items-center gap-2 mt-1.5">
							<p className="text-xs sm:text-sm text-fg-muted font-medium">
								{format(date, 'EEEE, dd MMM yyyy')}
							</p>
							{(user?.isMe || user?.id === myEmployeeData?.userId || user?.employeeId === myEmployeeData?.id || !user?.firstName) && (
								<span className="px-2 py-0.5 rounded bg-brand-50 text-brand-600 text-[10px] font-semibold">It's you</span>
							)}
						</div>
					</div>
					<div className="flex items-center gap-2 shrink-0">
						<button onClick={onClose} className="p-2 -mr-2 text-fg-subtle hover:text-fg-2 hover:bg-surface-3 rounded-lg transition-colors">
							<X className="w-5 h-5" />
						</button>
					</div>
				</div>

				{/* Scrollable Body */}
				<div className="p-4 sm:p-6 bg-surface overflow-y-auto flex-1">
					<div className="flex flex-col gap-4 sm:gap-6 max-w-5xl mx-auto">
						{/* Employee Header */}
						<div className="bg-surface border border-line rounded-xl p-4 flex flex-col md:flex-row md:items-center gap-4 sm:gap-6">
							<div className="flex items-center gap-3 sm:gap-4 min-w-[200px] shrink-0">
								<img
									src={user?.profilePhoto || getAvatarUrl(`${user?.firstName || ''} ${user?.lastName || ''}`.trim() || user?.name || '')}
									alt=""
									className="w-12 h-12 rounded-full object-cover shrink-0"
								/>
								<div className="min-w-0">
									<div className="flex items-center gap-2">
										<h3 className="text-[15px]  font-medium text-fg truncate">
											{user?.firstName ? `${user.firstName} ${user.lastName}` : user?.name}
										</h3>
									</div>
									<p className="text-sm text-fg-muted truncate">
										{user?.department?.name || user?.designation?.name || (!user?.firstName && myEmployeeData?.designation?.name)}
									</p>
								</div>
							</div>
							<div className="hidden md:block w-px h-10 bg-surface-3 shrink-0"></div>
							<div className="grid grid-cols-1 sm:grid-cols-3 md:flex md:flex-nowrap items-center gap-3 sm:gap-4 w-full md:w-auto md:flex-1 min-w-0">
								<div className="w-full md:w-auto md:flex-1 bg-surface rounded-lg p-3 border border-line flex items-center gap-2 lg:gap-3 min-w-0">
									<div className="bg-brand-50 p-2 rounded-md shrink-0"><Contact className="w-4 h-4 text-brand-500" /></div>
									<div className="min-w-0">
										<p className="text-[11px] text-fg-muted font-medium mb-0.5 leading-none truncate">Employee ID</p>
										<p className="text-sm font-semibold text-fg leading-none truncate">{user?.employeeCode || '-'}</p>
									</div>
								</div>
								<div className="w-full md:w-auto md:flex-1 bg-surface rounded-lg p-3 border border-line flex items-center gap-2 lg:gap-3 min-w-0">
									<div className="bg-brand-50 p-2 rounded-md shrink-0"><Users className="w-4 h-4 text-brand-500" /></div>
									<div className="min-w-0">
										<p className="text-[11px] text-fg-muted font-medium mb-0.5 leading-none truncate">Department</p>
										<p className="text-sm font-semibold text-fg leading-none truncate">{user?.department?.name || 'Not Assigned'}</p>
									</div>
								</div>
								<div className="w-full md:w-auto md:flex-1 bg-surface rounded-lg p-3 border border-line flex items-center gap-2 lg:gap-3 min-w-0">
									<div className="bg-brand-50 p-2 rounded-md shrink-0"><Clock className="w-4 h-4 text-brand-500" /></div>
									<div className="min-w-0">
										<p className="text-[11px] text-fg-muted font-medium mb-0.5 leading-none truncate">Shift</p>
										<p className="text-sm font-semibold text-fg leading-none truncate">{record?.shiftName || record?.shift?.name}</p>
									</div>
								</div>
							</div>
						</div>

						{record?.status === 'PRESENT_ON_LEAVE' && hasEditAccess && (
							<div className="bg-red-50 border border-red-100 rounded-lg p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
								<div className="flex items-start gap-3">
									<AlertCircle className="w-5 h-5 text-red-600 mt-0.5" />
									<div>
										<h4 className="text-sm font-semibold text-red-900">Conflict Detected</h4>
										<p className="text-xs text-red-700 mt-0.5">This employee checked in on an approved leave day. How would you like to resolve this?</p>
									</div>
								</div>
								<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
									<button
										onClick={() => onResolveConflict?.('MARK_PRESENT')}
										className="flex-1 sm:flex-none text-xs font-semibold px-4 py-2 bg-surface text-emerald-600 border border-emerald-200 cursor-pointer hover:bg-emerald-50 rounded-md transition-colors whitespace-nowrap"
									>
										Withdraw Leave (Mark Present)
									</button>
									<button
										onClick={() => onResolveConflict?.('MARK_ABSENT')}
										className="flex-1 sm:flex-none text-xs font-semibold px-4 py-2 bg-red-600 text-white hover:bg-red-700 rounded-md cursor-pointer transition-colors whitespace-nowrap"
									>
										Reject Check-in (Mark Absent)
									</button>
								</div>
							</div>
						)}

						{record?.status === 'PRESENT_ON_REJECTED_LEAVE' && hasEditAccess && (
							<div className="bg-orange-50 border border-orange-100 rounded-lg p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
								<div className="flex items-start gap-3">
									<AlertTriangle className="w-5 h-5 text-orange-600 mt-0.5" />
									<div>
										<h4 className="text-sm font-semibold text-orange-900">Suspected Fraud: Checked in on Rejected Leave</h4>
										<p className="text-xs text-orange-700 mt-0.5">This employee checked in on a day their leave request was rejected. Verify their Check-in IP address below.</p>
									</div>
								</div>
								<div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0 w-full md:w-auto">
									<button
										onClick={() => onResolveConflict?.('MARK_ABSENT')}
										className="flex-1 sm:flex-none text-xs font-semibold px-4 py-2 bg-red-600 text-white hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap"
									>
										Reject Check-in (Mark Absent)
									</button>
								</div>
							</div>
						)}

						<div className="grid grid-cols-1 md:grid-cols-2 gap-6">
							{/* Left Panel */}
							<div className="bg-gradient-to-br from-brand-50/40 to-surface rounded-xl p-5 md:p-6 border border-brand-100/50 flex flex-col justify-between">
								<h3 className="font-semibold text-brand-600 text-sm mb-6">Attendance Summary</h3>

								<div className="flex flex-col items-center mb-6">
									<div className="w-36 h-36 relative">
										<ResponsiveContainer width="100%" height="100%">
											<PieChart>
												<Pie
													data={[{ value: 100 }]}
													cx="50%" cy="50%" innerRadius={55} outerRadius={68}
													dataKey="value" stroke="none"
												>
													<Cell fill="#8b5cf6" />
												</Pie>
											</PieChart>
										</ResponsiveContainer>
										<div className="absolute inset-0 flex flex-col items-center justify-center">
											<span className="text-2xl font-semibold text-fg">{hoursStr.split(' ')[0]} <span className="text-xl font-semibold">{hoursStr.split(' ')[1]}</span></span>
											<span className="text-[11px] text-fg-muted font-medium mt-1">Total Hours</span>
										</div>
									</div>
								</div>

								<div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
									<div className="rounded-lg p-3 sm:p-4 border border-line bg-surface/60 backdrop-blur-sm flex flex-col justify-between min-h-[90px]">
										<div className="flex items-center gap-2">
											<LogIn className="w-3.5 h-3.5 text-emerald-500" />
											<p className="text-xs font-semibold text-fg-2">Clock In</p>
										</div>
										<div className="mt-3">
											<p className="text-sm font-semibold text-fg">{clockIn ? format(clockIn, 'hh:mm a') : '—'}</p>
											{clockIn && <span className={`inline-block mt-1.5 px-2 py-0.5 rounded text-[10px] font-semibold ${record?.lateMark
												? 'bg-rose-50 text-rose-600'
												: 'bg-emerald-50 text-emerald-600'
												}`}>
												{record?.lateMark ? 'Late' : 'On Time'}
											</span>}
										</div>
									</div>
									<div className="rounded-lg p-3 sm:p-4 border border-line bg-surface/60 backdrop-blur-sm flex flex-col justify-between min-h-[90px]">
										<div className="flex items-center gap-2">
											<LogOut className="w-3.5 h-3.5 text-orange-500" />
											<p className="text-xs font-semibold text-fg-2">Clock Out</p>
										</div>
										<div className="mt-3">
											<p className={`text-sm font-semibold ${!clockOut ? 'text-fg' : 'text-fg'}`}>
												{record?.note?.includes('Auto clock-out') ? 'Did not clock out' : clockOut ? format(clockOut, 'hh:mm a') : '—'}
											</p>
											{!clockOut && clockIn && <span className="inline-block mt-1.5 px-2 py-0.5 rounded bg-orange-50 text-orange-600 text-[10px] font-semibold">Pending</span>}
										</div>
									</div>
								</div>

								{record?.note && (
									<div className="rounded-lg p-4 border border-line bg-surface/60 backdrop-blur-sm flex items-start gap-2">
										<Star className="w-4 h-4 text-amber-400 shrink-0" fill="currentColor" />
										<div className="-mt-0.5">
											<p className="text-xs font-semibold text-fg">Note</p>
											<p className="text-[11px] text-fg-muted mt-0.5">{record.note}</p>
										</div>
									</div>
								)}
							</div>

							{/* Right Panel */}
							<div className="bg-surface rounded-xl p-5 md:p-6 border border-line flex flex-col">
								<h3 className="font-semibold text-fg text-sm mb-6">Activity Timeline</h3>
								<div className="relative pl-7 space-y-8 before:absolute before:inset-0 before:ml-[11px] before:-translate-x-px before:h-full before:w-px before:bg-surface-3 mt-2">
									{/* Clock In Node */}
									{clockIn && (
										<div className="relative">
											<div className="absolute left-[-20px] w-1.5 h-1.5 bg-emerald-400 rounded-full mt-2.5 z-10" />
											<div className="flex items-start gap-3">
												<div className="w-7 h-7 rounded bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
													<LogIn className="w-3.5 h-3.5" />
												</div>
												<div>
													<div className="flex items-center gap-2">
														<p className="text-sm font-semibold text-fg">Clock In</p>
														{(record?.shiftName || record?.shift?.name) && (
															<span className="bg-emerald-50 text-emerald-700 text-[10px] px-2 py-0.5 rounded font-semibold">
																{record.shiftName || record.shift.name}
															</span>
														)}
													</div>
													<div className="flex flex-col mt-0.5 gap-1 text-[11px] font-medium">
														<span className="flex items-center gap-1.5 text-fg-muted"><Clock className="w-3 h-3" /> {format(clockIn, 'EEE, dd MMM yyyy hh:mm a')}</span>
														{canViewIp && record.checkInIp && (
															<div className="flex items-center">
																<span className="flex items-center gap-1 font-mono text-fg-muted bg-surface-2 border border-line px-1.5 py-0.5 rounded text-[10px]">
																	IP: {record.checkInIp}
																</span>
															</div>
														)}
													</div>
												</div>
											</div>
										</div>
									)}

									{/* Clock Out Node */}
									{clockOut && (
										<div className="relative">
											<div className="absolute left-[-20px] w-1.5 h-1.5 bg-orange-400 rounded-full mt-2.5 z-10" />
											<div className="flex items-start gap-3">
												<div className="w-7 h-7 rounded bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
													<LogOut className="w-3.5 h-3.5" />
												</div>
												<div>
													<div className="flex items-center gap-2">
														<p className="text-sm font-semibold text-fg">Clock Out</p>
														{record?.note?.includes('Auto clock-out') && (
															<span className="bg-orange-50 text-orange-700 text-[10px] px-2 py-0.5 rounded font-semibold">
																Auto
															</span>
														)}
													</div>
													<div className="flex flex-col mt-0.5 gap-1 text-[11px] font-medium">
														<span className="flex items-center gap-1.5 text-fg-muted"><Clock className="w-3 h-3" /> {format(clockOut, 'EEE, dd MMM yyyy hh:mm a')}</span>
														{canViewIp && record.checkOutIp && (
															<div className="flex items-center">
																<span className="flex items-center gap-1 font-mono text-fg-muted bg-surface-2 border border-line px-1.5 py-0.5 rounded text-[10px]">
																	IP: {record.checkOutIp}
																</span>
															</div>
														)}
													</div>
												</div>
											</div>
										</div>
									)}

									{!clockIn && (
										<div className="text-sm text-fg-muted italic ml-2">No activity recorded for this date.</div>
									)}

									{record?.note && (
										<div className="relative">
											<div className="absolute left-[-20px] w-1.5 h-1.5 bg-brand-400 rounded-full mt-2.5 z-10" />
											<div className="flex items-start gap-3">
												<div className="w-7 h-7 rounded bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
													<FileText className="w-3.5 h-3.5" />
												</div>
												<div>
													<p className="text-sm font-semibold text-fg mb-1.5 mt-0.5">System Note</p>
													<div className="text-[11px] text-brand-700 bg-brand-50 p-3 rounded-lg leading-relaxed font-medium">
														{record.note}
													</div>
												</div>
											</div>
										</div>
									)}
								</div>
							</div>
						</div>
					</div>
				</div>

				{/* Fixed Footer */}

				<div className="px-4 sm:px-6 py-4 bg-surface border-t border-line shrink-0 z-10">
					<div className="bg-brand-50/50 border border-brand-100 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
						<div className="flex items-start gap-3">
							<div className="w-8 h-8 rounded-full bg-surface flex items-center justify-center border border-brand-200 shrink-0 shadow-sm">
								<Info className="w-4 h-4 text-brand-600" />
							</div>
							<div>
								<h4 className="text-sm font-semibold text-fg">Need to make changes?</h4>
								<p className="text-xs text-fg-2 mt-0.5">{hasEditAccess ? "Click Edit to modify attendance details for this day." : "Contact HR "}</p>
							</div>
						</div>
						<div className='flex flex-col sm:flex-row gap-3 sm:gap-4 w-full sm:w-auto'>
							<Button
								onClick={onClose}
								className='w-full sm:w-auto text-fg-2 text-sm hover:bg-surface-3 bg-surface border border-line justify-center'
								icon={<XIcon className="w-4 h-4" />}
								label='Close'
							/>

							{hasEditAccess && onEdit && (
								<Button
									onClick={onEdit}
									className='w-full sm:w-auto text-white py-1 border-1 text-sm justify-center'
									icon={<Edit3 className="w-4 h-4" />}
									label='Edit'
								/>
							)}
						</div>
					</div>
				</div>
			</div>
		</div>
	);
}
