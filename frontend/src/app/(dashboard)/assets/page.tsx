'use client';
import Topbar from '@/components/layout/Topbar';
import { useAuth } from '@/lib/auth';
import AssetInventoryHR from '@/components/assets/AssetInventoryHR';
import MyAssetsView from '@/components/assets/MyAssetsView';

/** HR / Admin manage the inventory; everyone else sees their own assigned assets, read-only. */
export default function AssetsPage() {
    const { user, loading } = useAuth() as any;
    const isHr = user?.role === 'ORG_ADMIN' || user?.role === 'HR_MANAGER';

    return (
        <div>
            <Topbar title={isHr ? 'Asset Inventory' : 'My Assets'} breadcrumb={['Workplace', isHr ? 'Asset Inventory' : 'My Assets']} />
            {loading || !user ? null : isHr ? <AssetInventoryHR /> : <MyAssetsView />}
        </div>
    );
}