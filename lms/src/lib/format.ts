export const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export const fmtDuration = (sec?: number | null) => {
  if (!sec) return '';
  if (sec < 60) return `${Math.round(sec)} sec`;
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}`.trim();
};

export const plural = (n: number | null | undefined, one: string, many = `${one}s`) => `${n ?? 0} ${n === 1 ? one : many}`;

/** Minutes in words, rounded: "45 minutes", "an hour", "2 hours". */
export const longTime = (min: number) => {
  if (min < 55) return `${min} minutes`;
  const h = Math.round(min / 30) / 2;
  return h === 1 ? 'an hour' : `${h} hours`;
};

export const statusLabel: Record<string, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Finished',
  OVERDUE: 'Overdue',
  PENDING_APPROVAL: 'Waiting for approval',
  REJECTED: 'Needs another look',
};

export const statusStyle: Record<string, string> = {
  NOT_STARTED: 'bg-surface-3 text-fg-2',
  IN_PROGRESS: 'area area-leave',
  COMPLETED: 'bg-brand-100 text-brand-700',
  OVERDUE: 'bg-red-50 text-red-700',
  PENDING_APPROVAL: 'area area-time',
  REJECTED: 'bg-red-50 text-red-700',
};

export const cn = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');
