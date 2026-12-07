'use client';
import { useState, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api';
import {
  Upload, Download, Trash2, FileText, File, Image,
  ChevronDown, ChevronUp, Plus, X, AlertTriangle, Eye,
} from 'lucide-react';
import { format } from 'date-fns';
import Select from '@/components/ui/Select';
import Input from '@/components/ui/Input';

const CATEGORY_COLORS: Record<string, string> = {
  ID_PROOF: 'bg-blue-100 text-blue-700',
  OFFER_LETTER: 'bg-emerald-100 text-emerald-700',
  ADDRESS_PROOF: 'bg-amber-100 text-amber-700',
  MEDICAL: 'bg-red-100 text-red-700',
  LEAVE_MEDICAL: 'bg-orange-100 text-orange-700',
  CONTRACT: 'bg-violet-100 text-violet-700',
  RESUME: 'bg-sky-100 text-sky-700',
  CERTIFICATE: 'bg-pink-100 text-pink-700',
  OTHER: 'bg-surface-3 text-fg-2',
};

const FileIcon = ({ mime, className }: { mime: string, className?: string }) => {
  if (mime.startsWith('image/')) return <Image className={className || "w-4 h-4 text-blue-500"} />;
  if (mime === 'application/pdf') return <FileText className={className || "w-4 h-4 text-red-500"} />;
  return <File className={className || "w-4 h-4 text-fg-subtle"} />;
};

const formatSize = (bytes: number) => {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
};

function UploadModal({ employeeId, categories, onClose, initialCategory }: { employeeId: string; categories: any[]; onClose: () => void; initialCategory?: string }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [form, setForm] = useState({ category: initialCategory || 'ID_PROOF', name: '', notes: '' });
  const [error, setError] = useState('');
  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const mutation = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      fd.append('file', file!);
      fd.append('category', form.category);
      fd.append('name', form.name);
      if (form.notes) fd.append('notes', form.notes);
      return api.post(`/documents/employee/${employeeId}`, fd);
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['docs', employeeId] }); onClose(); },
    onError: (e: any) => setError(e.response?.data?.message || 'Upload failed'),
  });

  const ic = "";

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
      <div className="bg-surface rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4 border border-line shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px]  font-medium text-fg">Upload Document</h2>
          <button onClick={onClose} className="text-fg-subtle hover:text-fg-2"><X className="w-4 h-4" /></button>
        </div>

        <div>
          <label className="block text-xs font-semibold text-fg-2 mb-1.5">Category *</label>
          <Select
            value={form.category}
            onChange={val => set('category', val)}
            options={categories.map(c => ({ value: c.key, label: `${c.label} — ${c.desc}` }))}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-fg-2 mb-1.5">Document Name *</label>
          <Input value={form.name} onChange={e => set('name', e.target.value)}
            placeholder="e.g. Aadhaar Card, Offer Letter Jan 2024"
            className={ic} />
        </div>

        <div>
          <label className="block text-xs font-semibold text-fg-2 mb-1.5">File *</label>
          <div onClick={() => fileRef.current?.click()}
            className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors ${file ? 'border-emerald-300 bg-emerald-50' : 'border-line-strong hover:border-brand-300'
              }`}>
            <Input ref={fileRef} type="file" className="hidden"
              accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx"
              onChange={e => e.target.files?.[0] && setFile(e.target.files[0])} />
            {file ? (
              <div className="flex items-center justify-center gap-2 text-sm text-emerald-700">
                <FileIcon mime={file.type} />
                <span className="font-medium truncate max-w-[200px]">{file.name}</span>
                <span className="text-xs text-fg-subtle">({formatSize(file.size)})</span>
              </div>
            ) : (
              <div>
                <Upload className="w-5 h-5 text-fg-subtle mx-auto mb-1" />
                <p className="text-xs text-fg-muted">PDF, JPG, PNG, Word (max 10MB)</p>
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-fg-2 mb-1.5">Notes <span className="font-normal text-fg-subtle">(optional)</span></label>
          <Input value={form.notes} onChange={e => set('notes', e.target.value)}
            placeholder="Any additional context"
            className={ic} />
        </div>

        {error && (
          <div className="flex items-center gap-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />{error}
          </div>
        )}

        <div className="flex gap-3 pt-1">
          <button onClick={() => mutation.mutate()}
            disabled={!file || !form.name.trim() || mutation.isPending}
            className="flex-1 flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold py-2.5 rounded-lg">
            <Upload className="w-4 h-4" />{mutation.isPending ? 'Uploading…' : 'Upload'}
          </button>
          <button onClick={onClose} className="px-4 border border-line-strong text-fg-2 text-sm rounded-lg hover:bg-surface-2">Cancel</button>
        </div>
      </div>
    </div>
  );
}

export default function EmployeeDocuments({ employeeId, canUpload = false }: { employeeId: string; canUpload?: boolean }) {
  const qc = useQueryClient();
  const [showUpload, setShowUpload] = useState(false);
  const [preselectedCategory, setPreselectedCategory] = useState<string>('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<any>(null);

  const handleOpenUpload = (cat?: string) => {
    setPreselectedCategory(cat || '');
    setShowUpload(true);
  };

  const { data, isLoading } = useQuery({
    queryKey: ['docs', employeeId],
    queryFn: () => api.get(`/documents/employee/${employeeId}`).then(r => r.data.data || r.data),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/documents/${id}`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['docs', employeeId] }); setDeleteConfirm(null); },
  });

  const downloadDoc = async (doc: any) => {
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch { alert('Download failed'); }
  };

  const forceDownload = async (e: React.MouseEvent, doc: any) => {
    e.stopPropagation();
    try {
      const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || doc.name || 'download';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch { alert('Download failed'); }
  };

  const categories: any[] = data?.categories ?? [];
  const grouped: Record<string, any[]> = data?.grouped ?? {};
  const totalDocs = data?.documents?.length ?? 0;

  const toggleCat = (key: string) => setExpanded(e => ({ ...e, [key]: !e[key] }));

  if (isLoading) return <div className="h-32 bg-surface-3 rounded-xl animate-pulse" />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-xs text-fg-muted">{totalDocs} document{totalDocs !== 1 ? 's' : ''} stored</p>
      </div>

      <div className="mt-4 bg-surface overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-surface-2/50 text-fg-muted font-medium border-b border-line">
              <tr>
                <th className="px-6 py-4 font-semibold text-fg-2">Document Name</th>
                <th className="px-6 py-4 font-semibold text-fg-2 text-center">Category</th>
                <th className="px-6 py-4 font-semibold text-fg-2 text-center">File Type</th>
                <th className="px-6 py-4 font-semibold text-fg-2 text-center">Upload Date</th>
                {/* <th className="px-6 py-4 font-semibold text-fg-2">Uploaded By</th> */}
                <th className="px-6 py-4 font-semibold text-fg-2 text-right text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {categories.map(cat => {
                const docs = grouped[cat.key] || [];

                if (docs.length === 0) {
                  return (
                    <tr key={`empty-${cat.key}`} className="hover:bg-surface-2/50 transition-colors">
                      <td className="px-6 py-4 text-fg-subtle italic text-xs">Not uploaded</td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-fg-2">{cat.label}</span>
                      </td>
                      <td className="px-6 py-4 text-center text-fg-subtle">—</td>
                      <td className="px-6 py-4 text-center text-fg-subtle">—</td>
                      <td className="px-6 py-4 text-center">
                        {canUpload && (
                          <div className="flex items-center justify-end">
                            <button onClick={() => handleOpenUpload(cat.key)} className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-md transition-colors" title={`Add ${cat.label}`}>
                              <Plus className="w-3.5 h-3.5" /> Add
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                }

                return docs.map((doc: any, idx: number) => {
                  const isPdf = doc.mimeType === 'application/pdf';
                  const fileType = isPdf ? 'PDF' : doc.mimeType.startsWith('image/') ? doc.mimeType.split('/')[1].toUpperCase() : 'FILE';

                  return (
                    <tr key={doc.id}
                      className="hover:bg-surface-2/50 transition-colors group cursor-pointer"
                      onClick={() => downloadDoc(doc)}>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-fg">{doc.name || doc.fileName}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-fg-2">{cat.label}</span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-fg-2 uppercase text-xs font-semibold">{fileType}</span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="text-fg-2">{format(new Date(doc.createdAt), 'MMM dd, yyyy')}</span>
                      </td>
                      <td className="px-6 py-4 flex justify-end">
                        <div className="flex items-end justify-center gap-2 transition-opacity">

                          <button onClick={(e) => { e.stopPropagation(); downloadDoc(doc); }} title="View" className="p-1.5 text-fg-subtle hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors">
                            <Eye className="w-4 h-4" />
                          </button>
                          <button onClick={(e) => forceDownload(e, doc)} title="Download" className="p-1.5 text-fg-subtle hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
                            <Download className="w-4 h-4" />
                          </button>
                          {canUpload && (
                            <button onClick={(e) => { e.stopPropagation(); setDeleteConfirm(doc); }} title="Delete" className="p-1.5 text-fg-subtle hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          {idx === 0 && canUpload && (
                            <button onClick={(e) => { e.stopPropagation(); handleOpenUpload(cat.key); }} className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-brand-700 bg-brand-50 hover:bg-brand-100 border border-brand-200 rounded-md transition-colors" title={`Add another ${cat.label}`}>
                              <Plus className="w-3.5 h-3.5" /> Add
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                });
              })}
            </tbody>
          </table>
        </div>
      </div>

      {showUpload && (
        <UploadModal employeeId={employeeId} categories={categories} initialCategory={preselectedCategory || categories[0]?.key} onClose={() => setShowUpload(false)} />
      )}

      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-[120] p-4">
          <div className="bg-surface rounded-xl shadow-xl w-full max-w-sm p-6 border border-line shadow-xs">
            <Trash2 className="w-8 h-8 text-red-500 mb-3" />
            <h3 className="font-semibold text-fg">Delete "{deleteConfirm.name}"?</h3>
            <p className="text-sm text-fg-muted mt-1 mb-4">This file will be permanently removed.</p>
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
