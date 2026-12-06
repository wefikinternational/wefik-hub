'use client';
import { useState } from 'react';
import Topbar from '@/components/layout/Topbar';
import { useEffectiveRole } from '@/lib/useEffectiveRole';
import NoPermission from '@/components/ui/NoPermission';
import { SuperAdminOrgNotice } from '@/components/common/SuperAdminOrgNotice';
import { useAuth } from '@/lib/auth';
import LevelsTab from '@/components/settings/org-structure/LevelsTab';
import DepartmentsTab from '@/components/settings/org-structure/DepartmentsTab';
import DesignationsTab from '@/components/settings/org-structure/DesignationsTab';
import { Button } from '@/components/common/Button';

const tabs = [
	{ id: 'levels', label: 'Levels', component: LevelsTab },
	{ id: 'departments', label: 'Departments', component: DepartmentsTab },
	{ id: 'designations', label: 'Designations', component: DesignationsTab },
];

export default function OrgStructureSettingsPage() {
	const [activeTab, setActiveTab] = useState<{
		id: string;
		label: string;
		component: React.ComponentType;
	}>(tabs[0]);
	const { canViewDepartments, loading } = useEffectiveRole();
	const { user } = useAuth();

	if (loading) {
		return (
			<div className="flex items-center justify-center h-64">
				<div className="w-8 h-8 border-4 border-brand-500 border-t-transparent rounded-full animate-spin"></div>
			</div>
		);
	}

	// Assuming departments permission covers org structure
	if (!canViewDepartments) return (
		<div><Topbar title="Org Structure" /><NoPermission action="manage org structure" /></div>
	);

	if (user?.role === 'SUPER_ADMIN') {
		return <div><Topbar title="Org Structure" /><SuperAdminOrgNotice page="Org Structure" /></div>;
	}

	return (
		<div>
			<Topbar title="Organization Structure" subtitle="Manage levels, departments, and designations" />
			<div className="px-4 sm:px-6 pt-4 flex max-w-full overflow-hidden">
				<div className=" px-3 py-2 rounded-md max-w-full overflow-x-auto scrollbar-hide">
					<nav className="-mb-px flex flex-nowrap space-x-2 w-max">
						{tabs.map(tab => (
							<Button
								className={`!rounded-full text-white flex-shrink-0 ${activeTab.id != tab.id ? "bg-white !text-gray-600 hover:!text-gray-900 hover:bg-white" : ""}`}
								key={tab.id}
								onClick={() => setActiveTab(tab)}
								label={tab.label}
							/>
						))}
					</nav>
				</div>
			</div>
			<div className="p-4 sm:p-6">
				<activeTab.component />
			</div>
		</div>
	);
}
