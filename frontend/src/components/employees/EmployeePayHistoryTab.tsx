import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { FileText, Calendar } from 'lucide-react';
import { PayslipDetailModal } from '@/components/payroll/PayslipDetailModal';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 });
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const MONTHS_S = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const STATUS: Record<string, { label: string; color: string }> = {
  PROCESSED: { label: 'Processed', color: 'bg-amber-100 text-amber-700' },
  PAID:      { label: 'Paid',      color: 'bg-emerald-100 text-emerald-700' },
  ON_HOLD:   { label: 'On Hold',   color: 'bg-red-100 text-red-700' },
};

export default function EmployeePayHistoryTab({ employeeId }: { employeeId: string }) {
  const [selected, setSelected] = useState<any>(null);

  const { data: payslips, isLoading } = useQuery({
    queryKey: ['employee-payslips', employeeId],
    queryFn: () => api.get(`/payroll/employee-payslips/${employeeId}`).then(r => r.data.data || r.data),
  });

  const [pendingFetch, setPendingFetch] = useState<{month:number;year:number}|null>(null);

  const { data: detailData, isFetching: fetchingDetail } = useQuery({
    queryKey: ['payslip-detail', employeeId, pendingFetch?.month, pendingFetch?.year],
    queryFn: () => api.get(`/payroll/payslip/${employeeId}/${pendingFetch?.year}/${pendingFetch?.month}`)
      .then(r => r.data.data || r.data),
    enabled: !!pendingFetch && !!employeeId,
  });

  useEffect(() => {
    if (detailData && pendingFetch) {
      setSelected(detailData);
      setPendingFetch(null);
    }
  }, [detailData]);

  if (isLoading) {
    return <div className="p-6 bg-surface rounded-xl h-64 animate-pulse border border-line shadow-xs" />;
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="bg-surface rounded-xl border border-line overflow-hidden">
        <div className="px-6 py-4 border-b border-line flex items-center justify-between">
          <h2 className="text-[15px]  font-medium text-fg">Payslip History</h2>
        </div>
        
        {(!payslips || payslips.length === 0) ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 bg-surface-2 rounded-full flex items-center justify-center mx-auto mb-4">
              <FileText className="w-8 h-8 text-fg-subtle" />
            </div>
            <h3 className="text-fg font-medium">No Payslips Found</h3>
            <p className="text-fg-muted text-sm mt-1">No generated payslips available for this employee yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-line">
            {payslips.map((r: any) => (
              <div
                key={r.id}
                onClick={() => setPendingFetch({ month: r.month, year: r.year })}
                className="px-4 sm:px-6 py-4 flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4 hover:bg-surface-2 cursor-pointer transition-colors group"
              >
                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-surface-3 rounded-xl flex flex-col items-center justify-center shrink-0 border border-line">
                  <span className="text-[10px] sm:text-xs font-semibold text-fg-muted uppercase tracking-wider">{MONTHS_S[r.month-1]}</span>
                  <span className="text-xs sm:text-sm font-semibold text-fg leading-none mt-0.5">{r.year}</span>
                </div>
                
                <div className="w-full sm:flex-1 sm:w-auto min-w-0 order-3 sm:order-none mt-1 sm:mt-0">
                  <p className="text-sm font-semibold text-fg hidden sm:block">{MONTHS[r.month-1]} {r.year}</p>
                  <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1 mt-0.5 sm:mt-1 text-[11px] sm:text-xs text-fg-muted">
                    <span className="whitespace-nowrap">{r.presentDays}/{r.workingDays} days</span>
                    {r.lopDays > 0 && <span className="text-red-400 whitespace-nowrap">· {r.lopDays} LOP</span>}
                    <span className="whitespace-nowrap">· Gross: {INR(r.grossEarnings)}</span>
                    {r.totalDeductions > 0 && <span className="text-red-400 whitespace-nowrap">· Ded: {INR(r.totalDeductions)}</span>}
                  </div>
                </div>

                <div className="text-right shrink-0 ml-auto order-2 sm:order-none">
                  <p className="text-sm sm:text-base font-semibold text-fg">{INR(r.netPay)}</p>
                  <span className={`text-[9px] sm:text-[10px] font-medium px-1.5 py-0.5 rounded-full ${STATUS[r.status]?.color}`}>
                    {STATUS[r.status]?.label}
                  </span>
                </div>

                <div className={`w-8 h-8 flex items-center justify-center shrink-0 rounded-lg transition-colors order-2 sm:order-none ${
                  (fetchingDetail && pendingFetch?.month === r.month && pendingFetch?.year === r.year) ? 'bg-brand-100' : 'text-fg-subtle group-hover:text-brand-500 group-hover:bg-brand-50'
                }`}>
                  {(fetchingDetail && pendingFetch?.month === r.month && pendingFetch?.year === r.year)
                    ? <div className="w-4 h-4 border-2 border-brand-500 border-t-transparent rounded-full animate-spin"/>
                    : <FileText className="w-4 h-4" />}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && <PayslipDetailModal record={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
