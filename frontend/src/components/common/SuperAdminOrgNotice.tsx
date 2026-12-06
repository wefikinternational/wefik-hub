'use client';
import { Shield } from 'lucide-react';
import Link from 'next/link';

export function SuperAdminOrgNotice({ page }: { page: string }) {
  return (
    <div className="p-6">
      <div className="bg-violet-50 border border-violet-200 rounded-xl p-6 flex items-start gap-4 max-w-2xl">
        <div className="w-10 h-10 bg-violet-100 rounded-lg flex items-center justify-center shrink-0 mt-0.5">
          <Shield className="w-5 h-5 text-violet-600" />
        </div>
        <div>
          <h3 className="font-semibold text-violet-900">Super Admin — No Organization Context</h3>
          <p className="text-violet-700 text-sm mt-1.5">
            The <strong>{page}</strong> page is organization-scoped. Super Admin has no assigned organization.
          </p>
          <p className="text-violet-600 text-sm mt-1">
            To manage {page.toLowerCase()}, log in as an <strong>Org Admin</strong> or <strong>HR Manager</strong> for a specific organization.
          </p>
          <Link href="/organizations"
            className="inline-flex items-center gap-1.5 mt-3 text-sm font-medium text-violet-700 hover:text-violet-900 transition-colors">
            <Shield className="w-3.5 h-3.5" />
            View all organizations →
          </Link>
        </div>
      </div>
    </div>
  );
}
