'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { X } from 'lucide-react';
import { usePermissions } from '@/hooks/usePermissions';
import { useAuth } from '@/lib/auth';
import { cn } from '@/lib/utils';

export const unwrap = (res: any) => res?.data?.data ?? res?.data;

export const inputCls =
  'w-full px-3 py-2 bg-white border border-gray-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 placeholder-gray-400 text-gray-900';
export const labelCls = 'block text-xs font-semibold text-gray-600 mb-1';
export const btnPrimary =
  'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed';
export const btnGhost =
  'inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-sm font-medium disabled:opacity-50';
export const btnDanger =
  'inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-red-200 bg-white hover:bg-red-50 text-red-600 text-sm font-medium disabled:opacity-50';
export const cardCls = 'bg-white border border-gray-200 rounded-xl';

/** What the signed-in user may do in Learning admin. Mirrors backend PermissionsGuard. */
export function useLearningAccess() {
  const { user } = useAuth();
  const { hasPermission, isLoading } = usePermissions();
  const admin = user?.role === 'ORG_ADMIN' || user?.role === 'SUPER_ADMIN';
  const can = (p: string) => admin || hasPermission(p);
  const view = can('learning:view') || can('learning:manage') || can('learning:grade') || can('learning:reports');
  return {
    loading: isLoading,
    view,
    manage: can('learning:manage'),
    grade: can('learning:grade') || can('learning:manage'),
    reports: can('learning:reports') || can('learning:manage'),
  };
}

const TABS = [
  { href: '/learning', label: 'Courses' },
  { href: '/learning/paths', label: 'Learning Paths' },
  { href: '/learning/rules', label: 'Assignment Rules' },
  { href: '/learning/question-banks', label: 'Question Bank' },
  { href: '/learning/progress', label: 'Progress & Grading' },
];

export function LearningTabs() {
  const pathname = usePathname();
  return (
    <div className="flex gap-1 border-b border-gray-200 mb-5 overflow-x-auto">
      {TABS.map((t) => {
        const active = t.href === '/learning' ? pathname === '/learning' || pathname.startsWith('/learning/courses') : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={cn(
              'px-4 py-2 text-sm font-medium border-b-2 -mb-px whitespace-nowrap',
              active ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-800',
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </div>
  );
}

const STATUS_STYLE: Record<string, string> = {
  DRAFT: 'bg-gray-100 text-gray-600',
  PUBLISHED: 'bg-green-50 text-green-700',
  ARCHIVED: 'bg-amber-50 text-amber-700',
  NOT_STARTED: 'bg-gray-100 text-gray-600',
  IN_PROGRESS: 'bg-blue-50 text-blue-700',
  COMPLETED: 'bg-green-50 text-green-700',
  OVERDUE: 'bg-red-50 text-red-700',
  REVOKED: 'bg-gray-100 text-gray-400 line-through',
  PENDING_APPROVAL: 'bg-amber-50 text-amber-700',
  REJECTED: 'bg-red-50 text-red-700',
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn('inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold', STATUS_STYLE[status] ?? 'bg-gray-100 text-gray-600')}>
      {status.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}
    </span>
  );
}

export function ProgressBar({ pct }: { pct: number }) {
  return (
    <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
      <div className="h-full bg-brand-500 rounded-full" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function Modal({
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={onClose}>
      <div
        className={cn('bg-white rounded-xl shadow-xl w-full max-h-[90vh] flex flex-col', wide ? 'max-w-3xl' : 'max-w-lg')}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-gray-100">
          <h3 className="text-base font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-gray-100 text-gray-500" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="px-5 py-3 border-t border-gray-100 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}

export const fmtDate = (d?: string | null) =>
  d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';

export const errMsg = (e: any, fallback = 'Something went wrong') => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m.join(', ') : m || fallback;
};

export const LESSON_TYPES = [
  { value: 'YOUTUBE', label: 'YouTube video' },
  { value: 'DRIVE', label: 'Google Drive / Docs' },
  { value: 'UDEMY', label: 'Udemy course' },
  { value: 'EXTERNAL_LINK', label: 'External link' },
  { value: 'FILE', label: 'File (link)' },
  { value: 'TEXT', label: 'Text / article' },
  { value: 'ASSIGNMENT', label: 'Assignment (trainer grades)' },
];

export const COMPLETION_RULES: Record<string, { label: string; types: string[] }> = {
  VIDEO_WATCHED_90: { label: 'Watched 90% of the video', types: ['YOUTUBE'] },
  OPENED: { label: 'Opened', types: ['YOUTUBE', 'DRIVE', 'EXTERNAL_LINK', 'FILE', 'TEXT'] },
  ACKNOWLEDGED: { label: 'Learner clicks "Mark as done"', types: ['YOUTUBE', 'DRIVE', 'EXTERNAL_LINK', 'FILE', 'TEXT'] },
  SELF_REPORT_WITH_PROOF: { label: 'Upload proof, HR approves', types: ['UDEMY', 'EXTERNAL_LINK', 'FILE', 'DRIVE', 'YOUTUBE', 'TEXT'] },
  TRAINER_GRADED: { label: 'Trainer passes the submission', types: ['ASSIGNMENT'] },
};

export const TARGET_TYPES = [
  { value: 'ALL', label: 'All employees' },
  { value: 'DEPARTMENT', label: 'Department' },
  { value: 'DESIGNATION', label: 'Job role (designation)' },
  { value: 'LEVEL', label: 'Level' },
  { value: 'EMPLOYEE', label: 'One employee' },
];
