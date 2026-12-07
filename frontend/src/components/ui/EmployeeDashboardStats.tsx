'use client';
import { useState } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { Clock, Check, LogIn, LogOut, ArrowRight, ArrowRightCircle, ArrowLeftCircle, Calendar, MoreVertical } from 'lucide-react';
import { format } from 'date-fns';
import { CheckinConfirm } from '../modal/CheckinConfirm';
import CheckoutConfirm from '../modal/CheckOutConfirm';
import { Button } from '../common/Button';

const COLORS = ['#10b981', '#f59e0b', '#ef4444']; // Emerald, Amber, Red

interface Props {
	userName: string;
	stats: any;
	attendanceData: any;
	hasCheckIn: boolean;
	hasCheckOut: boolean;
	checkInPending: boolean;
	checkOutPending: boolean;
	onCheckIn: (data?: any) => Promise<any>;
	onCheckOut: () => Promise<any>;
	shiftName?: string;
}

export default function EmployeeDashboardStats({
	userName,
	stats,
	attendanceData,
	hasCheckIn,
	hasCheckOut,
	checkInPending,
	checkOutPending,
	onCheckIn,
	onCheckOut,
	shiftName,
}: Props) {
	const [confirmModal, setConfirmModal] = useState<{ type: 'checkin' | 'checkout' | null; isOpen: boolean }>({ type: null, isOpen: false });

	const currentTime = format(new Date(), 'dd MMM yyyy, hh:mm a');

	const getGreeting = () => {
		const hour = new Date().getHours();
		if (hour < 12) return 'Good morning';
		if (hour < 17) return 'Good afternoon';
		return 'Good evening';
	};

	// Breakdown Data for Doughnut
	const b = stats?.attendanceBreakdown || { onTime: 0, late: 0, absent: 0, wfh: 0, halfDay: 0, onLeave: 0, total: 0 };

	const data = [
		{ name: 'On Time', value: b.onTime, color: '#10b981' },
		{ name: 'Late', value: b.late, color: '#f59e0b' },
		{ name: 'Absent', value: b.absent, color: '#ef4444' },
		{ name: 'Work From Home', value: b.wfh, color: '#60a5fa' },
		{ name: 'Half Day', value: b.halfDay || 0, color: '#a855f7' }, // Purple
		{ name: 'On Leave', value: b.onLeave || 0, color: '#78716c' }, // Slate
	].filter(d => d.value > 0);

	// Handle empty state for pie chart
	const pieData = data.length > 0 ? data : [{ name: 'Empty', value: 1, color: 'var(--line)' }];

	const handleConfirm = async (data?: any) => {
		try {
			if (confirmModal.type === 'checkout') await onCheckOut();
			else await onCheckIn(data);
		} finally {
			setConfirmModal({ type: null, isOpen: false });
		}
	};

	const presentStatus = hasCheckIn ? (hasCheckOut ? 'Checked Out' : 'Present') : 'Absent';
	const statusColor = hasCheckIn ? (hasCheckOut ? 'bg-gray-500' : 'bg-emerald-500') : 'bg-red-500';

	// Calculate shift progress and overtime
	// Assuming a 9-hour shift threshold
	let shiftProgress = 0;
	let elapsedMinutes = 0;
	const shiftDurationMs = 9 * 60 * 60 * 1000;
	if (hasCheckIn && attendanceData?.checkIn) {
		const start = new Date(attendanceData.checkIn).getTime();
		const now = hasCheckOut && attendanceData?.checkOut ? new Date(attendanceData.checkOut).getTime() : new Date().getTime();
		const elapsed = now - start;
		elapsedMinutes = Math.floor(elapsed / 60000);
		shiftProgress = Math.min(Math.round((elapsed / shiftDurationMs) * 100), 100);
	}

	const isOvertime = elapsedMinutes > 9 * 60;

	return (
		<div className="space-y-4 md:space-y-8">
			{/* Top Header Row */}

			<div
				className="relative overflow-hidden rounded-md"
				style={{
					backgroundImage: "url('/dashboard-banner.png')",
					backgroundSize: "cover",
					backgroundPosition: "center"
				}}
			>
				{/* Dark overlay for better text readability just in case */}
				<div className="absolute inset-0 bg-gradient-to-r from-brand-900/40 to-transparent"></div>

				<div className="relative p-6 md:px-8 md:py-6 flex flex-col md:flex-row md:items-center justify-between gap-6 h-full">
					<div className="mt-1">
						<h1 className="text-2xl md:text-[28px] font-semibold text-white tracking-tight mb-2 drop-shadow-sm flex items-center gap-2">
							{getGreeting()}, {userName.split(' ')[0] || 'User'}! <span>👋</span>
						</h1>
						<p className="text-white/90 text-[13px] md:text-sm font-medium drop-shadow-sm">You're doing great today. Let's finish the day strong!</p>
					</div>

					<div className="bg-surface rounded-md px-4 py-2.5 md:px-5 md:py-3 flex items-center gap-3 w-full md:w-auto border border-line shadow-xs">
						<div>
							<p className="text-[10px] text-fg-muted font-semibold uppercase tracking-wider">Current time</p>
							<p className="text-sm md:text-base font-semibold text-fg">{currentTime}</p>
						</div>
						<Clock className="w-6 h-6 md:w-8 md:h-8 text-brand-900 ml-auto md:ml-2" strokeWidth={1.5} />
					</div>
				</div>
			</div>

			<div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-7">

				{/* Today Check-in Card */}
				<div className="bg-surface rounded-md p-4 sm:p-5 md:p-6 flex flex-col h-full relative border border-line shadow-xs">

					<div className="flex justify-between items-center mb-4 sm:mb-5 md:mb-6">
						<h2 className="text-[15px] sm:text-base md:text-lg  font-medium text-fg">Today at a glance</h2>
						<div className="flex items-center gap-2">
							<span className={`px-2 py-0.5 sm:px-3 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-white rounded-full ${statusColor}`}>
								{presentStatus}
							</span>
						</div>
					</div>

					{/* Content */}
					<div className="flex-1 flex flex-row items-center gap-2 sm:gap-4 md:gap-6 mb-5 sm:mb-6 w-full">
						{/* Donut Chart */}
						<div className="w-[100px] h-[100px] sm:w-[120px] sm:h-[120px] md:w-[140px] md:h-[140px] relative shrink-0">
							<ResponsiveContainer width="100%" height="100%">
								<PieChart>
									<Pie
										data={[{ value: shiftProgress }, { value: 100 - shiftProgress }]}
										cx="50%" cy="50%" innerRadius="75%" outerRadius="95%"
										startAngle={90} endAngle={-270}
										dataKey="value" stroke="none"
									>
										<Cell fill={hasCheckIn ? (isOvertime ? "#ef4444" : "#facc15") : "var(--line)"} />
										<Cell fill="var(--surface-3)" />
									</Pie>
								</PieChart>
							</ResponsiveContainer>
							<div className="absolute inset-0 flex flex-col items-center justify-center px-2 text-center">
								<span className="text-sm sm:text-base md:text-xl font-semibold text-fg tracking-tight leading-none">
									{Math.floor(elapsedMinutes / 60)}h {elapsedMinutes % 60}m
								</span>
								<span className="text-[8px] sm:text-[9px] font-medium text-fg-muted mt-1 sm:mt-0.5 leading-tight">
									{isOvertime ? 'Overtime' : 'of 9h threshold'}
								</span>
							</div>
						</div>

						{/* Stats Column */}
						<div className="flex flex-col gap-3 sm:gap-4 md:gap-5 flex-1 min-w-0 w-full max-w-sm sm:max-w-none">
							{hasCheckIn && attendanceData?.checkIn ? (
								<>
									{/* Clock-in */}
									<div className="flex items-start gap-2 sm:gap-3 min-w-0">
										<div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
											<Calendar className="w-4 h-4 sm:w-5 sm:h-5 text-brand-500" />
										</div>
										<div className="min-w-0 overflow-hidden">
											<p className="text-[9px] sm:text-[10px] font-semibold text-fg-subtle uppercase tracking-wider mb-0.5">CLOCK-IN</p>
											<p className="text-sm sm:text-base md:text-lg font-semibold text-fg leading-none mb-1 whitespace-nowrap">
												{format(new Date(attendanceData.checkIn), 'hh:mm a')}
											</p>
											<p className="text-[9px] sm:text-[10px] text-fg-muted font-medium truncate">Today</p>
										</div>
									</div>

									{/* Duration */}
									<div className="flex items-start gap-2 sm:gap-3 min-w-0">
										<div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-brand-50 flex items-center justify-center shrink-0">
											<Clock className="w-4 h-4 sm:w-5 sm:h-5 text-brand-500" />
										</div>
										<div className="min-w-0 overflow-hidden">
											<p className="text-[9px] sm:text-[10px] font-semibold text-fg-subtle uppercase tracking-wider mb-0.5 truncate">
												{hasCheckOut ? 'CLOCK-OUT' : 'DURATION'}
											</p>
											<p className="text-sm sm:text-base md:text-lg font-semibold text-fg leading-none mb-1 whitespace-nowrap">
												{hasCheckOut && attendanceData?.checkOut
													? format(new Date(attendanceData.checkOut), 'hh:mm a')
													: `${Math.floor(elapsedMinutes / 60)}h ${elapsedMinutes % 60}m`
												}
											</p>
											<p className="text-[9px] sm:text-[10px] text-fg-muted font-medium truncate">
												{hasCheckOut ? 'Today' : 'Worked so far'}
											</p>
										</div>
									</div>
								</>
							) : (
								<div className="flex flex-col justify-center h-full text-center py-4">
									<p className="text-sm text-fg-muted font-medium">You have not marked yourself as present today!</p>
								</div>
							)}
						</div>
					</div>

					{/* Button */}
					<div className="hidden lg:block mt-auto w-full">
						{!hasCheckIn && (
							<Button
								label={checkInPending ? 'Clocking in...' : 'Clock In'}
								onClick={() => setConfirmModal({ type: 'checkin', isOpen: true })}
								icon={<LogIn className="w-5 h-5" />}
								disabled={checkInPending}
								className='text-white bg-brand-600 hover:bg-brand-700 active:scale-95 transition-all !font-semibold w-full py-3 md:py-4'
								loading={checkInPending}
							/>
						)}
						{hasCheckIn && !hasCheckOut && (
							<Button
								className='text-white bg-red-600 hover:bg-red-700 active:scale-95 transition-all !font-semibold w-full py-3 md:py-4'
								label={checkOutPending ? 'Clocking out...' : 'Clock Out'}
								onClick={() => setConfirmModal({ type: 'checkout', isOpen: true })}
								disabled={checkOutPending}
								loading={checkOutPending}
								icon={<LogOut className="w-5 h-5" />}
							/>
						)}
						{hasCheckOut && (
							<button
								disabled
								className="w-full bg-surface-3 text-fg-subtle font-semibold py-3 md:py-3.5  transition-all cursor-not-allowed flex items-center justify-center gap-2"
							>
								<Check className="w-5 h-5" />
								Clocked Out
							</button>
						)}
					</div>
				</div>

				{/* My Attendance Chart */}
				<div className="p-5 bg-surface rounded-md flex flex-col overflow-hidden h-full border border-line shadow-xs">

					<div className="flex items-center justify-between mb-5">
						<h2 className="text-[15px] md:text-lg  font-medium text-fg">My Attendance</h2>
						<span className="text-[10px] font-semibold text-fg-subtle bg-surface-2 px-2.5 py-1 rounded-md border border-line uppercase tracking-wider">This Month</span>
					</div>


					<div className="flex flex-col flex-1 py-2 md:py-3 justify-between">
						<div className="flex items-center justify-between gap-2 md:gap-4 mb-3 md:mb-4">
							<div className="space-y-2 md:space-y-2.5">
								<div className="flex items-center gap-2 text-[11px]">
									<div className="w-2 h-2 rounded-full bg-[#10b981]" />
									<span className="font-semibold text-fg">{b.onTime}</span>
									<span className="text-fg-muted">on time</span>
								</div>
								<div className="flex items-center gap-2 text-[11px]">
									<div className="w-2 h-2 rounded-full bg-[#f59e0b]" />
									<span className="font-semibold text-fg">{b.late}</span>
									<span className="text-fg-muted">late attendance</span>
								</div>
								<div className="flex items-center gap-2 text-[11px]">
									<div className="w-2 h-2 rounded-full bg-[#ef4444]" />
									<span className="font-semibold text-fg">{b.absent}</span>
									<span className="text-fg-muted">absent</span>
								</div>
								<div className="flex items-center gap-2 text-[11px]">
									<div className="w-2 h-2 rounded-full bg-[#60a5fa]" />
									<span className="font-semibold text-fg">{b.wfh}</span>
									<span className="text-fg-muted">Work From Home</span>
								</div>
								{(b.halfDay > 0 || b.onLeave > 0) && (
									<div className="flex gap-4">
										{b.halfDay > 0 && (
											<div className="flex items-center gap-2 text-[11px]">
												<div className="w-2 h-2 rounded-full bg-[#a855f7]" />
												<span className="font-semibold text-fg">{b.halfDay}</span>
												<span className="text-fg-muted">half day</span>
											</div>
										)}
										{b.onLeave > 0 && (
											<div className="flex items-center gap-2 text-[11px]">
												<div className="w-2 h-2 rounded-full bg-slate-500" />
												<span className="font-semibold text-fg">{b.onLeave}</span>
												<span className="text-fg-muted">on leave</span>
											</div>
										)}
									</div>
								)}
							</div>
							<div className="w-24 h-24 md:w-32 md:h-32 relative shrink-0">
								<ResponsiveContainer width="100%" height="100%">
									<PieChart>
										<Pie
											data={pieData}
											cx="50%" cy="50%" innerRadius="65%" outerRadius="90%"
											dataKey="value" stroke="none"
										>
											{pieData.map((entry, index) => (
												<Cell key={`cell-${index}`} fill={entry.color} />
											))}
										</Pie>
									</PieChart>
								</ResponsiveContainer>
								<div className="absolute inset-0 flex flex-col items-center justify-center">
									<span className="text-lg md:text-xl font-semibold text-fg">{b.onTime + b.late + b.wfh + (b.halfDay || 0)}</span>
									<span className="text-[9px] md:text-[10px] font-semibold text-fg-subtle">/{b.total || 30}</span>
								</div>
							</div>
						</div>

						<div className="mt-2 md:mt-3 pt-3 md:pt-4 border-t border-line">
							<p className="text-[10px] text-fg-subtle font-semibold uppercase tracking-wider mb-1.5">Assigned Shift</p>
							<div className="inline-block text-xs font-semibold text-brand-700 bg-brand-50/80 px-2.5 py-1.5 rounded-md border border-brand-100/50 truncate max-w-full">
								{shiftName || 'Shift not assigned'}
							</div>
						</div>

					</div>
				</div>

				{/* Quick Stats */}
				<div className="bg-surface rounded-md p-5 md:p-6 flex flex-col h-full relative border border-line shadow-xs">
					<h2 className="text-[15px] md:text-lg  font-medium text-fg mb-5">Quick Stats</h2>
					<div className="grid grid-cols-2 gap-4 flex-1">
						<div className="border border-line rounded-lg p-3 sm:p-4 flex flex-col justify-center items-center gap-2 text-center">
							<div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 mb-1">
								<div className="w-8 h-8 rounded-full bg-brand-50 flex items-center justify-center shrink-0">
									<Clock className="w-4 h-4 text-brand-600" />
								</div>
								<p className="text-[9px] sm:text-[10px] text-fg-muted font-semibold uppercase tracking-wider">Average hours</p>
							</div>
							<div className="min-w-0 w-full">
								<p className="text-base sm:text-lg md:text-xl font-semibold text-fg leading-none mb-1 whitespace-nowrap truncate">{stats?.averageHours || '—'}</p>
								<p className="text-[9px] sm:text-[10px] text-fg-subtle font-medium">This Month</p>
							</div>
						</div>

						<div className="border border-line rounded-lg p-3 sm:p-4 flex flex-col justify-center items-center gap-2 text-center">
							<div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 mb-1">
								<div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
									<LogIn className="w-4 h-4 text-emerald-500" />
								</div>
								<p className="text-[9px] sm:text-[10px] text-fg-muted font-semibold uppercase tracking-wider">Avg clock-in</p>
							</div>
							<div className="min-w-0 w-full">
								<p className="text-base sm:text-lg md:text-xl font-semibold text-fg leading-none mb-1 whitespace-nowrap truncate">{stats?.averageCheckIn || '—'}</p>
								<p className="text-[9px] sm:text-[10px] text-fg-subtle font-medium">This Month</p>
							</div>
						</div>

						<div className="border border-line rounded-lg p-3 sm:p-4 flex flex-col justify-center items-center gap-2 text-center">
							<div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 mb-1">
								<div className="w-8 h-8 rounded-full bg-orange-50 flex items-center justify-center shrink-0">
									<LogOut className="w-4 h-4 text-orange-500" />
								</div>
								<p className="text-[9px] sm:text-[10px] text-fg-muted font-semibold uppercase tracking-wider">Avg clock-out</p>
							</div>
							<div className="min-w-0 w-full">
								<p className="text-base sm:text-lg md:text-xl font-semibold text-fg leading-none mb-1 whitespace-nowrap truncate">{stats?.averageCheckOut || '—'}</p>
								<p className="text-[9px] sm:text-[10px] text-fg-subtle font-medium">This Month</p>
							</div>
						</div>

						<div className="border border-line rounded-lg p-3 sm:p-4 flex flex-col justify-center items-center gap-2 text-center">
							<div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-2 mb-1">
								<div className="w-8 h-8 rounded-full bg-emerald-50 flex items-center justify-center shrink-0">
									<Check className="w-4 h-4 text-emerald-500" />
								</div>
								<p className="text-[9px] sm:text-[10px] text-fg-muted font-semibold uppercase tracking-wider">On-time %</p>
							</div>
							<div className="min-w-0 w-full">
								<p className="text-base sm:text-lg md:text-xl font-semibold text-fg leading-none mb-1 whitespace-nowrap truncate">{stats?.onTimeArrivalPct || '0'}%</p>
								<p className="text-[9px] sm:text-[10px] text-fg-subtle font-medium">This Month</p>
							</div>
						</div>
					</div>
				</div>
			</div>

			{/* Check In Confirm Modal */}
			<CheckinConfirm
				isOpen={confirmModal.isOpen && confirmModal.type === 'checkin'}
				onClose={() => setConfirmModal({ type: null, isOpen: false })}
				checkInPending={checkInPending}
				handleConfirm={handleConfirm}
				shiftName={shiftName}
			/>

			{/* Check Out Confirm Modal */}
			{confirmModal.type === 'checkout' && (
				<CheckoutConfirm
					isOpen={confirmModal.isOpen}
					onClose={() => setConfirmModal({ type: null, isOpen: false })}
					onConfirm={handleConfirm}
					pending={checkOutPending}
					checkInTime={attendanceData?.checkIn}
					userName={userName}
					shiftName={shiftName}
				/>
			)}
		</div>
	);
}
