import api from './api';
import { QueryClient } from '@tanstack/react-query';

export async function completeChecklistStep(step: string, qc?: QueryClient) {
  try {
    await api.patch(`/organizations/current/checklist/${step}`);
    qc?.invalidateQueries({ queryKey: ['setup-checklist'] });
  } catch {
    // Never let this break the main action
  }
}
