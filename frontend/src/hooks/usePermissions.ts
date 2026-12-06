import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';

export function usePermissions() {
    const { user } = useAuth();
    const role = user?.role;

    const { data: myRole, isLoading } = useQuery({
        queryKey: ['my-role'],
        queryFn: () => api.get('/rbac/my-role').then(r => r.data.data || r.data),
        enabled: !!user,
        staleTime: 5 * 60 * 1000,
    });

    const hasPermission = (action: string) => {
        if (!user) return false;
        
        // Admins bypass all granular permission checks
        if (role === 'SUPER_ADMIN' || role === 'ORG_ADMIN') {
            return true;
        }

        const permissions = myRole?.permissions || [];
        return permissions.includes(action);
    };

    return {
        hasPermission,
        permissions: myRole?.permissions || [],
        systemRole: myRole?.systemRole,
        customRole: myRole?.customRole,
        isLoading
    };
}
