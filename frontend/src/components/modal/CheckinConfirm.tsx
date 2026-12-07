import { useState } from "react";
import { Clock, X } from "lucide-react";
import { format } from "date-fns";
import Select from "@/components/ui/Select";
import { Button } from "../common/Button";

interface CheckinConfirmProps {
    isOpen: boolean;
    onClose: () => void;
    handleConfirm: (data: { location: string; workingFrom: string }) => void;
    checkInPending: boolean;
    shiftName?: string;
    defaultLocation?: string;
}

export const CheckinConfirm = ({
    isOpen,
    onClose,
    handleConfirm,
    checkInPending,
    shiftName = 'Shift not assigned',
    defaultLocation = "Kolkata"
}: CheckinConfirmProps) => {
    const [location, setLocation] = useState(defaultLocation);
    const [workingFrom, setWorkingFrom] = useState("Office");

    if (!isOpen) return null;

    const currentTime = new Date();

    const locationOptions = [
        { label: "Kolkata", value: "Kolkata" },
        { label: "Bangalore", value: "Bangalore" },
        { label: "Mumbai", value: "Mumbai" },
        { label: "Delhi", value: "Delhi" },
    ];

    const workingFromOptions = [
        { label: "Office", value: "Office" },
        { label: "Home", value: "Home" },
        { label: "Client Location", value: "Client Location" },
    ];

    const onSubmit = () => {
        handleConfirm({ location, workingFrom });
    };

    return (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
            <div className="bg-surface animate-scale-up rounded-md max-w-2xl w-full text-left animate-in fade-in zoom-in-95 border border-line shadow-xs">
                {/* Header */}
                <div className="flex justify-between items-center px-6 py-4 border-b border-line">
                    <h2 className="text-lg font-semibold text-fg">
                        Clock In
                    </h2>
                    <button onClick={onClose} className="text-fg-subtle hover:text-fg-2 transition-colors cursor-pointer">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="p-6">
                    {/* Time & Shift Row */}
                    <div className="flex justify-between items-center mb-8">
                        <div className="flex items-center gap-2 text-fg font-semibold text-lg">
                            <Clock className="w-5 h-5" />
                            {format(currentTime, "EEE dd MMM yyyy hh:mm a")}
                        </div>
                        <div className="bg-red-700 text-white text-xs font-semibold px-3 py-1 rounded">
                            {shiftName}
                        </div>
                    </div>

                    {/* Inputs Row */}
                    <div className="grid grid-cols-2 gap-6 mb-8">
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1.5">
                                Location
                            </label>
                            <Select
                                value={location}
                                onChange={setLocation}
                                options={locationOptions}
                                className="w-full"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-fg-muted mb-1.5">
                                Working From <span className="text-red-500">*</span>
                            </label>
                            <Select
                                value={workingFrom}
                                onChange={setWorkingFrom}
                                options={workingFromOptions}
                                className="w-full"
                            />
                        </div>
                    </div>
                </div>

                {/* Footer */}
                <div className="flex justify-end gap-3 px-6 py-4 border-t border-line bg-surface-2 rounded-b-lg">
                    <Button
                        onClick={onClose}
                        label="Cancel"
                        className="px-6 py-2 bg-surface-4 hover:bg-line-strong text-fg rounded-md font-semibold text-sm transition-all cursor-pointer"
                    />

                    <Button
                        onClick={onSubmit}
                        loading={checkInPending}
                        disabled={checkInPending}
                        label="Clock In"
                        className="px-6 font-semibold text-white"
                    />
                </div>
            </div>
        </div>
    );
};
