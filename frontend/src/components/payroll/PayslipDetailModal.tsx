import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { format } from 'date-fns';
import { Download, X } from 'lucide-react';

const INR = (n: number) => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const STATUS: Record<string, { label: string; color: string }> = {
  PROCESSED: { label: 'Processed', color: 'bg-amber-100 text-amber-700' },
  PAID: { label: 'Paid', color: 'bg-emerald-100 text-emerald-700' },
  ON_HOLD: { label: 'On Hold', color: 'bg-red-100 text-red-700' },
};

import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';

export function PayslipDetailModal({ record: initialRecord, onClose }: { record: any; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  if (!initialRecord) return null;

  // Fetch full payslip details including org info if missing
  const { data: fullRecord } = useQuery({
    queryKey: ['payslip-full', initialRecord.employeeId, initialRecord.year, initialRecord.month],
    queryFn: () => api.get(`/payroll/payslip/${initialRecord.employeeId}/${initialRecord.year}/${initialRecord.month}`).then(r => r.data.data || r.data),
    enabled: !initialRecord.employee?.org,
    initialData: initialRecord.employee?.org ? initialRecord : undefined,
  });

  const record = fullRecord || initialRecord;
  const emp = record.employee;
  const org = emp?.org || {};

  const content = (
    <div className="payslip-print-container fixed inset-0 bg-gray-900/40 flex items-center justify-center z-[100] p-4">
      <style>{`
        @page {
          margin: 0;
          size: auto;
        }
        @media print {
          body > *:not(.payslip-print-container) {
            display: none !important;
          }
          body {
            background-color: white !important;
          }
          .payslip-print-container {
            position: absolute !important;
            inset: 0 !important;
            display: block !important;
            background: white !important;
            padding: 0 !important;
          }
          #payslip-content {
            box-shadow: none !important;
            border: none !important;
            max-height: none !important;
            width: 100% !important;
            max-width: 100% !important;
            zoom: 0.95;
            page-break-inside: avoid;
          }
          #payslip-scroll-area {
            overflow: visible !important;
            max-height: none !important;
          }
        }
      `}</style>
      <div className="bg-white rounded-md w-full max-w-3xl flex flex-col max-h-[90vh] overflow-hidden" id="payslip-content">

        {/* Clean Header */}
        <div className="px-5 sm:px-8 py-5 sm:py-6 border-b border-gray-100 flex flex-row flex-wrap sm:flex-nowrap items-start justify-between gap-4 bg-white shrink-0">
          <div className="flex items-center gap-4">
            {org.logoUrl ? (
              <img src={org.logoUrl} alt={org.name} className="h-10 w-10 object-contain rounded shrink-0" />
            ) : (
              <div className="w-10 h-10 bg-brand-50 text-brand-700 rounded flex items-center justify-center shrink-0">
                <span className="font-bold text-xl">{(org.name || 'C').charAt(0)}</span>
              </div>
            )}
            <div>
              <h1 className="text-gray-900 font-bold text-lg leading-tight">{org.name || 'Company Name'}</h1>
              {(org.address || org.city) && (
                <p className="text-gray-500 text-xs mt-0.5">
                  {[org.address, org.city, org.state, org.pincode].filter(Boolean).join(', ')}
                </p>
              )}
              <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1">
                {org.cinNumber && <span className="text-gray-400 text-[10px]">CIN: {org.cinNumber}</span>}
                {org.panNumber && <span className="text-gray-400 text-[10px]">PAN: {org.panNumber}</span>}
                {org.gstNumber && <span className="text-gray-400 text-[10px]">GST: {org.gstNumber}</span>}
                {org.epfNumber && <span className="text-gray-400 text-[10px]">EPFO: {org.epfNumber}</span>}
                {org.esiNumber && <span className="text-gray-400 text-[10px]">ESI: {org.esiNumber}</span>}
              </div>
            </div>
          </div>
          <div className="text-right flex flex-col items-end">
            <h2 className="text-gray-900 font-bold tracking-widest uppercase text-sm">Payslip</h2>
            <p className="text-gray-500 text-xs mt-0.5 mb-2">{MONTHS[record.month - 1]} {record.year}</p>
            <span className={`inline-flex text-[10px] font-bold px-2.5 py-0.5 rounded-md ${STATUS[record.status]?.color || 'bg-gray-100 text-gray-700'}`}>
              {STATUS[record.status]?.label || record.status}
            </span>
          </div>
        </div>

        <div className="p-5 sm:p-8 pb-4 overflow-y-auto scrollbar-none shrink" id="payslip-scroll-area">
          {/* Highlighted Net Pay Section */}
          <div className="bg-brand-50 border border-brand-100/50 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-0 mb-6 sm:mb-8">
            <div>
              <p className="text-brand-700 text-xs font-bold uppercase tracking-wider mb-1">Net Pay (In Hand)</p>
              <p className="text-brand-900 text-4xl font-extrabold tracking-tight">{INR(record.netPay)}</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-brand-800 text-sm font-medium">For {MONTHS[record.month - 1]} {record.year}</p>
              {record.status === 'PAID' && record.processedAt && (
                <p className="text-brand-600 text-xs mt-1">Paid on {format(new Date(record.processedAt), 'dd MMM yyyy')}</p>
              )}
            </div>
          </div>

          {/* Details & Attendance Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-10 mb-6 sm:mb-8">
            {/* Employee Details */}
            <div>
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 mb-4">Employee Details</h3>
              <div className="grid grid-cols-2 gap-y-4 gap-x-2 sm:gap-x-4">
                {[
                  ['Name', `${emp?.firstName || ''} ${emp?.lastName || ''}`.trim()],
                  ['Employee ID', emp?.employeeCode],
                  ['Designation', emp?.designation?.name || '—'],
                  ['Department', emp?.department?.name || '—'],
                  ['Date of Joining', emp?.joiningDate ? format(new Date(emp.joiningDate), 'dd MMM yyyy') : '—']
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <p className="text-xs text-gray-500 mb-1">{label as string}</p>
                    <p className="text-sm font-medium text-gray-900 break-words">{value as string}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Attendance Details */}
            <div>
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest border-b border-gray-100 pb-2 mb-4">Attendance & Time</h3>
              <div className="grid grid-cols-2 gap-y-4 gap-x-2 sm:gap-x-4">
                {[
                  ['Working Days', record.workingDays],
                  ['Days Present', record.presentDays],
                  ['Paid Days', Math.max(0, record.workingDays - (record.lopDays || 0))],
                  ['LOP Days', record.lopDays || 0],
                  ...(() => {
                    const ot = record.componentSnapshot?.find((c: any) => c.code === 'overtime');
                    return ot ? [['Overtime', ot.hours ? `${ot.hours} hrs` : 'Paid']] : [];
                  })()
                ].map(([label, value]) => (
                  <div key={label as string}>
                    <p className="text-xs text-gray-500 mb-1">{label as string}</p>
                    <p className={`text-sm font-medium break-words ${label === 'LOP Days' && (value as number) > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                      {value as string}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Financials Table */}
          <div className="border border-gray-200 rounded-xl overflow-x-auto mb-6">
            <div className="min-w-[500px]">
              <div className="flex bg-gray-50/50 border-b border-gray-200">
                <div className="flex-1 px-6 py-3 border-r border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-wider">Earnings</div>
                <div className="flex-1 px-6 py-3 text-xs font-bold text-gray-500 uppercase tracking-wider">Deductions</div>
              </div>

              <div className="flex bg-white min-h-[160px]">
                {/* Earnings */}
                <div className="flex-1 px-6 py-5 border-r border-gray-200 space-y-3">
                  {record.componentSnapshot ? (
                    record.componentSnapshot.filter((c: any) => c.type === 'EARNING' && Number(c.amount) > 0).map((c: any, i: number) => (
                      <div key={`${c.code}-${i}`} className="flex justify-between items-center">
                        <span className="text-sm text-gray-600">{c.name}</span>
                        <span className="text-sm font-medium text-gray-900">{INR(c.amount)}</span>
                      </div>
                    ))
                  ) : (
                    [
                      ['Basic Salary', record.basic],
                      ['HRA', record.hra],
                      ['Conveyance / TA', record.conveyance],
                      ['Medical Allowance', record.medicalAllow],
                      ['Special Allowance', record.specialAllow],
                      ['Other Allowances', record.otherAllow],
                    ].filter(([, v]) => (v as number) > 0).map(([k, v]) => (
                      <div key={k as string} className="flex justify-between items-center">
                        <span className="text-sm text-gray-600">{k as string}</span>
                        <span className="text-sm font-medium text-gray-900">{INR(v as number)}</span>
                      </div>
                    ))
                  )}
                </div>

                {/* Deductions */}
                <div className="flex-1 px-6 py-5 space-y-3">
                  {(() => {
                    const snapshotDeductions = record.componentSnapshot
                      ? record.componentSnapshot
                        .filter((c: any) => c.type === 'DEDUCTION' && Number(c.amount) > 0)
                        .map((c: any) => [c.name, c.amount])
                      : [];

                    const fallbackDeductions = record.componentSnapshot
                      ? []
                      : [
                        ['Provident Fund (PF)', record.pfDeduction],
                        ['ESI', record.esiDeduction],
                        ['Professional Tax', record.profTax],
                        ['TDS', record.tds],
                      ].filter(([, v]) => (v as number) > 0);

                    const allDeductions = [...snapshotDeductions, ...fallbackDeductions];

                    return allDeductions.map(([k, v], i) => (
                      <div key={i} className="flex justify-between items-center">
                        <span className="text-sm text-gray-600">{k as string}</span>
                        <span className="text-sm font-medium text-gray-900">{INR(v as number)}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>

              {/* Totals */}
              <div className="flex bg-gray-50/50 border-t border-gray-200">
                <div className="flex-1 px-6 py-4 border-r border-gray-200 flex justify-between items-center">
                  <span className="text-sm font-bold text-gray-900">Gross Earnings</span>
                  <span className="text-base font-bold text-gray-900">{INR(record.grossEarnings)}</span>
                </div>
                <div className="flex-1 px-6 py-4 flex justify-between items-center">
                  <span className="text-sm font-bold text-gray-900">Total Deductions</span>
                  <span className="text-base font-bold text-gray-900">{INR(record.totalDeductions)}</span>
                </div>
              </div>

              {/* Statutory / company-cost lines (paid out of CTC, not deducted from net pay) */}
              {(() => {
                const ctcLines = (record.componentSnapshot || []).filter(
                  (c: any) => c.type === 'EMPLOYER_CONTRIB' && c.showInPayslip !== false && c.amount > 0,
                );
                if (ctcLines.length === 0) return null;
                const total = ctcLines.reduce((sum: number, c: any) => sum + Number(c.amount || 0), 0);
                return (
                  <div className="border-t border-gray-200 bg-white px-6 py-5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Deductions from CTC
                    </p>
                    <p className="text-[11px] text-gray-400 mb-3">
                      Paid by the company out of your CTC (PF, PT and similar). They are not part of your in-hand pay and are not deducted from the net pay above.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-2">
                      {ctcLines.map((c: any, i: number) => (
                        <div key={`${c.code || c.name}-${i}`} className="flex justify-between items-center">
                          <span className="text-sm text-gray-600">{c.name}</span>
                          <span className="text-sm font-medium text-gray-900">{INR(c.amount)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between items-center border-t border-gray-100 mt-3 pt-3">
                      <span className="text-sm font-bold text-gray-900">Total CTC deductions</span>
                      <span className="text-sm font-bold text-gray-900">{INR(total)}</span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Statutory */}
          {(emp?.pfSettings?.uanNumber || org.epfNumber) && (
            <div className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-gray-500 border-t border-gray-100 pt-5 pb-2">
              {emp?.pfSettings?.uanNumber && <span>UAN: <strong className="text-gray-900 font-medium">{emp.pfSettings.uanNumber}</strong></span>}
              {emp?.pfSettings?.pfAccountNumber && <span>PF A/c: <strong className="text-gray-900 font-medium">{emp.pfSettings.pfAccountNumber}</strong></span>}
              {emp?.pfSettings?.esiNumber && <span>ESI: <strong className="text-gray-900 font-medium">{emp.pfSettings.esiNumber}</strong></span>}
              {org.epfNumber && <span>EPFO: <strong className="text-gray-900 font-medium">{org.epfNumber}</strong></span>}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="print:hidden px-5 sm:px-8 py-4 bg-gray-50/50 border-t border-gray-100 flex flex-col-reverse sm:flex-row items-center justify-between gap-4 sm:gap-0 mt-auto shrink-0">
          <p className="text-[10px] text-gray-400 font-medium uppercase tracking-wider text-center sm:text-left">Computer Generated Document</p>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={() => window.print()}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-sm whitespace-nowrap"
            >
              <Download className="w-4 h-4" /> Download PDF
            </button>
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none px-4 py-2 text-sm font-medium text-white bg-gray-900 rounded-lg hover:bg-gray-800 transition-colors shadow-sm"
            >
              Close
            </button>
          </div>
        </div>

      </div>
    </div>
  );

  if (!mounted) return null;
  return createPortal(content, document.body);
}