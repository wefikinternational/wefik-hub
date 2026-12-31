'use client';
import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import UpgradeGate from '@/components/ui/UpgradeGate';
import {
  Key, Plus, Copy, Eye, EyeOff, Trash2, ShieldOff, Check,
  AlertTriangle, Clock, Globe, ChevronDown, ChevronUp, BookOpen,
} from 'lucide-react';
import { format } from 'date-fns';
import Link from 'next/link';
import Input from '@/components/ui/Input';
import { Button } from '@/components/common/Button';

const SCOPE_GROUPS = [
  { label: 'Employees', scopes: ['employees:read', 'employees:write'] },
  { label: 'Attendance', scopes: ['attendance:read'] },
  { label: 'Leaves', scopes: ['leaves:read', 'leaves:write'] },
  { label: 'Payroll', scopes: ['payroll:read'] },
  { label: 'Departments', scopes: ['departments:read'] },
  { label: 'Reports', scopes: ['reports:read'] },
];

// ── New Key Modal ─────────────────────────────────────────────────────────────
function NewKeyModal({ scopeDefs, onClose }: { scopeDefs: any[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['employees:read']);
  const [expiresAt, setExpiresAt] = useState('');
  const [createdKey, setCreatedKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: () => api.post('/api-keys', { name, scopes, expiresAt: expiresAt || undefined }),
    onSuccess: (res) => {
      const data = res.data.data || res.data;
      setCreatedKey(data.key);
      qc.invalidateQueries({ queryKey: ['api-keys'] });
    },
    onError: (e: any) => setError(e.response?.data?.message || 'Failed to create key'),
  });

  const copyKey = () => {
    if (!createdKey) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(createdKey)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
        .catch(err => {
          console.error('Failed to copy via Clipboard API, using fallback:', err);
          fallbackCopy(createdKey);
        });
    } else {
      fallbackCopy(createdKey);
    }
  };

  const fallbackCopy = (text: string) => {
    try {
      const textArea = document.createElement('textarea');
      textArea.value = text;
      textArea.style.position = 'fixed';
      textArea.style.top = '0';
      textArea.style.left = '0';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      const successful = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (successful) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } else {
        alert('Failed to copy. Please select and copy the key manually.');
      }
    } catch (err) {
      console.error('Fallback copy failed:', err);
      alert('Failed to copy. Please select and copy the key manually.');
    }
  };

  const toggleScope = (s: string) =>
    setScopes(prev => prev.includes(s) ? prev.filter(x => x !== s) : [...prev, s]);

  if (createdKey) return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-surface rounded-3xl shadow-2xl w-full max-w-md p-6 border border-line">
        <div className="w-10 h-10 bg-emerald-100 rounded-xl flex items-center justify-center mb-4">
          <Key className="w-5 h-5 text-emerald-600" />
        </div>
        <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg mb-1">API Key Created</h2>
        <div className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-lg p-3 mb-4">
          <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
          <p className="text-xs text-amber-700 font-medium">Copy this key now — it will never be shown again.</p>
        </div>
        <div className="bg-stone-900 rounded-lg p-3 mb-4 flex items-center gap-2">
          <code className="text-xs text-emerald-400 flex-1 break-all font-mono">{createdKey}</code>
          <button onClick={copyKey} className="text-fg-subtle hover:text-white shrink-0 transition-colors">
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
        <button onClick={onClose}
          className="w-full bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold py-2.5 rounded-lg">
          I've copied the key, close
        </button>
      </div>
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="bg-surface rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-line">
          <h2 className="text-[19px] font-semibold tracking-[-0.012em] text-fg">New API Key</h2>
          <button onClick={onClose} className="text-fg-subtle hover:text-fg-2 text-lg leading-none">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-fg-2 mb-1.5">Key Name *</label>
            <Input value={name} onChange={e => setName(e.target.value)}
              placeholder="e.g. Production Integration, Zapier Webhook"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-fg-2 mb-2">Permissions (Scopes)</label>
            <div className="border border-line rounded-xl overflow-hidden divide-y divide-line">
              {SCOPE_GROUPS.map(group => (
                <div key={group.label} className="p-3">
                  <p className="text-2xs font-semibold text-fg-subtle tracking-wide mb-2">{group.label}</p>
                  <div className="flex flex-wrap gap-2">
                    {group.scopes.map(s => {
                      const def = scopeDefs.find((d: any) => d.key === s);
                      const checked = scopes.includes(s);
                      return (
                        <label key={s} className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border cursor-pointer text-xs transition-all ${checked ? 'bg-brand-50 border-brand-300 text-brand-700' : 'border-line text-fg-2 hover:border-line-strong'
                          }`}>
                          <Input type="checkbox" checked={checked} onChange={() => toggleScope(s)} className="accent-brand-600" />
                          <span className="font-mono font-medium">{s}</span>
                          {def && <span className="text-fg-subtle hidden md:inline">— {def.desc}</span>}
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-fg-2 mb-1.5">
              Expiry Date <span className="text-fg-subtle font-normal">(leave blank for no expiry)</span>
            </label>
            <Input type="date" value={expiresAt} onChange={e => setExpiresAt(e.target.value)}
              min={new Date().toISOString().split('T')[0]}
            />
          </div>

          {error && <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        </div>
        <div className="flex gap-3 px-5 py-4 border-t border-line">
          <button onClick={() => mutation.mutate()} disabled={!name.trim() || !scopes.length || mutation.isPending}
            className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-lg">
            <Key className="w-4 h-4" />{mutation.isPending ? 'Creating…' : 'Create Key'}
          </button>
          <button onClick={onClose} className="px-5 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2">Cancel</button>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function ApiKeysPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [showModal, setShowModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<any>(null);

  const { data: planInfo } = useQuery({
    queryKey: ['org-plan'],
    queryFn: () => api.get('/organizations/current/plan').then(r => r.data.data || r.data),
    enabled: user?.role === 'ORG_ADMIN',
    retry: false,
  });

  const isPlanGated = (planInfo?.plan ?? 'STARTER') !== 'ENTERPRISE';

  const { data: keys, isLoading } = useQuery({
    queryKey: ['api-keys'],
    queryFn: () => api.get('/api-keys').then(r => r.data.data || r.data),
    enabled: !isPlanGated,
    retry: false,
  });

  const { data: scopeDefs } = useQuery({
    queryKey: ['api-scopes'],
    queryFn: () => api.get('/api-keys/scopes').then(r => r.data.data || r.data),
    enabled: !isPlanGated,
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/api-keys/${id}/revoke`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['api-keys'] }),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api-keys/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['api-keys'] }); setDeleteConfirm(null); },
  });

  return (
    <div>
      <Topbar title="API Keys" breadcrumb={['Settings']} />
      <div className="px-5 py-4 space-y-5">

        {isPlanGated ? (
          <div className="bg-surface rounded-2xl border border-line">
            <UpgradeGate feature="API Access" requiredPlan="ENTERPRISE" />
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-fg-muted">Generate API keys to integrate WefikHR with other systems.</p>
                <Link href="/settings/api-docs" className="text-xs text-brand-600 hover:underline flex items-center gap-1 mt-0.5">
                  <BookOpen className="w-3 h-3" /> View API Documentation →
                </Link>
              </div>
              <Button
                onClick={() => setShowModal(true)}
                label="New API Key"
                icon={<Plus className="w-3.5" />}
                className='text-white'
              />
            </div>

            {/* Rate limit info */}
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 flex items-start gap-3">
              <Clock className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
              <div className="text-xs text-blue-700">
                <p className="font-semibold">Rate Limits</p>
                <p className="mt-0.5">API keys are limited to <strong>1,000 requests/hour</strong> and <strong>10,000 requests/day</strong> per key. Exceeding limits returns HTTP 429.</p>
              </div>
            </div>

            {/* Keys list */}
            {isLoading ? (
              <div className="space-y-2">{[...Array(2)].map((_, i) => <div key={i} className="h-16 bg-surface-3 rounded-xl animate-pulse" />)}</div>
            ) : !keys?.length ? (
              <div className="text-center py-16 bg-surface rounded-xl border border-dashed border-line-strong">
                <Key className="w-10 h-10 text-gray-200 mx-auto mb-3" />
                <p className="text-sm font-medium text-fg-muted">No API keys yet</p>
                <p className="text-xs text-fg-subtle mt-1">Create your first key to start integrating</p>
              </div>
            ) : (
              <div className="space-y-2">
                {(keys as any[]).map(key => (
                  <div key={key.id} className={`bg-surface rounded-xl border px-4 py-3.5 ${key.isActive ? 'border-line' : 'border-line opacity-60'}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-sm font-semibold text-fg">{key.name}</p>
                          {!key.isActive && <span className="text-2xs bg-red-100 text-red-600 font-semibold px-1.5 py-0.5 rounded-full">REVOKED</span>}
                          {key.expiresAt && new Date(key.expiresAt) < new Date() && (
                            <span className="text-2xs bg-amber-100 text-amber-700 font-semibold px-1.5 py-0.5 rounded-full">EXPIRED</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 mt-1 flex-wrap">
                          <code className="text-xs font-mono text-fg-muted bg-surface-3 px-2 py-0.5 rounded">{key.keyPrefix}••••••••••••••••</code>
                          <span className="text-xs text-fg-subtle">
                            {key.lastUsedAt ? `Last used ${format(new Date(key.lastUsedAt), 'dd MMM yyyy')}` : 'Never used'}
                          </span>
                          {key.expiresAt && (
                            <span className="text-xs text-fg-subtle">
                              Expires {format(new Date(key.expiresAt), 'dd MMM yyyy')}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1 mt-2">
                          {(key.scopes as string[]).map(s => (
                            <span key={s} className="text-2xs font-mono bg-brand-50 text-brand-700 px-1.5 py-0.5 rounded">{s}</span>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {key.isActive && (
                          <button onClick={() => revokeMutation.mutate(key.id)}
                            disabled={revokeMutation.isPending}
                            className="flex items-center gap-1 text-xs text-amber-600 border border-amber-200 hover:bg-amber-50 px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50">
                            <ShieldOff className="w-3 h-3" /> Revoke
                          </button>
                        )}
                        <button onClick={() => setDeleteConfirm(key)}
                          className="p-1.5 text-fg-subtle hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                          title="Delete API Key">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {showModal && <NewKeyModal scopeDefs={scopeDefs ?? []} onClose={() => setShowModal(false)} />}

      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setDeleteConfirm(null);
            }
          }}
        >
          <div className="bg-surface rounded-3xl shadow-xl w-full max-w-sm p-6">
            <Trash2 className="w-8 h-8 text-red-500 mb-3" />
            <h3 className="font-semibold text-fg">Delete "{deleteConfirm.name}"?</h3>
            <p className="text-sm text-fg-muted mt-1 mb-4">Any integrations using this key will stop working immediately.</p>
            <div className="flex gap-3">
              <button onClick={() => deleteMutation.mutate(deleteConfirm.id)} disabled={deleteMutation.isPending}
                className="flex-1 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold py-2.5 rounded-lg disabled:opacity-60">
                {deleteMutation.isPending ? 'Deleting…' : 'Delete'}
              </button>
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2">Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
