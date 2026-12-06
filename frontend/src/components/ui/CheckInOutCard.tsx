'use client';
import { useState } from 'react';
import { LogIn, LogOut } from 'lucide-react';
import { format } from 'date-fns';
import CheckoutConfirm from '../modal/CheckOutConfirm';
import { CheckinConfirm } from '../modal/CheckinConfirm';
import { Button } from '../common/Button';

interface CheckInOutCardProps {
	userName: string;
	hasCheckIn: boolean;
	hasCheckOut: boolean;
	attendanceData: any;
	checkInPending: boolean;
	checkOutPending: boolean;
	onCheckIn: (data?: any) => Promise<any>;
	onCheckOut: () => Promise<any>;
	shiftName?: string;
	shiftData?: any;
}

export default function CheckInOutCard({
	userName,
	hasCheckIn,
	hasCheckOut,
	attendanceData,
	checkInPending,
	checkOutPending,
	onCheckIn,
	onCheckOut,
	shiftName,
	shiftData,
}: CheckInOutCardProps) {
	const [confirmModal, setConfirmModal] = useState<{ type: 'checkin' | 'checkout' | null; isOpen: boolean }>({ type: null, isOpen: false });

	const currentTime = format(new Date(), 'hh:mm a');
	const dayName = format(new Date(), 'EEEE');
	const checkInTime = attendanceData?.checkIn ? format(new Date(attendanceData.checkIn), 'hh:mm a') : '—';

	const handleConfirm = async (data?: any) => {
		try {
			if (confirmModal.type === 'checkout') {
				await onCheckOut();
			} else {
				await onCheckIn(data);
			}
			// Close modal after successful completion
			setConfirmModal({ type: null, isOpen: false });
		} catch (error) {
			// Toast will be shown by the mutation onError handler
		} finally {
			// Always close the modal
			setConfirmModal({ type: null, isOpen: false });
		}
	};

	return (
		<div className="hidden lg:block w-full mb-6">
			{/* Check In/Out Card */}
			<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 md:gap-0">
				{/* Welcome & Name */}
				<div>
					<h1 className="text-lg md:text-xl font-bold text-zinc-800">Welcome {userName}</h1>
				</div>

				{/* Time Info & Buttons */}
				<div className="flex flex-row justify-between w-full md:w-auto gap-4 md:gap-6">
					{/* Time Display */}
					<div className="text-left md:text-right">
						<h1 className="text-md md:text-xl font-bold text-zinc-800 leading-tight">{currentTime}</h1>
						<h1 className="text-xs text-zinc-600 font-semibold">{dayName}</h1>
						{hasCheckIn && (
							<div className="flex items-center justify-start md:justify-end gap-1 mt-1">
								<h1 className="text-[10px] text-zinc-500">Clock In at - {checkInTime}</h1>
							</div>
						)}
					</div>

					{!hasCheckIn && (
						<Button
							disabled={checkInPending}
							label={checkInPending ? 'Clocking In…' : 'Clock In'}
							onClick={() => setConfirmModal({ type: 'checkin', isOpen: true })}
							icon={<LogIn className="w-4 h-4 md:w-5 md:h-5" />}
							className='text-white'
						/>
					)}
					{hasCheckIn && !hasCheckOut && (
						<button
							onClick={() => setConfirmModal({ type: 'checkout', isOpen: true })}
							disabled={checkOutPending}
							className="flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 active:scale-95 transition-all text-white text-sm font-bold px-4 md:px-6 py-3 md:py-0 h-12 md:h-auto rounded-lg md:rounded-md shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer w-[140px] md:w-auto shrink-0"
						>
							<LogOut className="w-4 h-4 md:w-5 md:h-5" />
							{checkOutPending ? 'Clocking Out…' : 'Clock Out'}
						</button>
					)}
					{hasCheckOut && (
						<button
							onClick={() => setConfirmModal({ type: 'checkin', isOpen: true })}
							disabled={checkInPending}
							className="flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 active:scale-95 transition-all text-white text-sm font-bold px-4 md:px-6 py-3 md:py-0 h-12 md:h-auto rounded-lg md:rounded-md shadow-md hover:shadow-lg disabled:opacity-50 cursor-pointer w-[140px] md:w-auto shrink-0"
						>
							<LogIn className="w-4 h-4 md:w-5 md:h-5" />
							{checkInPending ? 'Clocking In…' : 'Clock In'}
						</button>
					)}

				</div>
			</div>

			<CheckinConfirm
				isOpen={confirmModal.isOpen}
				onClose={() => setConfirmModal({ type: null, isOpen: false })}
				checkInPending={checkInPending}
				handleConfirm={handleConfirm}
				shiftName={shiftName}
			/>

			{/* Check Out Confirm Modal */}
			{confirmModal.isOpen && confirmModal.type === 'checkout' && (
				<CheckoutConfirm
					isOpen={confirmModal.isOpen}
					onClose={() => setConfirmModal({ type: null, isOpen: false })}
					onConfirm={handleConfirm}
					pending={checkOutPending}
					checkInTime={attendanceData?.checkIn}
					userName={userName}
					shiftName={shiftName}
					lateMark={attendanceData?.lateMark}
					shiftData={shiftData}
				/>
			)}
		</div>
	);
}
