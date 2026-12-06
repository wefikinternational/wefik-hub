export const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const fmtDuration = (sec?: number | null) => {
  if (!sec) return '';
  if (sec < 60) return `${Math.round(sec)} sec`;
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
};

export const statusLabel: Record<string, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  OVERDUE: 'Overdue',
  PENDING_APPROVAL: 'Waiting for approval',
  REJECTED: 'Needs another look',
};

export const statusStyle: Record<string, string> = {
  NOT_STARTED: 'bg-slate-100 text-slate-600',
  IN_PROGRESS: 'bg-blue-50 text-blue-700',
  COMPLETED: 'bg-green-50 text-green-700',
  OVERDUE: 'bg-red-50 text-red-700',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-700',
  REJECTED: 'bg-red-50 text-red-700',
};

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
