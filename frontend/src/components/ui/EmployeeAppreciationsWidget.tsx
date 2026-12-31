import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import CreateAppreciationModal from '@/components/modal/CreateAppreciationModal';
import { Btn, Panel, Skeleton } from '@/components/ui/primitives';
import api from '@/lib/api';
import { getAvatarUrl } from '@/lib/utils';

export function EmployeeAppreciationsWidget({ isHr, restrictToManagerId }: { isHr?: boolean; restrictToManagerId?: string }) {
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useQuery({ queryKey: ['appreciations'], queryFn: () => api.get('/appreciations').then((r) => r.data.data || r.data) });
  const list: any[] = Array.isArray(data) ? data : [];
  return (
    <Panel title="Thank you" action={isHr && <Btn size="sm" variant="secondary" onClick={() => setOpen(true)}>Thank someone</Btn>}>
      {isLoading ? <Skeleton className="h-24" /> : list.length === 0 ? <p className="text-[15px] text-fg-muted">No thank-yous yet.</p> : (
        <ul className="max-h-80 space-y-1 overflow-y-auto">
          {list.map((a) => {
            const name = `${a.employee?.firstName ?? ''} ${a.employee?.lastName ?? ''}`.trim();
            return (
              <li key={a.id} className="flex min-h-12 items-center gap-3">
                <img src={a.employee?.profilePhoto || getAvatarUrl(name)} alt="" className="h-9 w-9 rounded-full object-cover" />
                <div className="min-w-0 flex-1"><p className="truncate text-[19px] font-semibold tracking-[-0.012em] text-fg">{name}</p><p className="truncate text-[14px] text-fg-muted">{a.awardName}</p></div>
                <span className="text-[14px] text-fg-muted">{format(new Date(a.date), 'd MMM')}</span>
              </li>
            );
          })}
        </ul>
      )}
      {open && <CreateAppreciationModal onClose={() => setOpen(false)} managerId={restrictToManagerId} />}
    </Panel>
  );
}
