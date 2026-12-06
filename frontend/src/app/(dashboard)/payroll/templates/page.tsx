'use client';

import { useState, useEffect, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import Topbar from '@/components/layout/Topbar';
import Link from 'next/link';
import api from '@/lib/api';
import {
  ArrowLeft, Plus, Layers, Calculator, ShieldCheck, Check, Edit2, Trash2, Eye, Copy, ArrowRight, Zap, RefreshCw, FileText,
  Search, Building2, Shield, FileSpreadsheet, Wallet, Percent, Briefcase, HeartPulse, Landmark, Sliders, ChevronUp, ChevronDown
} from 'lucide-react';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { Button } from '@/components/common/Button';

const formatINR = (val: number) =>
  '₹' + Number(val || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

export default function SalaryTemplateBuilderPage() {
  const queryClient = useQueryClient();
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  // Snapshot of what is currently saved on the server; the button shows "Saved" until the form changes again
  const [savedSnapshot, setSavedSnapshot] = useState<string | null>(null);

  // Builder canvas state
  const [templateName, setTemplateName] = useState('Standard Executive Template');
  const [templateDesc, setTemplateDesc] = useState('Default full-time salary structure with PF & ESI');
  const [pfEnabled, setPfEnabled] = useState(true);
  const [esiEnabled, setEsiEnabled] = useState(true);
  const [profTaxEnabled, setProfTaxEnabled] = useState(true);

  // Live Simulator state
  const [simCtcAnnual, setSimCtcAnnual] = useState(1200000); // 12 LPA default
  const [simPreview, setSimPreview] = useState<any>(null);

  // Canvas items
  const [canvasItems, setCanvasItems] = useState<any[]>([]);

  // Canvas section expansion state
  const [isEarningsExpanded, setIsEarningsExpanded] = useState(true);
  const [isDeductionsExpanded, setIsDeductionsExpanded] = useState(true);

  // Left Panel state (Search & Filtering)
  const [componentSearch, setComponentSearch] = useState('');
  const [activeCategoryTab, setActiveCategoryTab] = useState<'ALL' | 'EARNING' | 'DEDUCTION'>('ALL');

  // Fetch Master Components
  const { data: masterComponents = [] } = useQuery<any[]>({
    queryKey: ['salary-components-master'],
    queryFn: () => api.get('/salary/components').then((r) => r.data.data || r.data),
  });

  // Fetch Templates
  const { data: templates = [], isLoading: isTemplatesLoading } = useQuery<any[]>({
    queryKey: ['salary-templates-v2'],
    queryFn: () => api.get('/salary/templates').then((r) => r.data.data || r.data),
  });

  const buildPayload = (name: string, desc: string, pf: boolean, esi: boolean, pt: boolean, items: any[]) => ({
    name,
    description: desc,
    pfEnabled: pf,
    esiEnabled: esi,
    profTaxEnabled: pt,
    items: items.map((c, idx) => ({
      componentMasterId: c.componentMasterId,
      code: c.code,
      name: c.name,
      type: c.type,
      calcType: c.calcType,
      value: Number(c.value) || 0,
      formula: c.formula || undefined,
      taxable: c.taxable,
      includeInPFWage: c.includeInPFWage,
      includeInESIWage: c.includeInESIWage,
      roundTo: c.roundTo ?? undefined,
      showInPayslip: c.showInPayslip,
      statutoryType: c.statutoryType || undefined,
      sortOrder: (idx + 1) * 10,
    })),
  });

  const getStatutoryTypeFromComponent = (m: any): string => {
    if (m.statutoryType) {
      const s = String(m.statutoryType).toUpperCase();
      if (s.includes('PROF') || s.includes('PT') || s.includes('TAX')) return 'PROFESSIONAL_TAX';
      if (s.includes('ESI')) return 'ESI';
      if (s.includes('TDS')) return 'TDS';
      if (s.includes('PF')) return 'PF';
    }
    const c = String(m.code || '').toUpperCase();
    if (c.includes('PROF') || c.includes('PT') || c.includes('TAX')) return 'PROFESSIONAL_TAX';
    if (c.includes('ESI')) return 'ESI';
    if (c.includes('TDS')) return 'TDS';
    if (c.includes('PF')) return 'PF';
    return '';
  };



  // Load selected template into canvas
  useEffect(() => {
    if (selectedTemplateId && templates.length > 0) {
      const found = templates.find((t) => t.id === selectedTemplateId);
      if (found) {
        setTemplateName(found.name);
        setTemplateDesc(found.description || '');
        setPfEnabled(found.pfEnabled);
        setEsiEnabled(found.esiEnabled);
        setProfTaxEnabled(found.profTaxEnabled);

        const activeVer = found.versions?.[0];
        if (activeVer?.items?.length) {
          const loadedItems = activeVer.items.map((i: any) => ({
            componentMasterId: i.componentMasterId,
            code: i.code,
            name: i.name,
            type: i.type,
            calcType: i.calcType,
            value: Number(i.value) || 0,
            formula: i.formula || '',
            taxable: i.taxable,
            includeInPFWage: i.includeInPFWage,
            includeInESIWage: i.includeInESIWage,
            roundTo: i.roundTo ?? null,
            statutoryType: getStatutoryTypeFromComponent(i),
            showInPayslip: i.showInPayslip,
            sortOrder: i.sortOrder,
          }));
          setCanvasItems(loadedItems);
          setSavedSnapshot(
            JSON.stringify(buildPayload(found.name, found.description || '', found.pfEnabled, found.esiEnabled, found.profTaxEnabled, loadedItems)),
          );
        }
      }
    }
  }, [selectedTemplateId, templates]);

  const [isCalculating, setIsCalculating] = useState(false);

  // Trigger calculation preview API
  const runCalculatePreview = () => {
    if (simCtcAnnual <= 0 || canvasItems.length === 0) return;
    setIsCalculating(true);
    api
      .post('/salary/calculate-preview', {
        annualCtc: simCtcAnnual,
        customItems: canvasItems.map((c) => ({
          componentMasterId: c.componentMasterId,
          code: c.code,
          name: c.name,
          type: c.type,
          calcType: c.calcType,
          value: c.value,
          monthlyAmount: c.value,
          formula: c.formula,
          taxable: c.taxable,
          includeInPFWage: c.includeInPFWage,
          includeInESIWage: c.includeInESIWage,
          roundTo: c.roundTo ?? undefined,
          sortOrder: c.sortOrder,
          showInPayslip: c.showInPayslip,
          statutoryType: c.statutoryType || undefined,
        })),
        pfOptIn: pfEnabled,
        pfEnabled,
        esiEnabled,
        profTaxEnabled,
      })
      .then((res) => {
        setSimPreview(res.data.data || res.data);
      })
      .catch((err) => {
        toast.error(err?.response?.data?.message || 'Failed to calculate preview');
      })
      .finally(() => {
        setIsCalculating(false);
      });
  };

  // Auto-run initial preview when canvas items load
  useEffect(() => {
    if (simCtcAnnual > 0 && canvasItems.length > 0 && !simPreview) {
      runCalculatePreview();
    }
  }, [simCtcAnnual, canvasItems]);

  // Save Template Mutation
  const saveTemplateMutation = useMutation({
    mutationFn: (data: any) => {
      if (selectedTemplateId) {
        return api.post(`/salary/templates/${selectedTemplateId}/versions`, {
          name: data.name,
          description: data.description,
          pfEnabled: data.pfEnabled,
          esiEnabled: data.esiEnabled,
          profTaxEnabled: data.profTaxEnabled,
          changeNotes: `Updated ${data.name}`,
          items: data.items,
        });
      }
      return api.post('/salary/templates', data);
    },
    onSuccess: (res: any, savedPayload: any) => {
      toast.success('Salary template saved & published successfully!');
      // A newly created template becomes the selected one, so the next save publishes a new version
      // instead of trying to create a duplicate.
      const created = res?.data?.data || res?.data;
      if (!selectedTemplateId && created?.id) setSelectedTemplateId(created.id);
      setSavedSnapshot(JSON.stringify(savedPayload));
      queryClient.invalidateQueries({ queryKey: ['salary-templates-v2'] });
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message || 'Failed to save template');
    },
  });

  const handleAddComponentToCanvas = (m: any) => {
    if (canvasItems.some((i) => i.code === m.code)) {
      toast.info(`Component '${m.name}' is already in template canvas`);
      return;
    }
    setCanvasItems([
      ...canvasItems,
      {
        componentMasterId: m.id,
        code: m.code,
        name: m.name,
        type: m.type,
        calcType: m.calcType,
        value: Number(m.defaultFormulaValue) || 0,
        formula: m.formula || '',
        taxable: m.taxable,
        includeInPFWage: m.includeInPFWage,
        includeInESIWage: m.includeInESIWage,
        // percentage / formula earnings default to whole rupees (matches offer letters)
        roundTo: m.roundTo ?? (m.type === 'EARNING' && ['PERCENT_OF_GROSS', 'PERCENT_OF_BASIC', 'PERCENT_OF_CTC', 'FORMULA'].includes(m.calcType) ? 0 : null),
        statutoryType: getStatutoryTypeFromComponent(m),
        showInPayslip: m.showInPayslip,
        sortOrder: (canvasItems.length + 1) * 10,
      },
    ]);
  };

  const handleRemoveCanvasItem = (code: string) => {
    setCanvasItems(canvasItems.filter((i) => i.code !== code));
  };

  const handleUpdateCanvasItem = (code: string, field: string, value: any) => {
    setCanvasItems(
      canvasItems.map((item) => (item.code === code ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveTemplate = () => {
    if (!templateName.trim()) {
      toast.error('Template name is required');
      return;
    }

    const duplicateTemplate = templates.find(
      (t: any) =>
        (t.name || '').trim().toLowerCase() === templateName.trim().toLowerCase() &&
        (!selectedTemplateId || t.id !== selectedTemplateId)
    );
    if (duplicateTemplate) {
      toast.error(`A salary template with the name '${duplicateTemplate.name}' already exists`);
      return;
    }

    if (!canvasItems.length) {
      toast.error('At least 1 salary component is required to save template');
      return;
    }

    saveTemplateMutation.mutate(buildPayload(templateName, templateDesc, pfEnabled, esiEnabled, profTaxEnabled, canvasItems));
  };

  // Component Library categorization: STRICTLY TWO TYPES (EARNING & DEDUCTION)
  const isEarning = (m: any) => m.type === 'EARNING';
  const isDeduction = (m: any) => !isEarning(m);

  const getComponentIconAndColor = (code: string, type: string) => {
    const c = (code || '').toUpperCase();
    if (c.includes('BASIC')) {
      return { bg: 'bg-blue-500', icon: <Building2 className="w-4 h-4 text-white" /> };
    }
    if (c.includes('HRA')) {
      return { bg: 'bg-purple-500', icon: <Wallet className="w-4 h-4 text-white" /> };
    }
    if (c.includes('CONVEYANCE') || c.includes('TRAVEL') || c.includes('ALLOWANCE')) {
      return { bg: 'bg-emerald-500', icon: <Briefcase className="w-4 h-4 text-white" /> };
    }
    if (c.includes('SPECIAL')) {
      return { bg: 'bg-amber-500', icon: <Zap className="w-4 h-4 text-white" /> };
    }
    if (c.includes('MEDICAL')) {
      return { bg: 'bg-rose-500', icon: <HeartPulse className="w-4 h-4 text-white" /> };
    }
    if (c.includes('PF')) {
      return { bg: 'bg-blue-600', icon: <Shield className="w-4 h-4 text-white" /> };
    }
    if (c.includes('TAX') || c.includes('PTAX') || c.includes('TDS')) {
      return { bg: 'bg-indigo-600', icon: <Landmark className="w-4 h-4 text-white" /> };
    }
    if (c.includes('ESI')) {
      return { bg: 'bg-teal-500', icon: <HeartPulse className="w-4 h-4 text-white" /> };
    }
    if (type === 'EARNING') {
      return { bg: 'bg-indigo-500', icon: <Percent className="w-4 h-4 text-white" /> };
    }
    return { bg: 'bg-slate-600', icon: <FileSpreadsheet className="w-4 h-4 text-white" /> };
  };

  const filteredMasterComponents = masterComponents.filter((m: any) => {
    const matchesSearch =
      (m.name || '').toLowerCase().includes(componentSearch.toLowerCase()) ||
      (m.code || '').toLowerCase().includes(componentSearch.toLowerCase());
    if (!matchesSearch) return false;

    if (activeCategoryTab === 'EARNING') return isEarning(m);
    if (activeCategoryTab === 'DEDUCTION') return isDeduction(m);
    return true;
  });

  const earningsList = filteredMasterComponents.filter(isEarning);
  const deductionsList = filteredMasterComponents.filter(isDeduction);

  const canvasEarnings = canvasItems.filter((i) => i.type === 'EARNING');
  const canvasDeductions = canvasItems.filter((i) => i.type !== 'EARNING');

  const CALC_TYPE_OPTIONS = [
    { value: 'PERCENT_OF_CTC', label: '% of CTC' },
    { value: 'PERCENT_OF_BASIC', label: '% of Basic' },
    { value: 'PERCENT_OF_GROSS', label: '% of Gross' },
    { value: 'FORMULA', label: 'Formula' },
    { value: 'REMAINDER', label: 'Balance (remainder of gross)' },
    { value: 'FIXED', label: 'Fixed Amount' },
    { value: 'STATUTORY', label: 'Statutory' },
  ];

  const STATUTORY_RULE_OPTIONS = [
    { value: 'PF', label: 'Provident Fund (PF)' },
    { value: 'ESI', label: 'Employee State Insurance (ESI)' },
    { value: 'PROFESSIONAL_TAX', label: 'Professional Tax (P-Tax)' },
    { value: 'TDS', label: 'Tax Deducted at Source (TDS)' },
  ];

  const renderCanvasItemRow = (item: any) => {
    const iconConfig = getComponentIconAndColor(item.code, item.type);

    return (
      <div
        key={item.code}
        className="p-3 bg-white rounded-md border border-slate-200/80 transition-all space-y-2.5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          {/* Col 1: Icon + Component Name + Code */}
          <div className="sm:col-span-4 flex items-center gap-2.5 min-w-0">
            <div className={`w-8 h-8 rounded-lg ${iconConfig.bg} flex items-center justify-center shrink-0`}>
              {iconConfig.icon}
            </div>
            <div className="truncate min-w-0 flex-1">
              <p className="text-xs font-bold text-slate-800 truncate">{item.name}</p>
              <p className="text-[10px] text-slate-400 font-mono uppercase tracking-wider truncate">{item.code}</p>
            </div>
          </div>

          {/* Col 2: Calculation Type Select */}
          <div className="sm:col-span-4">
            <Select
              value={item.calcType}
              onChange={(val) => handleUpdateCanvasItem(item.code, 'calcType', val)}
              options={CALC_TYPE_OPTIONS}
            />
          </div>

          {/* Col 3: Input / Suffix Box */}
          <div className="sm:col-span-3">
            {item.calcType === 'FIXED' && (
              <div className="relative">
                <Input
                  type="number"
                  placeholder="0"
                  value={item.value === 0 ? '' : item.value}
                  onChange={(e) => handleUpdateCanvasItem(item.code, 'value', e.target.value === '' ? 0 : parseFloat(e.target.value) || 0)}
                />
                <span className="absolute right-2.5 top-1.5 text-xs font-bold text-slate-400">₹</span>
              </div>
            )}

            {item.calcType.startsWith('PERCENT') && (
              <div className="relative">
                <Input
                  type="number"
                  placeholder="0"
                  value={item.value === 0 ? '' : item.value}
                  onChange={(e) => handleUpdateCanvasItem(item.code, 'value', e.target.value === '' ? 0 : parseFloat(e.target.value) || 0)}
                  className="text-xs py-1 pr-6 font-semibold"
                />
                <span className="absolute right-2.5 top-1.5 text-xs font-bold text-slate-400">%</span>
              </div>
            )}

            {item.calcType === 'FORMULA' && (
              <div className="relative">
                <Input
                  value={item.formula || ''}
                  onChange={(e) => handleUpdateCanvasItem(item.code, 'formula', e.target.value)}
                  placeholder="Formula expression"
                  className="text-xs font-mono py-1 pr-6"
                />
                <span className="absolute right-2.5 top-1.5 text-xs font-bold text-indigo-500 font-mono">()</span>
              </div>
            )}

            {(item.calcType === 'STATUTORY' || item.calcType === 'REMAINDER') && (
              <div className="bg-slate-50 border border-slate-200 rounded-md px-3 py-1.5 text-xs text-slate-400 text-center font-medium">
                {item.calcType === 'REMAINDER' ? 'Auto (balance)' : '-'}
              </div>
            )}
          </div>

          {/* Col 4: Delete button */}
          <div className="sm:col-span-1 flex justify-end">
            <button
              type="button"
              onClick={() => handleRemoveCanvasItem(item.code)}
              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
              title="Remove component"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Wage flags + rounding (earnings only) */}
        {item.type === 'EARNING' && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 border-t border-slate-100">
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={!!item.includeInPFWage}
                onChange={(e) => handleUpdateCanvasItem(item.code, 'includeInPFWage', e.target.checked)}
              />
              Include in PF wage
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={!!item.includeInESIWage}
                onChange={(e) => handleUpdateCanvasItem(item.code, 'includeInESIWage', e.target.checked)}
              />
              Include in ESI wage
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600">
              Round to
              <select
                className="border border-slate-200 rounded px-1 py-0.5 text-[11px] bg-white"
                value={item.roundTo === 0 ? '0' : '2'}
                onChange={(e) => handleUpdateCanvasItem(item.code, 'roundTo', e.target.value === '0' ? 0 : null)}
              >
                <option value="2">2 decimals (paise)</option>
                <option value="0">Whole rupee</option>
              </select>
            </label>
          </div>
        )}

        {/* Formula variables tags */}
        {item.calcType === 'FORMULA' && (
          <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100">
            <span className="text-[10px] text-slate-400 font-medium">System variables:</span>
            {['gross', 'monthlyCtc', 'annualCtc', 'basic', 'hra'].map((vKey) => (
              <button
                key={vKey}
                type="button"
                onClick={() => {
                  const current = item.formula || '';
                  const updated = current ? `${current} ${vKey}` : vKey;
                  handleUpdateCanvasItem(item.code, 'formula', updated);
                }}
                className="text-[10px] font-mono bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded border border-indigo-200 transition-colors"
              >
                +{vKey}
              </button>
            ))}
          </div>
        )}

        {/* Statutory tax rule selector using existing Select component */}
        {item.calcType === 'STATUTORY' && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
            <span className="text-[10px] font-semibold text-slate-400">Statutory Tax Rule:</span>
            <div className="w-full sm:w-48">
              <Select
                value={getStatutoryTypeFromComponent(item)}
                onChange={(val) => handleUpdateCanvasItem(item.code, 'statutoryType', val)}
                options={STATUTORY_RULE_OPTIONS}
                triggerClassName="h-[32px] text-[11px] font-medium rounded-md bg-white border-slate-200"
              />
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderComponentCard = (m: any) => {
    const isAdded = canvasItems.some((i) => i.code === m.code);
    const iconConfig = getComponentIconAndColor(m.code, m.type);

    return (
      <div
        key={m.id}
        onClick={() => handleAddComponentToCanvas(m)}
        className={`p-3 rounded-md border transition-all flex items-center justify-between cursor-pointer group ${isAdded
          ? 'bg-slate-50/80 border-slate-200'
          : 'bg-white border-slate-100 hover:border-indigo-200 hover:shadow-xs'
          }`}
      >
        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
          <div className={`w-9 h-9 rounded-md ${iconConfig.bg} flex items-center justify-center shrink-0`}>
            {iconConfig.icon}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-800 group-hover:text-indigo-600 transition-colors truncate">
              {m.name}
            </p>
            <p className="text-[10px] text-slate-400 font-mono tracking-wider uppercase truncate">{m.code}</p>
          </div>
        </div>

        {isAdded ? (
          <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1 bg-emerald-50 px-2 py-1 rounded-lg border border-emerald-100 shrink-0">
            <Check className="w-3 h-3" /> Added
          </span>
        ) : (
          <span className="text-xs font-bold text-indigo-600 group-hover:text-indigo-700 flex items-center gap-0.5 hover:underline shrink-0">
            <Plus className="w-3.5 h-3.5" /> Add
          </span>
        )}
      </div>
    );
  };

  const currentSnapshot = JSON.stringify(buildPayload(templateName, templateDesc, pfEnabled, esiEnabled, profTaxEnabled, canvasItems));
  const isSaved = savedSnapshot !== null && savedSnapshot === currentSnapshot;

  const handleCreateNewTemplate = () => {
    setSelectedTemplateId(null);
    setTemplateName('New Custom Salary Structure');
    setTemplateDesc('Custom template structure');
    setCanvasItems([]);
    setSavedSnapshot(null);
    toast.success('Started a new blank template canvas!');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Topbar title="Interactive Salary Template Builder" />

      <main className="flex-1 w-full max-w-[1700px] mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-4 sm:p-5 rounded-md border border-slate-100 shadow-2xs">
          <div className="flex items-start sm:items-center gap-3 sm:gap-4 min-w-0">

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-slate-900 truncate">
                  Salary Template Builder & CTC Calculator
                </h1>
                <span className="bg-emerald-50 text-emerald-700 text-xs px-2.5 py-0.5 rounded-full font-semibold border border-emerald-100 shrink-0">
                  Live Engine Simulator
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Construct dynamic, versioned salary structures and instantly test live CTC breakdowns.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Button
              type="button"
              onClick={handleSaveTemplate}
              disabled={!canvasItems.length || isSaved}
              loading={saveTemplateMutation.isPending}
              label={saveTemplateMutation.isPending ? 'Publishing...' : isSaved ? 'Saved' : 'Save & Publish Template'}
              icon={<Check className="w-4 h-4" />}
              className="text-white w-full sm:w-auto"
            />
          </div>
        </div>

        {/* 3-Panel Responsive Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 sm:gap-6 items-start">
          {/* PANEL 1: Component Library & Template Selector (Mobile: 12, Tablet: 5, Desktop: 3 Cols) */}
          <div className="md:col-span-5 lg:col-span-3 space-y-5">
            {/* Existing Templates Selector */}
            <div className="bg-white p-4 rounded-md space-y-3 border border-slate-100 shadow-2xs">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Saved Templates</h3>
                <button
                  type="button"
                  onClick={handleCreateNewTemplate}
                  className="text-xs text-indigo-600 hover:text-indigo-700 font-bold flex items-center gap-1 hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New
                </button>
              </div>

              {isTemplatesLoading ? (
                <p className="text-xs text-slate-400">Loading templates...</p>
              ) : (
                <div className="space-y-1.5 h-30 overflow-y-auto scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] pr-0.5">
                  {templates.map((t: any) => (
                    <button
                      key={t.id}
                      onClick={() => setSelectedTemplateId(t.id)}
                      className={`w-full cursor-pointer text-left px-3 py-2 rounded-md text-xs font-medium transition-colors flex items-center justify-between ${selectedTemplateId === t.id
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-700'
                        }`}
                    >
                      <span className="truncate">{t.name}</span>

                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Master Component Library Card */}
            <div className="bg-white p-4 sm:p-4.5 rounded-md space-y-4 border border-slate-100 shadow-2xs">
              {/* Header */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-md bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <h2 className="font-bold text-slate-800 text-sm">Component Library</h2>
                </div>
                <Link
                  href="/payroll/components"
                  className="text-xs text-indigo-600 hover:underline font-semibold"
                >
                  Manage
                </Link>
              </div>

              {/* Search Bar using Input component with search icon */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 z-10" />
                <Input
                  value={componentSearch}
                  onChange={(e) => setComponentSearch(e.target.value)}
                  placeholder="Search components..."
                  className="pl-9 bg-slate-50 border-slate-200 text-xs rounded-md focus:bg-white"
                />
              </div>

              {/* Category Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]">
                {[
                  { id: 'ALL', label: 'All' },
                  { id: 'EARNING', label: 'Earnings' },
                  { id: 'DEDUCTION', label: 'Deductions' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveCategoryTab(tab.id as any)}
                    className={`px-3 py-1 text-[11px] font-bold rounded-full transition-all whitespace-nowrap cursor-pointer ${activeCategoryTab === tab.id
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Grouped Component Lists */}
              <div className="space-y-4 pt-1 pr-1">
                {/* EARNINGS SECTION */}
                {(activeCategoryTab === 'ALL' || activeCategoryTab === 'EARNING') && earningsList.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">EARNINGS</span>
                      </div>
                      <span className="text-[10px] font-semibold bg-slate-100 text-slate-500 w-5 h-5 rounded-full flex items-center justify-center">
                        {earningsList.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {earningsList.map((m: any) => renderComponentCard(m))}
                    </div>
                  </div>
                )}

                {/* DEDUCTIONS SECTION */}
                {(activeCategoryTab === 'ALL' || activeCategoryTab === 'DEDUCTION') && deductionsList.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-500" />
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">DEDUCTIONS</span>
                      </div>
                      <span className="text-[10px] font-semibold bg-slate-100 text-slate-500 w-5 h-5 rounded-full flex items-center justify-center">
                        {deductionsList.length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {deductionsList.map((m: any) => renderComponentCard(m))}
                    </div>
                  </div>
                )}

                {filteredMasterComponents.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-4">No components found.</p>
                )}
              </div>
            </div>
          </div>

          {/* PANEL 2: Interactive Canvas (Mobile: 12, Tablet: 7, Desktop: 5 Cols) */}
          <div className="md:col-span-7 lg:col-span-5 bg-white p-4 sm:p-5 rounded-md space-y-5 border border-slate-100 shadow-2xs">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
                  <Sliders className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-bold text-slate-900 text-sm truncate">Salary Structure Builder</h2>
                  <p className="text-[11px] text-slate-400 truncate">
                    Drag components from library or click to add. Configure calculation rules.
                  </p>
                </div>
              </div>
            </div>

            {/* Template Name Input */}
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Template Name
              </label>
              <Input
                value={templateName}
                onChange={(e) => setTemplateName(e.target.value)}
                placeholder="Template Name"
                className="font-semibold text-slate-900 text-xs"
              />
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 mt-2">
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={pfEnabled} onChange={(e) => setPfEnabled(e.target.checked)} />
                  PF applies
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={esiEnabled} onChange={(e) => setEsiEnabled(e.target.checked)} />
                  ESI applies
                </label>
                <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer">
                  <input type="checkbox" checked={profTaxEnabled} onChange={(e) => setProfTaxEnabled(e.target.checked)} />
                  Professional tax applies
                </label>
              </div>
              <p className="text-[10px] text-slate-400 mt-1">
                PF, ESI, employer share, admin charge and PT are calculated automatically from these switches. You do not need to add them as components.
              </p>
            </div>

            {/* EARNINGS CARD CONTAINER */}
            <div className="rounded-md overflow-hidden shadow-2xs border border-slate-100">
              {/* Card Header */}
              <div
                onClick={() => setIsEarningsExpanded(!isEarningsExpanded)}
                className="bg-emerald-50/80 hover:bg-emerald-50 border-b border-emerald-100 px-4 py-3 flex items-center justify-between cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700 shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-slate-800 text-xs">Earnings</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-100/70 px-2.5 py-0.5 rounded-full">
                    {canvasEarnings.length} components
                  </span>
                  <ChevronUp className={`w-4 h-4 text-emerald-700 transition-transform ${isEarningsExpanded ? '' : 'rotate-180'}`} />
                </div>
              </div>

              {/* Items List */}
              {isEarningsExpanded && (
                <div className="bg-slate-50/50 p-3 space-y-2">
                  {canvasEarnings.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">No earnings components added yet.</p>
                  ) : (
                    canvasEarnings.map((item) => renderCanvasItemRow(item))
                  )}
                </div>
              )}

              {/* Bottom Add Earnings Button */}
              <button
                type="button"
                onClick={() => setActiveCategoryTab('EARNING')}
                className="w-full py-2.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50/50 bg-white border-t border-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Earnings Component
              </button>
            </div>

            {/* DEDUCTIONS CARD CONTAINER */}
            <div className="rounded-md overflow-hidden border border-slate-100">
              {/* Card Header */}
              <div
                onClick={() => setIsDeductionsExpanded(!isDeductionsExpanded)}
                className="bg-rose-50/80 hover:bg-rose-50 border-b border-rose-100 px-4 py-3 flex items-center justify-between cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-rose-100 flex items-center justify-center text-rose-700 shrink-0">
                    <Shield className="w-4 h-4" />
                  </div>
                  <h3 className="font-bold text-slate-800 text-xs">Deductions</h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-rose-700 bg-rose-100/70 px-2.5 py-0.5 rounded-full">
                    {canvasDeductions.length} components
                  </span>
                  <ChevronUp className={`w-4 h-4 text-rose-700 transition-transform ${isDeductionsExpanded ? '' : 'rotate-180'}`} />
                </div>
              </div>

              {/* Items List */}
              {isDeductionsExpanded && (
                <div className="bg-slate-50/50 p-3 space-y-2">
                  {canvasDeductions.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-4">No deduction components added yet.</p>
                  ) : (
                    canvasDeductions.map((item) => renderCanvasItemRow(item))
                  )}
                </div>
              )}

              {/* Bottom Add Deductions Button */}
              <button
                type="button"
                onClick={() => setActiveCategoryTab('DEDUCTION')}
                className="w-full py-2.5 text-xs font-bold text-indigo-600 hover:bg-indigo-50/50 bg-white border-t border-slate-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Deduction Component
              </button>
            </div>
          </div>

          {/* PANEL 3: Live Interactive CTC Calculation Simulator (Mobile: 12, Tablet: 12, Desktop: 4 Cols) */}
          <div className="md:col-span-12 lg:col-span-4 bg-slate-900 text-white p-4 sm:p-5 rounded-md space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Calculator className="w-5 h-5 text-indigo-400 shrink-0" />
                <h2 className="font-bold text-sm text-slate-100">Live CTC Engine Simulator</h2>
              </div>
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            </div>

            {/* Annual CTC Input & Calculate Button */}
            <div className="bg-slate-800/80 p-3.5 sm:p-4 rounded-xl border border-slate-700/80 space-y-2.5">
              <label className="block text-xs font-semibold text-slate-400">Test Annual CTC Target</label>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3 top-2.5 text-slate-400 font-bold text-sm z-10">₹</span>
                  <Input
                    type="text"
                    value={simCtcAnnual === 0 ? '' : simCtcAnnual.toLocaleString('en-IN')}
                    onChange={(e) => {
                      const raw = e.target.value.replace(/,/g, '');
                      if (raw === '') {
                        setSimCtcAnnual(0);
                      } else {
                        const parsed = parseFloat(raw);
                        if (!isNaN(parsed)) {
                          setSimCtcAnnual(parsed);
                        }
                      }
                    }}
                    className="pl-8 pr-3 bg-slate-900 border-slate-700 font-bold text-lg rounded-md focus:ring-indigo-500 w-full"
                  />
                </div>
                <Button
                  type="button"
                  onClick={runCalculatePreview}
                  loading={isCalculating}
                  label="Calculate"
                  icon={<Calculator className="w-4 h-4" />}
                  className="text-white !py-2.5 shrink-0 justify-center"
                />
              </div>
              <p className="text-[11px] text-slate-400">Monthly Target: {formatINR(simCtcAnnual / 12)}</p>
            </div>

            {/* Breakdown Summary */}
            {simPreview ? (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="bg-sky-950/40 p-2.5 rounded-xl border border-sky-800/50">
                    <p className="text-[10px] font-medium text-sky-400">Monthly CTC</p>
                    <p className="text-sm sm:text-base font-bold text-sky-300 mt-0.5 truncate">{formatINR(simPreview.monthlyCtc)}</p>
                  </div>

                  <div className="bg-emerald-950/40 p-2.5 rounded-xl border border-emerald-800/50">
                    <p className="text-[10px] font-medium text-emerald-400">Monthly Gross</p>
                    <p className="text-sm sm:text-base font-bold text-emerald-300 mt-0.5 truncate">{formatINR(simPreview.grossEarnings)}</p>
                  </div>

                  <div className="bg-indigo-950/40 p-2.5 rounded-xl border border-indigo-800/50">
                    <p className="text-[10px] font-medium text-indigo-400">In-Hand Pay</p>
                    <p className="text-sm sm:text-base font-bold text-indigo-300 mt-0.5 truncate">{formatINR(simPreview.netPay)}</p>
                  </div>
                </div>

                {/* Component Breakdown Table (Separated into Earnings & Deductions) */}
                {(() => {
                  const simEarnings = simPreview.items?.filter((item: any) => item.type === 'EARNING') || [];
                  // Deductions come out of the employee's pay; company cost (PT, PF admin, misc) does not
                  const isEmployeeDeduction = (i: any) =>
                    i.type === 'EMPLOYEE_DEDUCTION' || i.type === 'ADJUSTMENT';
                  const simDeductions = simPreview.items?.filter((item: any) => item.type !== 'EARNING' && isEmployeeDeduction(item)) || [];
                  const simCompanyCost = simPreview.items?.filter((item: any) => item.type !== 'EARNING' && !isEmployeeDeduction(item)) || [];
                  const totalDeductions = simDeductions.reduce((sum: number, i: any) => sum + (Number(i.fullMonthlyAmount) || 0), 0);
                  const totalCompanyCost = simCompanyCost.reduce((sum: number, i: any) => sum + (Number(i.fullMonthlyAmount) || 0), 0);

                  return (
                    <div className="bg-slate-800/50 rounded-xl border border-slate-800 overflow-hidden divide-y divide-slate-800/80">
                      <div className="p-3 border-b border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-400 bg-slate-800/80">
                        <span>Component Name</span>
                        <span>Monthly Amount</span>
                      </div>

                      {/* EARNINGS SECTION */}
                      {simEarnings.length > 0 && (
                        <div>
                          <div className="px-3 py-1.5 bg-emerald-950/40 flex items-center justify-between border-b border-slate-800/50">
                            <div className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                              <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">EARNINGS</span>
                            </div>
                            <span className="text-[10px] font-semibold text-emerald-400">{formatINR(simPreview.grossEarnings)}</span>
                          </div>
                          <div className="divide-y divide-slate-800/40">
                            {simEarnings.map((item: any) => (
                              <div key={item.code} className="px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-800/30 transition-colors">
                                <div className="flex items-center gap-2 min-w-0 pr-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                                  <span className="text-slate-200 font-medium truncate">{item.name}</span>
                                </div>
                                <span className="font-semibold text-emerald-400 shrink-0">
                                  {formatINR(item.fullMonthlyAmount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* DEDUCTIONS SECTION */}
                      {simDeductions.length > 0 && (
                        <div>
                          <div className="px-3 py-1.5 bg-rose-950/40 flex items-center justify-between border-b border-slate-800/50">
                            <div className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                              <span className="text-[10px] font-bold text-rose-400 uppercase tracking-wider">DEDUCTIONS</span>
                            </div>
                            <span className="text-[10px] font-semibold text-rose-400">
                              {formatINR(totalDeductions)}
                            </span>
                          </div>
                          <div className="divide-y divide-slate-800/40">
                            {simDeductions.map((item: any) => (
                              <div key={item.code} className="px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-800/30 transition-colors">
                                <div className="flex items-center gap-2 min-w-0 pr-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shrink-0" />
                                  <span className="text-slate-200 font-medium truncate">{item.name}</span>
                                </div>
                                <span className="font-semibold text-rose-400 shrink-0">
                                  {formatINR(item.fullMonthlyAmount)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* COMPANY COST SECTION */}
                      {simCompanyCost.length > 0 && (
                        <div>
                          <div className="px-3 py-1.5 bg-amber-950/40 flex items-center justify-between border-b border-slate-800/50">
                            <div className="flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                              <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wider">COMPANY COST (part of CTC)</span>
                            </div>
                            <span className="text-[10px] font-semibold text-amber-400">{formatINR(totalCompanyCost)}</span>
                          </div>
                          <div className="divide-y divide-slate-800/40">
                            {simCompanyCost.map((item: any) => (
                              <div key={item.code} className="px-3 py-2 flex items-center justify-between text-xs hover:bg-slate-800/30 transition-colors">
                                <div className="flex items-center gap-2 min-w-0 pr-2">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                                  <span className="text-slate-200 font-medium truncate">{item.name}</span>
                                </div>
                                <span className="font-semibold text-amber-400 shrink-0">{formatINR(item.fullMonthlyAmount)}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* CTC reconciliation */}
                      <div className="px-3 py-2 text-[11px] text-slate-400 flex items-center justify-between bg-slate-800/60">
                        <span>Gross + company cost = Final CTC</span>
                        <span className="font-semibold text-slate-200">
                          {formatINR(simPreview.finalCtc ?? 0)}
                          {Number(simPreview.ctcGap) > 0 && (
                            <span className="text-amber-400 font-normal"> ({formatINR(simPreview.ctcGap)} below target: slab step / paise)</span>
                          )}
                        </span>
                      </div>
                    </div>
                  );
                })()}
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500">Calculating breakdown...</div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}