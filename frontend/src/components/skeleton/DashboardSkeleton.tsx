export function HrManagerSkeleton({ hasCheckInCard = true, isManager = true }: { hasCheckInCard?: boolean, isManager?: boolean }) {
    return (
        <div className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-6 bg-gray-50/30 w-full">
            {/* Check In Card Skeleton */}
            {hasCheckInCard && (
                <div className="h-28 bg-white rounded-2xl border border-gray-100 animate-pulse"></div>
            )}
            
            {/* Stats Grid Skeleton */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-2 mb-6">
                {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-[104px] bg-white rounded-xl border border-gray-100 animate-pulse"></div>
                ))}
            </div>
            
            {/* Quick Actions Skeleton */}
            {isManager && (
                <div className="h-16 bg-white rounded-xl border border-gray-100 animate-pulse"></div>
            )}
            
            {/* Widgets Skeleton */}
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-7 mt-5">
                {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-80 bg-white rounded-2xl border border-gray-100 animate-pulse"></div>
                ))}
            </div>
        </div>
    );
}

export function OrgAdminSkeleton() {
    return (
        <div className="px-5 py-6 space-y-6 bg-gray-50/30 w-full">
            {/* Stats Grid Skeleton */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[...Array(4)].map((_, i) => (
                    <div key={i} className="h-24 bg-white rounded-xl border border-gray-100 animate-pulse"></div>
                ))}
            </div>
            
            {/* Chart/Payroll Skeleton */}
            <div className="h-96 bg-white rounded-2xl border border-gray-100 animate-pulse mt-4"></div>
        </div>
    );
}

export function SuperAdminSkeleton() {
    return (
        <div className="px-5 py-6 space-y-6 bg-gray-50/30 w-full">
            {/* Stats Grid Skeleton */}
            <div className="grid grid-cols-3 gap-4">
                {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-24 bg-white rounded-xl border border-gray-100 animate-pulse"></div>
                ))}
            </div>
            
            {/* Table Skeleton */}
            <div className="h-64 bg-white rounded-2xl border border-gray-100 animate-pulse mt-4"></div>
        </div>
    );
}

export function EmployeeDashboardSkeleton() {
    return (
        <div className="p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-6 bg-gray-50/30 w-full">
            {/* Hero Banner Skeleton */}
            <div className="h-24 md:h-[104px] bg-indigo-900/10 rounded-md animate-pulse"></div>
            
            {/* Top 3-Column Grid Skeleton (Today at a glance, Attendance, Quick Stats) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-7">
                {[...Array(3)].map((_, i) => (
                    <div key={i} className="h-[340px] bg-white rounded-md border border-gray-100 animate-pulse"></div>
                ))}
            </div>
            
            {/* Bottom Section Widgets Skeleton */}
            <div className="mt-8 pt-4">
                <div className="h-6 w-48 bg-gray-200 rounded animate-pulse mb-6"></div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-7">
                    <div className="flex flex-col gap-7">
                        <div className="h-[300px] bg-white rounded-md border border-gray-100 animate-pulse"></div>
                        <div className="h-[300px] bg-white rounded-md border border-gray-100 animate-pulse"></div>
                    </div>
                    <div className="flex flex-col gap-7">
                        <div className="h-[200px] bg-white rounded-md border border-gray-100 animate-pulse"></div>
                        <div className="grid grid-cols-2 gap-7">
                            <div className="h-[140px] bg-white rounded-md border border-gray-100 animate-pulse"></div>
                            <div className="h-[140px] bg-white rounded-md border border-gray-100 animate-pulse"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
