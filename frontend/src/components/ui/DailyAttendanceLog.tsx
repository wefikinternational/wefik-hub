'use client';
import { useState, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import { format } from 'date-fns';
import { LayoutGrid, Search, Filter, Edit, Clock, ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { getAvatarUrl } from '@/lib/utils';
import Select from '@/components/ui/Select';
import EditAttendanceModal from './EditAttendanceModal';
import { toast } from 'sonner';
import Input from '@/components/ui/Input';

export default function DailyAttendanceLog({ isHR, user, myEmployeeData }: any) {
  const queryClient = useQueryClient();
  const today = format(new Date(), 'yyyy-MM-dd');
  const [date, setDate] = useState(today);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedRecord, setSelectedRecord] = useState<any>(null);
  const [page, setPage] = useState(1);
  const limit = 10;

  // If HR, fetch daily attendance for ALL employees on the selected `date`
  const { data: hrResponse, isLoading: hrLoading } = useQuery({
    queryKey: ['attendance-daily', date, page],
    queryFn: () => api.get('/attendance/daily', { params: { date, page, limit } }).then(r => r.data),
    enabled: isHR,
  });

  const hrData = hrResponse?.data || hrResponse || [];
  const hrMeta = hrResponse?.meta;

  // If Employee, fetch their monthly records and we'll just show the whole month in the table (or filter by date if they pick one)
  const [year, month] = date.split('-');
  const { data: myData, isLoading: myLoading } = useQuery({
    queryKey: ['attendance-monthly-my', parseInt(month, 10), parseInt(year, 10)],
    queryFn: () => api.get('/attendance/my', { params: { month: parseInt(month, 10), year: parseInt(year, 10) } }).then(r => r.data.data || r.data),
    enabled: !isHR && !!user?.employeeId,
  });

  const isLoading = isHR ? hrLoading : myLoading;

  const records = useMemo(() => {
    if (isHR) {
      return hrData || [];
    } else {
      // For employee, we could either show ALL records for the month, or just the one for the selected date.
      // Usually, an employee wants to see their full log for the month in this table view.
      if (!myData) return [];
      
      return myData.records.map((r: any) => ({
        ...r,
        employee: {
          id: myEmployeeData?.id,
          firstName: user?.name?.split(' ')[0] || '',
          lastName: user?.name?.split(' ').slice(1).join(' ') || '',
          employeeCode: myEmployeeData?.employeeCode,
          profilePhoto: myEmployeeData?.profilePhoto,
          department: myEmployeeData?.department,
        }
      })).sort((a: any, b: any) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }
  }, [isHR, hrData, myData, user, myEmployeeData]);

  const filteredRecords = useMemo(() => {
    return records.filter((r: any) => {
      const fullName = `${r.employee?.firstName || ''} ${r.employee?.lastName || ''}`.toLowerCase();
      const matchesSearch = fullName.includes(search.toLowerCase()) ||
        (r.employee?.employeeCode || '').toLowerCase().includes(search.toLowerCase());

      const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [records, search, statusFilter]);

  const statusColorLocal: Record<string, { label: string; bg: string; text: string }> = {
    PRESENT: { label: 'Present', bg: 'bg-emerald-50 border-emerald-100', text: 'text-emerald-700' },
    ABSENT: { label: 'Absent', bg: 'bg-rose-50 border-rose-100', text: 'text-rose-700' },
    ON_LEAVE: { label: 'On Leave', bg: 'bg-blue-50 border-blue-100', text: 'text-blue-700' },
    HALF_DAY: { label: 'Half Day', bg: 'bg-amber-50 border-amber-100', text: 'text-amber-700' },
    HOLIDAY: { label: 'Holiday', bg: 'bg-purple-50 border-purple-100', text: 'text-purple-700' },
  };

  return (
    <div className="bg-white rounded-lg shadow mt-6">
      <div className="p-5 border-b border-gray-100 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-base font-extrabold text-gray-900">{isHR ? 'Daily Attendance Log' : 'My Attendance Log'}</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              {isHR ? 'Manage and monitor daily attendance logs across the organization.' : 'View your detailed attendance history.'}
            </p>
          </div>

          <div className="flex items-center gap-3">
            {isHR && (
              <Input
                type="date"
                value={date}
                onChange={e => { setDate(e.target.value); setPage(1); }}
                className="text-xs font-bold border border-gray-200 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white cursor-pointer"
              />
            )}
            {!isHR && (
              <Input
                type="month"
                value={`${year}-${month.padStart(2, '0')}`}
                onChange={e => {
                  const [y, m] = e.target.value.split('-');
                  setDate(`${y}-${m}-01`);
                }}
                className="text-xs font-bold border border-gray-200 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-brand-500 bg-white cursor-pointer"
              />
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          {isHR && (
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 transform -translate-y-1/2 text-gray-400" />
              <Input
                type="text"
                placeholder="Search employee by name or code..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full text-xs border border-gray-200 rounded-xl pl-10 pr-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-brand-500 bg-gray-50/50 focus:bg-white transition-all font-medium"
              />
            </div>
          )}

          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400 shrink-0" />
            <div className="w-[140px]">
              <Select
                value={statusFilter}
                onChange={val => setStatusFilter(val)}
                placeholder="All Statuses"
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  { value: 'PRESENT', label: 'Present' },
                  { value: 'ABSENT', label: 'Absent' },
                  { value: 'ON_LEAVE', label: 'On Leave' },
                  { value: 'HALF_DAY', label: 'Half Day' },
                ]}
              />
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-50/70 border-b border-gray-100 text-[10px] font-bold text-gray-400 uppercase tracking-wider">
              {isHR && <th className="px-6 py-4">Employee</th>}
              {!isHR && <th className="px-6 py-4">Date</th>}
              <th className="px-6 py-4 hidden md:table-cell">Check In</th>
              <th className="px-6 py-4 hidden lg:table-cell">Check Out</th>
              <th className="px-6 py-4 hidden lg:table-cell">Hours Worked</th>
              <th className="px-6 py-4">Status</th>
              {isHR && <th className="px-6 py-4 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {isLoading ? (
              [...Array(6)].map((_, i) => (
                <tr key={i}>
                  <td colSpan={isHR ? 6 : 5} className="px-6 py-4">
                    <div className="h-8 bg-gray-50 rounded-xl animate-pulse" />
                  </td>
                </tr>
              ))
            ) : filteredRecords.map((r: any) => {
              const config = r.status ? statusColorLocal[r.status] : null;
              return (
                <tr key={r.id || r.date} className="hover:bg-gray-50/60 transition-colors">
                  {isHR && (
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={r.employee?.profilePhoto || getAvatarUrl(`${r.employee?.firstName} ${r.employee?.lastName}`)}
                          alt=""
                          className="w-8 h-8 rounded-full object-cover border border-gray-100"
                        />
                        <div>
                          <p className="font-extrabold text-gray-800 text-xs flex items-center gap-2">
                            {r.employee?.firstName} {r.employee?.lastName}
                            {r.employee?.id === user?.employeeId && (
                                <span className="bg-gray-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0">You</span>
                            )}
                          </p>
                          <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider mt-0.5">
                            {r.employee?.employeeCode} · {r.employee?.department?.name || 'No Dept'}
                          </p>
                        </div>
                      </div>
                    </td>
                  )}
                  {!isHR && (
                    <td className="px-6 py-4 text-xs font-extrabold text-gray-800">
                      {format(new Date(r.date), 'dd MMM yyyy (EEE)')}
                    </td>
                  )}
                  <td className="px-6 py-4 text-xs font-semibold text-gray-600 hidden md:table-cell">
                    {r.checkIn ? (
                      <div className="flex items-center gap-1.5">
                        <span>{format(new Date(r.checkIn), 'hh:mm a')}</span>
                        {r.lateMark && (
                          <span className="text-[9px] bg-amber-50 border border-amber-100 text-amber-700 font-bold px-1.5 py-0.5 rounded">
                            Late
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-gray-300 italic">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4 text-xs font-semibold text-gray-600 hidden lg:table-cell">
                    {r.checkOut ? format(new Date(r.checkOut), 'hh:mm a') : <span className="text-gray-300 italic">—</span>}
                  </td>
                  <td className="px-6 py-4 text-xs font-extrabold text-gray-500 hidden lg:table-cell">
                    {r.totalMinutes ? (
                      <span className="bg-gray-100 px-2 py-1 rounded-lg">
                        {Math.floor(r.totalMinutes / 60)}h {r.totalMinutes % 60}m
                      </span>
                    ) : (
                      <span className="text-gray-300 italic">—</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`text-[10px] font-black px-2.5 py-1 rounded-full border ${config?.bg || 'bg-gray-50 text-gray-500 border-gray-100'
                      } ${config?.text || ''}`}>
                      {config?.label || r.status?.replace('_', ' ')}
                    </span>
                  </td>
                  {isHR && (
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => {
                          setSelectedRecord(r);
                          setIsEditModalOpen(true);
                        }}
                        className="p-1.5 text-gray-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
                        title="Edit Attendance"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {!isLoading && filteredRecords.length === 0 && (
              <tr>
                <td colSpan={isHR ? 6 : 5} className="px-6 py-12 text-center text-gray-400">
                  <Clock className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm font-bold">No attendance logs found</p>
                  <p className="text-xs text-gray-400 mt-0.5">Try adjusting your search or filters.</p>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isHR && hrMeta?.totalPages > 1 && (
        <div className="flex items-center justify-center px-5 py-4 bg-white border-t border-gray-100 rounded-b-lg">
          <div className="flex items-center gap-1.5">
            <button
              disabled={page <= 1}
              onClick={() => setPage(p => p - 1)}
              className="w-8 h-8 flex items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-lg"
            >
              «
            </button>

            {(() => {
              const pages = [];
              const total = hrMeta.totalPages;

              if (total <= 6) {
                for (let i = 1; i <= total; i++) pages.push(i);
              } else {
                if (page <= 3) {
                  pages.push(1, 2, 3, 4, 5, '...', total);
                } else if (page >= total - 2) {
                  pages.push(1, '...', total - 4, total - 3, total - 2, total - 1, total);
                } else {
                  pages.push(1, '...', page - 1, page, page + 1, '...', total);
                }
              }

              return pages.map((p, i) => {
                if (p === '...') {
                  return <span key={`ellipsis-${i}`} className="px-1 text-gray-400">...</span>;
                }
                return (
                  <button
                    key={p}
                    onClick={() => setPage(p as number)}
                    className={`w-8 h-8 flex items-center justify-center rounded-md border text-sm transition-colors ${page === p
                        ? 'border-brand-500 text-brand-600 font-bold bg-brand-50/50'
                        : 'border-gray-300 text-gray-700 hover:bg-gray-50'
                      }`}
                  >
                    {p}
                  </button>
                );
              });
            })()}

            <button
              disabled={page >= hrMeta.totalPages}
              onClick={() => setPage(p => p + 1)}
              className="w-8 h-8 flex items-center justify-center rounded-md border border-gray-300 text-gray-600 hover:bg-gray-50 disabled:opacity-30 disabled:hover:bg-transparent transition-colors text-lg"
            >
              »
            </button>
          </div>
        </div>
      )}

      {isHR && (
        <EditAttendanceModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          record={selectedRecord}
          onSave={() => {
            setIsEditModalOpen(false);
            queryClient.invalidateQueries({ queryKey: ['attendance-daily'] });
            queryClient.invalidateQueries({ queryKey: ['attendance-summary'] });
            toast.success('Attendance updated successfully');
          }}
        />
      )}
    </div>
  );
}
