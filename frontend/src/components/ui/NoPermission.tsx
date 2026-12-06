'use client';
import { ShieldOff } from 'lucide-react';

interface NoPermissionProps {
  action?: string; // e.g. "view attendance matrix"
}

export default function NoPermission({ action }: NoPermissionProps) {
  return (
    <div className="flex flex-col items-center justify-center py-24 px-6 text-center">
      <div className="w-14 h-14 bg-red-50 rounded-2xl flex items-center justify-center mb-4">
        <ShieldOff className="w-7 h-7 text-red-400" />
      </div>
      <p className="text-base font-bold text-gray-800">Access Denied</p>
      <p className="text-sm text-gray-500 mt-2 max-w-sm">
        {action
          ? <>You don't have permission to <strong>{action}</strong>.</>
          : "You don't have permission to access this page."}
      </p>
      <p className="text-xs text-gray-400 mt-3">
        Contact your administrator to request access.
      </p>
    </div>
  );
}
