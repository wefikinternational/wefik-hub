'use client';
import { useState } from 'react';
import { redirect } from 'next/navigation';
import Topbar from '@/components/layout/Topbar';
import PayRules from '@/components/payroll/PayRules';
import PfPeople from '@/components/payroll/PfPeople';
import StatutoryConfigPanel from '@/components/payroll/StatutoryConfigPanel';
import { Tabs } from '@/components/ui/primitives';
import { useEffectiveRole } from '@/lib/useEffectiveRole';

type Tab = 'rules' | 'people' | 'rates';

export default function PaySettingsPage() {
	const { canManagePayrollSettings, loading } = useEffectiveRole();
	const [tab, setTab] = useState<Tab>('rules');
	if (!loading && !canManagePayrollSettings) redirect('/404');
	return (
		<div>
			<Topbar title="Pay settings" />
			<div className="space-y-5 px-4 pb-6 pt-3 sm:px-6">
				<Tabs<Tab> value={tab} onChange={setTab} items={[{ value: 'rules', label: 'Pay rules' }, { value: 'people', label: 'PF and ESI by person' }, { value: 'rates', label: 'PF, ESI and tax rates' }]} />
				{tab === 'rules' && <PayRules />}
				{tab === 'people' && <PfPeople />}
				{tab === 'rates' && <div className="max-w-4xl"><StatutoryConfigPanel /></div>}
			</div>
		</div>
	);
}
