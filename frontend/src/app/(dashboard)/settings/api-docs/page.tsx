'use client';
import { useState, useMemo } from 'react';
import Topbar from '@/components/layout/Topbar';
import { Copy, Check, ChevronDown, ChevronUp, Search, Server, Key, Filter, X } from 'lucide-react';
import Link from 'next/link';

const BASE = typeof window !== 'undefined'
    ? `${window.location.origin}/api/v1`
    : 'https://api.wefik.in/api/v1';

function CodeBlock({ code, lang = 'json' }: { code: string; lang?: string }) {
    const [copied, setCopied] = useState(false);
    return (
        <div className="relative bg-stone-900 rounded-xl overflow-hidden text-[11px] border border-stone-800 shadow-inner">
            <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-stone-800 bg-stone-950/60">
                <span className="text-fg-subtle font-mono uppercase text-[10px] tracking-wider">{lang}</span>
                <button
                    onClick={() => {
                        navigator.clipboard.writeText(code);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                    }}
                    className="text-fg-subtle hover:text-white transition-colors flex items-center gap-1 text-[10px] font-medium"
                >
                    {copied ? (
                        <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Copied!</span>
                        </>
                    ) : (
                        <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                        </>
                    )}
                </button>
            </div>
            <pre className="px-4 py-3 text-gray-200 font-mono overflow-x-auto whitespace-pre leading-relaxed">{code}</pre>
        </div>
    );
}

const METHOD_STYLES: Record<string, string> = {
    GET: 'bg-blue-50 text-blue-700 border-blue-200',
    POST: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    PATCH: 'bg-amber-50 text-amber-700 border-amber-200',
    PUT: 'bg-purple-50 text-purple-700 border-purple-200',
    DELETE: 'bg-rose-50 text-rose-700 border-rose-200',
};

interface EndpointProps {
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    path: string;
    desc: string;
    scope?: string;
    roles?: string[];
    isPublic?: boolean;
    params?: Array<{ name: string; type: string; desc: string; required?: boolean }>;
    bodyFields?: Array<{ name: string; type: string; desc: string; required?: boolean }>;
    body?: string;
    resp?: string;
    searchQuery?: string;
}

function Endpoint({ method, path, desc, scope, roles, isPublic, params, bodyFields, body, resp, searchQuery }: EndpointProps) {
    const [open, setOpen] = useState(false);

    const matchesSearch = useMemo(() => {
        if (!searchQuery) return true;
        const q = searchQuery.toLowerCase();
        return (
            path.toLowerCase().includes(q) ||
            desc.toLowerCase().includes(q) ||
            (scope && scope.toLowerCase().includes(q)) ||
            (roles && roles.some(r => r.toLowerCase().includes(q))) ||
            method.toLowerCase().includes(q)
        );
    }, [searchQuery, path, desc, scope, roles, method]);

    if (!matchesSearch) return null;

    const curlExample = useMemo(() => {
        let cmd = `curl -X ${method} "${BASE}${path}" \\\n  -H "Content-Type: application/json"`;
        if (!isPublic) {
            cmd += ` \\\n  -H "Authorization: Bearer ${scope ? 'wfk_live_your_key_here' : 'your_access_token_here'}"`;
        }
        if (body) {
            const cleanBody = body.replace(/\/\/.*$/gm, '').trim();
            cmd += ` \\\n  -d '${cleanBody}'`;
        }
        return cmd;
    }, [method, path, isPublic, scope, body]);

    const isExpanded = open || (!!searchQuery && searchQuery.trim().length > 1);

    return (
        <div className="border border-line rounded-xl overflow-hidden bg-surface shadow-xs transition-all hover:border-line-strong">
            <button
                onClick={() => setOpen(o => !o)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-2/80 text-left transition-colors cursor-pointer"
            >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border font-mono shrink-0 ${METHOD_STYLES[method]}`}>
                        {method}
                    </span>
                    <code className="text-xs font-mono font-semibold text-fg truncate">
                        /api/v1{path}
                    </code>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs text-fg-muted hidden md:inline-block max-w-xs truncate">{desc}</span>
                    {isPublic ? (
                        <span className="hidden sm:inline-block text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Public
                        </span>
                    ) : (
                        <span className="hidden sm:inline-block text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-surface-3 text-fg-2 border border-line">
                            {scope || 'Protected'}
                        </span>
                    )}
                    {isExpanded ? <ChevronUp className="w-4 h-4 text-fg-subtle shrink-0" /> : <ChevronDown className="w-4 h-4 text-fg-subtle shrink-0" />}
                </div>
            </button>

            {isExpanded && (
                <div className="px-4 pb-4 space-y-4 border-t border-line pt-3.5 bg-surface-2/40">
                    <p className="text-xs text-fg-2 leading-relaxed">{desc}</p>

                    {/* Metadata Badges */}
                    {(scope || (roles && roles.length > 0)) && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                            {scope && (
                                <div className="flex items-center gap-1.5 text-fg-2">
                                    <span className="font-semibold text-fg-muted">API Scope:</span>
                                    <code className="bg-brand-50 text-brand-700 px-2 py-0.5 rounded font-mono font-semibold border border-brand-200/60">
                                        {scope}
                                    </code>
                                </div>
                            )}

                            {roles && roles.length > 0 && (
                                <div className="flex items-center gap-1.5 text-fg-2">
                                    <span className="font-semibold text-fg-muted">Roles Allowed:</span>
                                    <span className="bg-purple-50 text-purple-700 px-2 py-0.5 rounded font-mono text-[10px] font-semibold border border-purple-200">
                                        {roles.join(' | ')}
                                    </span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Request Headers Section */}
                    <div>
                        <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-1.5">HTTP Request Headers</p>
                        <div className="bg-surface border border-line rounded-lg p-2.5 space-y-1 font-mono text-xs text-fg-2">
                            <div><span className="text-fg-subtle">Content-Type:</span> application/json</div>
                            {!isPublic && (
                                <div><span className="text-fg-subtle">Authorization:</span> Bearer {scope ? 'wfk_live_your_api_key_here' : '<your_jwt_access_token>'}</div>
                            )}
                        </div>
                    </div>

                    {/* Query Parameters */}
                    {params && params.length > 0 && (
                        <div>
                            <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-2">Query Parameters</p>
                            <div className="bg-surface border border-line rounded-lg overflow-hidden divide-y divide-line">
                                {params.map((p) => (
                                    <div key={p.name} className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 gap-1.5 text-xs">
                                        <div className="flex items-center gap-2">
                                            <code className="font-mono text-brand-700 font-semibold">{p.name}</code>
                                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-3 text-fg-muted border border-line">{p.type}</span>
                                            {p.required ? (
                                                <span className="text-rose-600 bg-rose-50 border border-rose-200 text-[9px] font-semibold px-1.5 py-0.5 rounded uppercase">Required</span>
                                            ) : (
                                                <span className="text-fg-muted bg-surface-3 border border-line text-[9px] font-medium px-1.5 py-0.5 rounded uppercase">Optional</span>
                                            )}
                                        </div>
                                        <span className="text-fg-2 text-xs sm:text-right">{p.desc}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Request Body Fields */}
                    {bodyFields && bodyFields.length > 0 && (
                        <div>
                            <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-2">Request Body Fields</p>
                            <div className="bg-surface border border-line rounded-lg overflow-hidden divide-y divide-line">
                                {bodyFields.map((p) => (
                                    <div key={p.name} className="flex flex-col sm:flex-row sm:items-center justify-between p-2.5 gap-1.5 text-xs">
                                        <div className="flex items-center gap-2">
                                            <code className="font-mono text-brand-700 font-semibold">{p.name}</code>
                                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface-3 text-fg-muted border border-line">{p.type}</span>
                                            {p.required ? (
                                                <span className="text-rose-600 bg-rose-50 border border-rose-200 text-[9px] font-semibold px-1.5 py-0.5 rounded uppercase">Required</span>
                                            ) : (
                                                <span className="text-fg-muted bg-surface-3 border border-line text-[9px] font-medium px-1.5 py-0.5 rounded uppercase">Optional</span>
                                            )}
                                        </div>
                                        <span className="text-fg-2 text-xs sm:text-right">{p.desc}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Request Body Payload */}
                    {body && (
                        <div>
                            <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Sample Request Body (JSON)</p>
                            <CodeBlock code={body} lang="json" />
                        </div>
                    )}

                    {/* Executable cURL Example */}
                    <div>
                        <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-1.5">cURL Request Example</p>
                        <CodeBlock code={curlExample} lang="bash" />
                    </div>

                    {/* Sample Response */}
                    {resp && (
                        <div>
                            <p className="text-[10px] font-semibold text-fg-muted uppercase tracking-wider mb-1.5">Sample Response (200 OK)</p>
                            <CodeBlock code={resp} lang="json" />
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

interface SectionProps {
    title: string;
    badge?: string;
    children: React.ReactNode;
}

function Section({ title, badge, children }: SectionProps) {
    return (
        <div className="space-y-2.5 pt-4">
            <div className="flex items-center justify-between border-b border-line pb-2">
                <h2 className="text-xs font-semibold text-fg uppercase tracking-wider flex items-center gap-2">
                    <span>{title}</span>
                </h2>
                {badge && (
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-200">
                        {badge}
                    </span>
                )}
            </div>
            <div className="space-y-2">
                {children}
            </div>
        </div>
    );
}

export default function ApiDocsPage() {
    const [search, setSearch] = useState('');
    const [activeTab, setActiveTab] = useState('ALL');

    const categories = [
        { id: 'ALL', label: 'All Modules', count: '67' },
        { id: 'AUTH', label: 'Authentication', count: '4' },
        { id: 'EMPLOYEES', label: 'Employees', count: '6' },
        { id: 'ATTENDANCE', label: 'Attendance', count: '9' },
        { id: 'SHIFTS', label: 'Shifts & Roster', count: '5' },
        { id: 'WORK_POLICY', label: 'Work Policy & Days', count: '5' },
        { id: 'LEAVES', label: 'Leaves & Holidays', count: '14' },
        { id: 'PAYROLL', label: 'Payroll & Salaries', count: '5' },
        { id: 'OVERTIME', label: 'Overtime', count: '4' },
        { id: 'EXPENSES', label: 'Expenses', count: '3' },
        { id: 'ORGANIZATION', label: 'Organization', count: '2' },
        { id: 'RBAC', label: 'Roles & RBAC', count: '3' },
        { id: 'DOCUMENTS', label: 'Documents', count: '2' },
        { id: 'CUSTOM_FIELDS', label: 'Custom Fields', count: '2' },
        { id: 'NOTIFICATIONS', label: 'Notifications', count: '2' },
        { id: 'AUDIT', label: 'Audit Trail', count: '2' },
        { id: 'REPORTS', label: 'Reports', count: '3' },
        { id: 'HEALTH', label: 'Health', count: '1' },
    ];

    const showSection = (catId: string) => {
        if (search.trim() !== '') return true;
        if (activeTab !== 'ALL' && activeTab !== catId) return false;
        return true;
    };

    const selectedCategoryLabel = categories.find(c => c.id === activeTab)?.label || 'All Modules';

    return (
        <div className="min-h-screen bg-surface-2/50 pb-16">
            <Topbar title="API Documentation" breadcrumb={['Settings']} />

            <div className="px-4 sm:px-6 py-6 space-y-6 max-w-5xl mx-auto">

                {/* Hero Header */}
                <div className="bg-stone-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
                    <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                        <div className="space-y-2">
                            <div className="flex items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-mono">
                                    REST API v1.0
                                </span>
                                <span className="text-xs text-fg-subtle">JSON API Specification</span>
                            </div>
                            <h1 className="text-xl font-semibold text-white tracking-tight">Enterprise HRMS API Docs</h1>
                            <p className="text-xs text-fg-subtle max-w-xl leading-relaxed">
                                Complete RESTful API reference for WefikHR. Manage employees, attendance, shift rosters, work policies, leave entitlements, payroll records, and automated integrations.
                            </p>
                        </div>
                        <div className="bg-stone-950/80 rounded-xl p-4 border border-stone-800 space-y-2 shrink-0 md:min-w-[260px]">
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] uppercase tracking-wider font-semibold text-fg-subtle">API Base Endpoint</span>
                                <Server className="w-3.5 h-3.5 text-emerald-400" />
                            </div>
                            <code className="text-xs font-mono text-emerald-400 block bg-stone-900 px-2.5 py-1 rounded border border-stone-800 overflow-x-auto">
                                {BASE}
                            </code>
                            <div className="flex items-center justify-between pt-1">
                                <Link
                                    href="/settings/api-keys"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-400 hover:text-brand-300 transition-colors"
                                >
                                    <Key className="w-3.5 h-3.5" /> Manage API Keys & Scope →
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Search & Category Filter Controls */}
                <div className="bg-surface p-4 rounded-xl border border-line shadow-xs space-y-3">
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-fg-subtle absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Search endpoints across all modules (e.g. /attendance, check-in, /employees, work-policy)..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full pl-10 pr-8 py-2 bg-surface-2 border border-line rounded-lg text-xs focus:bg-surface focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                            />
                            {search && (
                                <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-fg-subtle hover:text-fg-2">
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Mobile & Tablet Dropdown Selector */}
                        <div className="sm:w-64 shrink-0 flex items-center gap-2">
                            <Filter className="w-4 h-4 text-fg-subtle shrink-0" />
                            <select
                                value={activeTab}
                                onChange={(e) => setActiveTab(e.target.value)}
                                className="w-full py-2 px-3 bg-surface-2 border border-line rounded-lg text-xs font-medium text-fg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 cursor-pointer"
                            >
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.label} ({c.count})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Responsive Category Chips (Wrapped for easy clicking on wide screens) */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {categories.map((cat) => (
                            <button
                                key={cat.id}
                                onClick={() => setActiveTab(cat.id)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium shrink-0 transition-all cursor-pointer flex items-center gap-1.5 ${activeTab === cat.id
                                    ? 'bg-brand-600 text-white shadow-xs font-semibold'
                                    : 'bg-surface-3 text-fg-2 hover:bg-surface-4/80'
                                    }`}
                            >
                                <span>{cat.label}</span>
                                <span className={`text-[9px] px-1 rounded ${activeTab === cat.id ? 'bg-brand-700/60 text-white' : 'bg-surface-4 text-fg-muted'}`}>
                                    {cat.count}
                                </span>
                            </button>
                        ))}
                    </div>

                    {/* Active Filter Bar */}
                    {activeTab !== 'ALL' && !search && (
                        <div className="flex items-center justify-between bg-brand-50/60 border border-brand-200/60 rounded-lg px-3.5 py-2 text-xs text-brand-800">
                            <span className="font-medium">
                                Currently showing module: <strong>{selectedCategoryLabel}</strong>
                            </span>
                            <button
                                onClick={() => setActiveTab('ALL')}
                                className="text-brand-700 hover:text-brand-900 font-semibold underline text-xs cursor-pointer flex items-center gap-1"
                            >
                                Show All Modules
                            </button>
                        </div>
                    )}
                </div>

                {/* Authentication Intro */}
                {showSection('AUTH') && (
                    <Section title="Authentication & Request Headers" badge="Mandatory">
                        <div className="bg-surface rounded-xl border border-line p-5 space-y-4 shadow-xs">
                            <p className="text-xs text-fg-2 leading-relaxed">
                                Authenticate requests by passing your API key as a Bearer token in the <code className="bg-surface-3 px-1.5 py-0.5 rounded font-mono text-[11px] font-semibold text-fg">Authorization</code> HTTP header.
                            </p>
                            <CodeBlock
                                lang="bash"
                                code={`curl -X GET "${BASE}/employees" \\
  -H "Authorization: Bearer wfk_live_your_key_here" \\
  -H "Content-Type: application/json"`}
                            />
                            <div>
                                <p className="text-[11px] font-semibold text-fg-2 uppercase tracking-wider mb-2">Standard HTTP Response Statuses</p>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {[
                                        ['200 OK', 'Request succeeded'],
                                        ['201 Created', 'Resource created'],
                                        ['400 Bad Request', 'Validation payload error'],
                                        ['401 Unauthorized', 'Missing / invalid API key'],
                                        ['403 Forbidden', 'Insufficient scope permission'],
                                        ['404 Not Found', 'Resource UUID not found'],
                                        ['429 Too Many Requests', 'Rate limit exceeded'],
                                        ['500 Internal Error', 'Server processing error'],
                                    ].map(([code, label]) => (
                                        <div key={code} className="bg-surface-2 border border-line rounded-lg p-2.5">
                                            <div className="font-mono text-xs font-semibold text-fg">{code}</div>
                                            <div className="text-[10px] text-fg-muted mt-0.5">{label}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <Endpoint
                            method="POST"
                            path="/auth/login"
                            isPublic={true}
                            desc="Authenticate user credentials and return access JWT token with user details."
                            bodyFields={[
                                { name: 'email', type: 'string', desc: 'Work email address', required: true },
                                { name: 'password', type: 'string', desc: 'Account password', required: true },
                            ]}
                            body={`{\n  "email": "admin@company.com",\n  "password": "SecurePassword123!"\n}`}
                            resp={`{\n  "success": true,\n  "data": {\n    "token": "eyJhbGciOiJIUzI1Ni...",\n    "user": {\n      "id": "uuid",\n      "email": "admin@company.com",\n      "role": "ORG_ADMIN"\n    }\n  }\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/auth/forgot-password"
                            isPublic={true}
                            desc="Send a password reset email token to registered work email address."
                            bodyFields={[
                                { name: 'email', type: 'string', desc: 'Registered work email address (Personal emails will be rejected)', required: true },
                            ]}
                            body={`{\n  "email": "rahul.v@company.com"\n}`}
                            resp={`{\n  "message": "Password reset email sent successfully"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/auth/reset-password"
                            isPublic={true}
                            desc="Reset password using valid 30-minute token and revoke active sessions."
                            bodyFields={[
                                { name: 'token', type: 'string', desc: 'Password reset token from email link', required: true },
                                { name: 'password', type: 'string', desc: 'New account password', required: true },
                            ]}
                            body={`{\n  "token": "reset_token_abc123",\n  "password": "NewSecurePassword123!"\n}`}
                            resp={`{\n  "message": "Password has been reset successfully"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/auth/me"
                            scope="auth:read"
                            desc="Fetch currently authenticated user account details and permissions."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PUT"
                            path="/auth/me/preferences"
                            scope="auth:write"
                            desc="Update user notification preferences (email alerts, digest)."
                            bodyFields={[
                                { name: 'emailNotifications', type: 'boolean', desc: 'Enable/disable email notifications' },
                                { name: 'weeklyReportDigest', type: 'boolean', desc: 'Enable/disable weekly digest' },
                            ]}
                            body={`{\n  "emailNotifications": true,\n  "weeklyReportDigest": false\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/auth/change-password"
                            scope="auth:write"
                            desc="Update password for authenticated user account."
                            bodyFields={[
                                { name: 'currentPassword', type: 'string', desc: 'Old account password', required: true },
                                { name: 'newPassword', type: 'string', desc: 'New account password', required: true },
                            ]}
                            body={`{\n  "currentPassword": "OldPassword123!",\n  "newPassword": "NewPassword456!"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Employees */}
                {showSection('EMPLOYEES') && (
                    <Section title="Employees Management" badge="Core HR">
                        <Endpoint
                            method="GET"
                            path="/employees"
                            scope="employees:read"
                            desc="List all employees in organization with search, status, department, and pagination support."
                            params={[
                                { name: 'page', type: 'number', desc: 'Page number (default: 1)' },
                                { name: 'limit', type: 'number', desc: 'Results per page (default: 50, max: 200)' },
                                { name: 'status', type: 'string', desc: 'ACTIVE | INACTIVE | ON_NOTICE | SEPARATED' },
                                { name: 'departmentId', type: 'string', desc: 'Filter by department UUID' },
                                { name: 'search', type: 'string', desc: 'Search by employee name or code' },
                            ]}
                            resp={`{\n  "success": true,\n  "data": [{\n    "id": "uuid",\n    "employeeCode": "WFK-EMP-26-00001",\n    "firstName": "Rahul",\n    "lastName": "Verma",\n    "email": "rahul@company.com",\n    "status": "ACTIVE",\n    "employmentType": "FULL_TIME",\n    "joiningDate": "2023-01-15T00:00:00.000Z",\n    "department": { "id": "uuid", "name": "Engineering" }\n  }],\n  "meta": { "total": 42, "page": 1, "limit": 50 }\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/employees/:id"
                            scope="employees:read"
                            desc="Retrieve full profile details for a specific employee by UUID."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/employees/me"
                            scope="employees:read"
                            desc="Retrieve employee profile by work or personal email address (Query parameter), or get authenticated user profile if email is omitted."
                            params={[
                                { name: 'email', type: 'string', desc: 'Work or personal email address of target employee', required: true },
                            ]}
                            resp={`{\n  "id": "uuid",\n  "employeeCode": "WFK-EMP-26-00013",\n  "firstName": "Ejaj",\n  "lastName": "Alam",\n  "email": "employee@company.com",\n  "personalEmail": "personal@gmail.com",\n  "mobile": "+919876543210",\n  "status": "ACTIVE",\n  "employmentType": "FULL_TIME",\n  "joiningDate": "2024-01-15T00:00:00.000Z",\n  "department": { "id": "uuid", "name": "Engineering" },\n  "designation": { "id": "uuid", "name": "Software Engineer" }\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/employees"
                            scope="employees:write"
                            roles={['ORG_ADMIN', 'HR_MANAGER']}
                            desc="Create a new employee profile in organization."
                            bodyFields={[
                                { name: 'firstName', type: 'string', desc: 'First name', required: true },
                                { name: 'lastName', type: 'string', desc: 'Last name', required: true },
                                { name: 'email', type: 'string', desc: 'Work email address', required: true },
                                { name: 'personalEmail', type: 'string', desc: 'Personal email address', required: true },
                                { name: 'joiningDate', type: 'date', desc: 'Joining date (YYYY-MM-DD)', required: true },
                                { name: 'employmentType', type: 'string', desc: 'FULL_TIME | PART_TIME | CONTRACT | INTERN' },
                                { name: 'departmentId', type: 'string', desc: 'Department UUID' },
                                { name: 'designationId', type: 'string', desc: 'Designation UUID' },
                                { name: 'mobile', type: 'string', desc: 'Mobile phone number' },
                            ]}
                            body={`{\n  "firstName": "Jane",\n  "lastName": "Doe",\n  "email": "jane@company.com",\n  "personalEmail": "jane.personal@gmail.com",\n  "joiningDate": "2024-06-01",\n  "employmentType": "FULL_TIME",\n  "departmentId": "uuid",\n  "designationId": "uuid"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/employees/:id"
                            scope="employees:write"
                            roles={['ORG_ADMIN', 'HR_MANAGER']}
                            desc="Update details for an employee (Personal info, Address, Bank details, Custom attributes)."
                            bodyFields={[
                                { name: 'mobile', type: 'string', desc: 'Mobile phone number' },
                                { name: 'personalEmail', type: 'string', desc: 'Personal email address' },
                                { name: 'workLocation', type: 'string', desc: 'Work location name' },
                                { name: 'departmentId', type: 'string', desc: 'Department UUID' },
                                { name: 'designationId', type: 'string', desc: 'Designation UUID' },
                            ]}
                            body={`{\n  "mobile": "+91 98765 43210",\n  "personalEmail": "jane.personal@gmail.com",\n  "workLocation": "Mumbai"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="DELETE"
                            path="/employees/:id"
                            scope="employees:delete"
                            roles={['ORG_ADMIN', 'HR_MANAGER']}
                            desc="Deactivate / soft-delete employee record from active organization."
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Attendance */}
                {showSection('ATTENDANCE') && (
                    <Section title="Attendance & Punch Tracking" badge="Time & Attendance">
                        <div className="bg-gradient-to-r from-blue-950 via-stone-900 to-stone-950 border border-blue-800/40 rounded-xl p-4 text-white text-xs space-y-2.5 shadow-md">
                            <div className="flex items-center gap-2 font-semibold text-blue-300 uppercase tracking-wider text-[11px]">
                                <span className="w-2 h-2 rounded-full bg-blue-400 animate-pulse"></span>
                                Attendance Integration Usage Modes
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-[11px]">
                                <div className="bg-stone-900/80 rounded-lg p-3 border border-stone-800 space-y-1">
                                    <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                                        <span>📱 Mode 1: Internal App Usage</span>
                                    </div>
                                    <p className="text-fg-subtle text-[11px]">
                                        Used by Web Dashboard & Mobile App via User JWT Token (<code className="text-emerald-300 font-mono text-[10px]">Bearer &lt;user_jwt&gt;</code>). The employee profile is automatically resolved from the session.
                                    </p>
                                </div>
                                <div className="bg-stone-900/80 rounded-lg p-3 border border-stone-800 space-y-1">
                                    <div className="font-semibold text-purple-400 flex items-center gap-1.5">
                                        <span>📟 Mode 2: External API Integration</span>
                                    </div>
                                    <p className="text-fg-subtle text-[11px]">
                                        Used by 3rd party HR software via API Key (<code className="text-purple-300 font-mono text-[10px]">Bearer wfk_live_...</code>). Requires passing <code className="text-amber-300 font-mono text-[10px]">email</code> in the JSON body.
                                    </p>
                                </div>
                            </div>
                        </div>

                        <Endpoint
                            method="GET"
                            path="/attendance/mobile/status"
                            scope="attendance:read"
                            desc="Mobile App Optimized: Fetches today's check-in status, assigned shift details, and last 7 days summary in 1 call."
                            resp={`{\n  "success": true,\n  "data": {\n    "today": {\n      "date": "2026-09-11",\n      "checkIn": "2026-09-11T09:05:00.000Z",\n      "checkOut": null,\n      "status": "PRESENT",\n      "lateMark": false\n    },\n    "shift": {\n      "name": "General Shift",\n      "startTime": "09:00",\n      "endTime": "18:00"\n    }\n  }\n}`}
                            searchQuery={search}
                        />

                        {/* Mode 1: Internal Check-in */}
                        <Endpoint
                            method="POST"
                            path="/attendance/check-in"
                            scope="attendance:read"
                            desc="[Internal Web & Mobile App] Self Clock-In punch for the currently authenticated employee via User JWT token."
                            bodyFields={[
                                { name: 'workingFrom', type: 'string', desc: '"Office" | "Home" | "Client Site" (Default: "Office")' },
                                { name: 'location', type: 'string', desc: 'Location or office branch name' },
                                { name: 'note', type: 'string', desc: 'Punch remark or note' },
                                { name: 'latitude', type: 'number', desc: 'GPS latitude coordinate (Mobile punch)' },
                                { name: 'longitude', type: 'number', desc: 'GPS longitude coordinate (Mobile punch)' },
                                { name: 'deviceInfo', type: 'string', desc: 'Device name or user-agent (e.g. "iPhone 15 / iOS 17.4")' },
                                { name: 'source', type: 'string', desc: 'Punch source: "web" | "mobile" (Default: "web")' },
                            ]}
                            body={`{\n  "workingFrom": "Office",\n  "location": "Mumbai Headquarters",\n  "source": "web",\n  "latitude": 19.0760,\n  "longitude": 72.8777,\n  "deviceInfo": "iPhone 15 / iOS 17.4"\n}`}
                            resp={`{\n  "id": "att_88776655",\n  "employeeId": "emp_987654",\n  "date": "2026-09-11T00:00:00.000Z",\n  "checkIn": "2026-09-11T09:02:15.000Z",\n  "status": "PRESENT",\n  "lateMark": false,\n  "workingFrom": "Office",\n  "source": "web"\n}`}
                            searchQuery={search}
                        />

                        {/* Mode 2: External Check-in */}
                        <Endpoint
                            method="POST"
                            path="/attendance/check-in"
                            scope="attendance:read"
                            desc="[External API Key] Clock-In punch triggered by 3rd party software using API Key (Bearer wfk_live_...)."
                            bodyFields={[
                                { name: 'email', type: 'string', desc: 'Employee work email (Target employee for punch)', required: true },
                                { name: 'source', type: 'string', desc: 'External app or source identifier' },
                                { name: 'note', type: 'string', desc: 'Punch remark or note' },
                                { name: 'ipAddress', type: 'string', desc: 'Client or terminal IP address' },
                            ]}
                            body={`{\n  "email": "rahul.verma@company.com",\n  "source": "external_app",\n  "note": "Clock-in via External API"\n}`}
                            resp={`{\n  "id": "att_88776655",\n  "employeeId": "emp_987654",\n  "date": "2026-09-11T00:00:00.000Z",\n  "checkIn": "2026-09-11T09:02:15.000Z",\n  "status": "PRESENT",\n  "lateMark": false,\n  "source": "external_app",\n  "workingFrom": "Office"\n}`}
                            searchQuery={search}
                        />

                        {/* Mode 1: Internal Check-out */}
                        <Endpoint
                            method="POST"
                            path="/attendance/check-out"
                            scope="attendance:read"
                            desc="[Internal Web & Mobile App] Self Clock-Out punch for currently authenticated employee. Calculates total worked duration, overtime, strict policy thresholds, and triggers Watchme tracker background sync."
                            bodyFields={[
                                { name: 'note', type: 'string', desc: 'Punch remark or exit note' },
                                { name: 'latitude', type: 'number', desc: 'GPS latitude coordinate' },
                                { name: 'longitude', type: 'number', desc: 'GPS longitude coordinate' },
                                { name: 'source', type: 'string', desc: 'Punch source: "web" | "mobile"' },
                            ]}
                            body={`{\n  "source": "mobile",\n  "latitude": 19.0760,\n  "longitude": 72.8777,\n  "note": "Leaving office for the day"\n}`}
                            resp={`{\n  "id": "att_88776655",\n  "employeeId": "emp_987654",\n  "checkIn": "2026-09-11T09:02:15.000Z",\n  "checkOut": "2026-09-11T18:05:30.000Z",\n  "totalMinutes": 543,\n  "overtimeMinutes": 63,\n  "status": "PRESENT",\n  "halfDay": false\n}`}
                            searchQuery={search}
                        />

                        {/* Mode 2: External Check-out */}
                        <Endpoint
                            method="POST"
                            path="/attendance/check-out"
                            scope="attendance:read"
                            desc="[External API Key] Clock-Out punch triggered by 3rd party software using API Key (Bearer wfk_live_...)."
                            bodyFields={[
                                { name: 'email', type: 'string', desc: 'Employee work email (Target employee for clock-out)', required: true },
                                { name: 'source', type: 'string', desc: 'External app or source identifier' },
                                { name: 'note', type: 'string', desc: 'Punch remark or exit note' },
                            ]}
                            body={`{\n  "email": "rahul.verma@company.com",\n  "source": "external_app",\n  "note": "Clock-out via External API"\n}`}
                            resp={`{\n  "id": "att_88776655",\n  "employeeId": "emp_987654",\n  "checkIn": "2026-09-11T09:02:15.000Z",\n  "checkOut": "2026-09-11T18:05:30.000Z",\n  "totalMinutes": 543,\n  "overtimeMinutes": 63,\n  "status": "PRESENT",\n  "halfDay": false\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/attendance/my/today"
                            scope="attendance:read"
                            desc="Get today's attendance record and active check-in session for the logged-in employee."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/attendance/my/shift"
                            desc="Get currently assigned shift details, timing, grace period, and break duration for logged-in employee."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/attendance/daily"
                            scope="attendance:view"
                            desc="List organizational daily attendance logs filtered by date and reporting hierarchy."
                            params={[
                                { name: 'date', type: 'string', desc: 'Target date YYYY-MM-DD (default: today)', required: false },
                                { name: 'page', type: 'number', desc: 'Page number (default: 1)' },
                                { name: 'limit', type: 'number', desc: 'Results per page (default: 30)' },
                            ]}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/attendance/matrix"
                            scope="attendance:view"
                            desc="Monthly attendance matrix overview for all employees with department and date filters."
                            params={[
                                { name: 'month', type: 'number', desc: 'Month number 1-12' },
                                { name: 'year', type: 'number', desc: 'Year e.g. 2026' },
                                { name: 'departmentId', type: 'string', desc: 'Filter by department UUID' },
                                { name: 'employeeId', type: 'string', desc: 'Filter by employee UUID' },
                            ]}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/attendance/manual"
                            scope="attendance:read"
                            desc="HR Manual Override: Create or edit attendance record for an employee on any date."
                            body={`{\n  "employeeId": "uuid",\n  "date": "2026-09-11",\n  "status": "PRESENT",\n  "checkIn": "2026-09-11T09:00:00.000Z",\n  "checkOut": "2026-09-11T18:00:00.000Z",\n  "note": "Corrected by HR Admin"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/attendance/tracker/start"
                            scope="attendance:read"
                            desc="Watchme Tracker Integration: Start or resume a tracker desktop monitoring session."
                            body={`{\n  "employeeId": "uuid",\n  "trackerSource": "watchme"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/attendance/tracker/update"
                            scope="attendance:read"
                            desc="Watchme Tracker Integration: Sync cumulative work and idle minutes from desktop agent."
                            body={`{\n  "employeeId": "uuid",\n  "totalMinutes": 480,\n  "idleMinutes": 35\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Shifts & Roster */}
                {showSection('SHIFTS') && (
                    <Section title="Shifts & Shift Rostering" badge="Scheduling">
                        <Endpoint
                            method="GET"
                            path="/shifts"
                            scope="shifts:read"
                            desc="List all active shift masters in organization."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/shifts"
                            scope="shifts:write"
                            desc="Create new shift master (Define start time, end time, grace minutes, break duration)."
                            body={`{\n  "name": "Night Shift",\n  "startTime": "22:00",\n  "endTime": "06:00",\n  "graceMinutes": 15,\n  "breakMinutes": 45,\n  "isNight": true\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/shifts/roster/week"
                            scope="shifts:read"
                            desc="Fetch weekly roster matrix for all employees in a date range."
                            params={[
                                { name: 'startDate', type: 'date', desc: 'Start date YYYY-MM-DD', required: true },
                            ]}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/shifts/assign"
                            scope="shifts:write"
                            desc="Assign specific shift master to an employee with effective date range."
                            body={`{\n  "employeeId": "uuid",\n  "shiftId": "uuid",\n  "effectiveFrom": "2024-07-01"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/shifts/assign-bulk"
                            scope="shifts:write"
                            desc="Bulk assign shift master to multiple employees at once."
                            body={`{\n  "employeeIds": ["uuid1", "uuid2"],\n  "shiftId": "uuid",\n  "effectiveFrom": "2024-07-01"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Work Policy & Special Working Days */}
                {showSection('WORK_POLICY') && (
                    <Section title="Work Policy & Special Working Days" badge="Policy & Rules">
                        <Endpoint
                            method="GET"
                            path="/organizations/current/work-policy"
                            scope="work_policy:read"
                            desc="Get organizational work policy settings (preset, working days, weekend rules, off-Saturdays)."
                            resp={`{\n  "success": true,\n  "data": {\n    "preset": "FIVE_DAY",\n    "workingDays": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY"],\n    "weekendType": "SATURDAY_SUNDAY",\n    "offSaturdays": [1, 2, 3, 4, 5]\n  }\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/organizations/current/work-policy"
                            scope="work_policy:manage"
                            desc="Update work policy configuration (Preset: FIVE_DAY | SIX_DAY | SUNDAY_ONLY | ALTERNATE_SATURDAY | CUSTOM)."
                            body={`{\n  "preset": "ALTERNATE_SATURDAY",\n  "workingDays": ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"],\n  "weekendType": "ALTERNATE_SATURDAY",\n  "offSaturdays": [2, 4]\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/organizations/current/special-working-days"
                            scope="work_policy:read"
                            desc="List declared special working days (weekend / holiday date overrides)."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/organizations/current/special-working-days"
                            scope="work_policy:manage"
                            desc="Declare a weekend or holiday date as a Special Working Day for the organization."
                            body={`{\n  "date": "2024-09-12",\n  "title": "Quarterly Financial Audit",\n  "description": "Compensatory working Saturday"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="DELETE"
                            path="/organizations/current/special-working-days/:id"
                            scope="work_policy:manage"
                            desc="Remove a declared special working day override."
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Leaves & Holidays */}
                {showSection('LEAVES') && (
                    <Section title="Leaves & Holiday Management" badge="Leave Management">
                        <div className="bg-gradient-to-r from-emerald-950 via-stone-900 to-stone-950 border border-emerald-800/40 rounded-xl p-4 text-white text-xs space-y-2.5 shadow-md">
                            <div className="flex items-center gap-2 font-semibold text-emerald-300 uppercase tracking-wider text-[11px]">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                Leave API Integration Usage Modes
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1 text-[11px]">
                                <div className="bg-stone-900/80 rounded-lg p-3 border border-stone-800 space-y-1">
                                    <div className="font-semibold text-emerald-400 flex items-center gap-1.5">
                                        <span>📱 Mode 1: Internal App Usage</span>
                                    </div>
                                    <p className="text-fg-subtle text-[11px]">
                                        Used by Web Dashboard & Mobile App via User JWT Token (<code className="text-emerald-300 font-mono text-[10px]">Bearer &lt;user_jwt&gt;</code>). Target employee is derived automatically from session. Approvals & rejections use Leave Application UUID (<code className="text-amber-300 font-mono text-[10px]">:id</code>).
                                    </p>
                                </div>
                                <div className="bg-stone-900/80 rounded-lg p-3 border border-stone-800 space-y-1">
                                    <div className="font-semibold text-purple-400 flex items-center gap-1.5">
                                        <span>📟 Mode 2: External API Integration</span>
                                    </div>
                                    <p className="text-fg-subtle text-[11px]">
                                        Used by external software, webhooks, or Slack bots via API Key (<code className="text-purple-300 font-mono text-[10px]">Bearer wfk_live_...</code>).
                                    </p>
                                </div>
                            </div>
                        </div>

                        <Endpoint
                            method="GET"
                            path="/leaves"
                            scope="leaves:read"
                            desc="List all employee leave applications with filtering."
                            params={[
                                { name: 'status', type: 'string', desc: 'PENDING | APPROVED | REJECTED | CANCELLED' },
                                { name: 'employeeId', type: 'string', desc: 'Filter by employee UUID' },
                            ]}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/leaves/my"
                            scope="leaves:read"
                            desc="Get leave history, balances, active policies, and holidays for current user or target employee."
                            params={[
                                { name: 'employeeId', type: 'string', desc: 'Target employee UUID (Optional - defaults to logged-in employee)' },
                                { name: 'email', type: 'string', desc: 'Target employee work email (Optional - alternative to employeeId for API Key calls)' },
                                { name: 'year', type: 'number', desc: 'Filter year (e.g. 2026, defaults to current year)' },
                            ]}
                            resp={`{\n  "employeeId": "f9ec43c4-7736-43da-bf59-2e90d0a7332f",\n  "employee": {\n    "id": "f9ec43c4-7736-43da-bf59-2e90d0a7332f",\n    "firstName": "Rahul",\n    "lastName": "Verma",\n    "email": "rahul@company.com"\n  },\n  "requests": [],\n  "balances": [],\n  "policies": [],\n  "holidays": []\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/leaves/balances/:employeeId"
                            scope="leaves:read"
                            desc="Get annual leave entitlements and remaining balance for an employee."
                            searchQuery={search}
                        />

                        {/* Mode 1: Internal Leave Application */}
                        <Endpoint
                            method="POST"
                            path="/leaves/apply"
                            scope="leaves:write"
                            desc="[Internal Web & Mobile App] Submit leave application for currently authenticated employee via User JWT token."
                            bodyFields={[
                                { name: 'leaveType', type: 'string', desc: 'Leave policy name (e.g. Casual Leave, Sick Leave, Earned Leave)', required: true },
                                { name: 'fromDate', type: 'date', desc: 'Start date (YYYY-MM-DD)', required: true },
                                { name: 'toDate', type: 'date', desc: 'End date (YYYY-MM-DD)', required: true },
                                { name: 'reason', type: 'string', desc: 'Reason for leave application', required: true },
                                { name: 'isHalfDay', type: 'boolean', desc: 'Set to true for half-day leave' },
                                { name: 'employeeId', type: 'string', desc: 'Target employee UUID (Optional, for HR Admin applying on behalf of employee)' },
                            ]}
                            body={`{\n  "leaveType": "Casual Leave",\n  "fromDate": "2026-09-20",\n  "toDate": "2026-09-22",\n  "reason": "Family function",\n  "isHalfDay": false\n}`}
                            searchQuery={search}
                        />

                        {/* Mode 2: External Leave Application */}
                        <Endpoint
                            method="POST"
                            path="/leaves/apply"
                            scope="leaves:write"
                            desc="[External API Key] Apply leave for an employee via 3rd party system or integration using API Key (Bearer wfk_live_...). Requires target employee work email."
                            bodyFields={[
                                { name: 'email', type: 'string', desc: 'Work email address of target employee', required: true },
                                { name: 'leaveType', type: 'string', desc: 'Leave policy name (e.g. Casual Leave, Sick Leave, Earned Leave)', required: true },
                                { name: 'fromDate', type: 'date', desc: 'Start date (YYYY-MM-DD)', required: true },
                                { name: 'toDate', type: 'date', desc: 'End date (YYYY-MM-DD)', required: true },
                                { name: 'reason', type: 'string', desc: 'Reason for leave application', required: true },
                                { name: 'isHalfDay', type: 'boolean', desc: 'Set to true for half-day leave' },
                            ]}
                            body={`{\n  "email": "employee@company.com",\n  "leaveType": "Casual Leave",\n  "fromDate": "2026-09-20",\n  "toDate": "2026-09-22",\n  "reason": "Family function",\n  "isHalfDay": false\n}`}
                            searchQuery={search}
                        />

                        {/* External Integration Endpoints (Email + Date) */}
                        <Endpoint
                            method="PATCH"
                            path="/leaves/approve"
                            scope="leaves:write"
                            desc="[External Integration] Approve a pending leave application using employee email and start date (fromDate). Ideal for external apps and integrations."
                            bodyFields={[
                                { name: 'email', type: 'string', desc: 'Work email address of target employee', required: true },
                                { name: 'fromDate', type: 'date', desc: 'Leave start date (YYYY-MM-DD)', required: true },
                            ]}
                            body={`{\n  "email": "employee@company.com",\n  "fromDate": "2026-09-20"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/leaves/reject"
                            scope="leaves:write"
                            desc="[External Integration] Reject a pending leave application using employee email and start date (fromDate). Ideal for external apps and integrations."
                            bodyFields={[
                                { name: 'email', type: 'string', desc: 'Work email address of target employee', required: true },
                                { name: 'fromDate', type: 'date', desc: 'Leave start date (YYYY-MM-DD)', required: true },
                                { name: 'rejectNote', type: 'string', desc: 'Reason or comments for rejecting the application' },
                            ]}
                            body={`{\n  "email": "employee@company.com",\n  "fromDate": "2026-09-20",\n  "rejectNote": "Critical project deliverable on selected dates"\n}`}
                            searchQuery={search}
                        />

                        {/* Internal / UUID Endpoints */}
                        <Endpoint
                            method="PATCH"
                            path="/leaves/:id/approve"
                            scope="leaves:write"
                            desc="[Internal / UUID] Approve a pending leave application by its unique Leave Application UUID."
                            params={[
                                { name: ':id', type: 'string', desc: 'Leave application UUID (e.g. c1f7a934-8b64-4e92-bc91-23e59a7a1024)', required: true },
                            ]}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/leaves/:id/reject"
                            scope="leaves:write"
                            desc="[Internal / UUID] Reject a pending leave application by its unique Leave Application UUID."
                            params={[
                                { name: ':id', type: 'string', desc: 'Leave application UUID', required: true },
                            ]}
                            bodyFields={[
                                { name: 'rejectNote', type: 'string', desc: 'Reason or comments for rejecting the application' },
                            ]}
                            body={`{\n  "rejectNote": "Critical project deliverable on selected dates"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/leaves/holidays"
                            scope="leaves:read"
                            desc="List company annual holiday list."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/leaves/holidays"
                            scope="leaves:manage"
                            desc="Add official holiday to calendar."
                            body={`{\n  "title": "Independence Day",\n  "date": "2024-08-15"\n}`}
                            searchQuery={search}
                        />

                        {/* Leave Allocations Excel Import */}
                        <Endpoint
                            method="GET"
                            path="/leaves/import-template"
                            scope="leaves:manage"
                            desc="[Excel Import] Download sample Excel template (.xlsx) for bulk employee leave balance allocation."
                            resp={`/* Returns binary file attachment: leave_import_template.xlsx */`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/leaves/preview-import-excel"
                            scope="leaves:manage"
                            desc="[Excel Import] Preview and validate Excel file containing employee leave balance allocations before committing."
                            params={[
                                { name: 'year', type: 'number', desc: 'Target year for leave allocation (Default: current year)' },
                            ]}
                            bodyFields={[
                                { name: 'file', type: 'file', desc: 'Excel spreadsheet file (.xlsx / .xls)', required: true },
                            ]}
                            resp={`{\n  "success": true,\n  "summary": {\n    "totalRows": 25,\n    "validRows": 24,\n    "errorRows": 1\n  },\n  "preview": [\n    {\n      "rowIndex": 2,\n      "email": "john.doe@company.com",\n      "employeeName": "John Doe",\n      "allocations": [\n        { "leaveType": "Casual Leave", "allocated": 12 },\n        { "leaveType": "Sick Leave", "allocated": 10 }\n      ],\n      "isValid": true,\n      "errors": []\n    }\n  ]\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/leaves/import-excel"
                            scope="leaves:manage"
                            desc="[Excel Import] Execute bulk import of employee leave balance allocations from validated Excel file."
                            params={[
                                { name: 'year', type: 'number', desc: 'Target year for leave allocation (Default: current year)' },
                            ]}
                            bodyFields={[
                                { name: 'file', type: 'file', desc: 'Excel spreadsheet file (.xlsx / .xls)', required: true },
                            ]}
                            resp={`{\n  "success": true,\n  "importedCount": 24,\n  "message": "Successfully imported leave balances for 24 employees."\n}`}
                            searchQuery={search}
                        />

                        {/* Leave Requests Excel Import */}
                        <Endpoint
                            method="GET"
                            path="/leaves/download-requests-import-template"
                            scope="leaves:manage"
                            desc="[Excel Import] Download sample Excel template (.xlsx) for bulk leave request import (Email, Leave Type, From Date, To Date, Half Day, Reason)."
                            resp={`/* Returns binary file attachment: leave_requests_import_template.xlsx */`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/leaves/preview-import-requests-excel"
                            scope="leaves:manage"
                            desc="[Excel Import] Preview and validate Excel file containing employee leave requests before importing. Each row is reported as CREATE, UPDATE (same employee + From/To date as an existing leave) or UNCHANGED."
                            bodyFields={[
                                { name: 'file', type: 'file', desc: 'Excel spreadsheet file (.xlsx / .xls)', required: true },
                            ]}
                            resp={`{\n  "success": true,\n  "summary": {\n    "totalRows": 15,\n    "validRows": 15,\n    "errorRows": 0\n  },\n  "preview": [\n    {\n      "rowIndex": 2,\n      "email": "rahul.verma@company.com",\n      "leaveType": "Casual Leave",\n      "fromDate": "2026-09-20",\n      "toDate": "2026-09-22",\n      "days": 3,\n      "isHalfDay": false,\n      "reason": "Family Function",\n      "isValid": true,\n      "errors": []\n    }\n  ]\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/leaves/import-requests-excel"
                            scope="leaves:manage"
                            desc="[Excel Import] Bulk import leave requests from Excel file. The Status column (PENDING / APPROVED / REJECTED / CANCELLED) sets each request's status; APPROVED rows deduct leave balance. A row matching an existing leave (same employee + From/To date) updates it and re-adjusts the balance instead of creating a duplicate."
                            bodyFields={[
                                { name: 'file', type: 'file', desc: 'Excel spreadsheet file (.xlsx / .xls)', required: true },
                            ]}
                            resp={`{\n  "success": true,\n  "importedCount": 15,\n  "createdCount": 12,\n  "updatedCount": 3,\n  "unchangedCount": 0,\n  "message": "Successfully imported 15 leave request(s) (12 created, 3 updated)"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Payroll */}
                {showSection('PAYROLL') && (
                    <Section title="Payroll & Salary Processing" badge="Finance">
                        <Endpoint
                            method="GET"
                            path="/payroll/records"
                            scope="payroll:read"
                            desc="List monthly processed payroll records."
                            params={[
                                { name: 'month', type: 'number', desc: '1-12', required: true },
                                { name: 'year', type: 'number', desc: 'e.g. 2024', required: true },
                            ]}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/payroll/run"
                            scope="payroll:manage"
                            desc="Calculate and generate monthly payroll records for organization."
                            body={`{\n  "month": 6,\n  "year": 2024\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/payroll/payslip/:employeeId/:year/:month"
                            scope="payroll:read"
                            desc="Get detailed breakdown payslip for employee."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/payroll/my/payslips"
                            scope="payroll:read"
                            desc="Get all historical payslips for logged-in user."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/payroll/salaries/:employeeId"
                            scope="payroll:manage"
                            desc="Assign / update employee CTC breakdown (Basic, HRA, Allowances, PF, ESI)."
                            body={`{\n  "ctc": 600000,\n  "basicSalary": 25000,\n  "hra": 12500\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Overtime */}
                {showSection('OVERTIME') && (
                    <Section title="Overtime Management" badge="Compensation">
                        <Endpoint
                            method="GET"
                            path="/overtime/policy"
                            scope="overtime:read"
                            desc="Get organization overtime calculation policy."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PUT"
                            path="/overtime/policy"
                            scope="overtime:manage"
                            desc="Update overtime policy rates and approval threshold."
                            body={`{\n  "hourlyMultiplier": 1.5,\n  "requireApproval": true\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/overtime/requests"
                            scope="overtime:read"
                            desc="List employee overtime claim requests."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/overtime/requests/:id"
                            scope="overtime:manage"
                            desc="Approve or reject overtime claim request."
                            body={`{\n  "status": "APPROVED",\n  "remarks": "Verified overtime hours"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Expenses */}
                {showSection('EXPENSES') && (
                    <Section title="Expense Claims & Reimbursement" badge="Expenses">
                        <Endpoint
                            method="GET"
                            path="/expenses/my"
                            scope="expenses:read"
                            desc="Get current user's submitted expense claims."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/expenses"
                            scope="expenses:write"
                            desc="Submit new expense claim with category and receipt."
                            body={`{\n  "title": "Client Lunch Meeting",\n  "amount": 1500,\n  "categoryId": "uuid",\n  "date": "2024-06-10"\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/expenses/:id/status"
                            scope="expenses:manage"
                            desc="Approve or reject expense claim."
                            body={`{\n  "status": "APPROVED",\n  "adminNotes": "Receipt validated"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Organization & Setup */}
                {showSection('ORGANIZATION') && (
                    <Section title="Organization & Structure" badge="Settings">
                        <Endpoint
                            method="GET"
                            path="/organizations/current"
                            scope="org:read"
                            desc="Get active organization profile, branding, and status."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/organizations/current"
                            scope="org:manage"
                            desc="Update organization branding, address, tax IDs."
                            body={`{\n  "name": "WefikHR Enterprise Inc",\n  "address": "Financial District, Mumbai"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* RBAC & Roles */}
                {showSection('RBAC') && (
                    <Section title="Roles & Access Control (RBAC)" badge="Security">
                        <Endpoint
                            method="GET"
                            path="/rbac/roles"
                            scope="rbac:read"
                            desc="List custom organizational roles and permission matrix."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/rbac/roles"
                            scope="rbac:manage"
                            desc="Create custom organizational role with permissions."
                            body={`{\n  "name": "Payroll Specialist",\n  "permissions": ["payroll:read", "payroll:manage"]\n}`}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PATCH"
                            path="/rbac/users/:userId/role"
                            scope="rbac:manage"
                            desc="Assign role to user account."
                            body={`{\n  "roleId": "uuid"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Documents */}
                {showSection('DOCUMENTS') && (
                    <Section title="Documents Management" badge="Documents">
                        <Endpoint
                            method="GET"
                            path="/documents/employee/:employeeId"
                            scope="documents:read"
                            desc="Get uploaded documents for employee (Offer letter, ID proof, Payslips)."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/documents/employee/:employeeId"
                            scope="documents:write"
                            desc="Attach document metadata to employee profile."
                            body={`{\n  "title": "Aadhar Card",\n  "category": "IDENTIFICATION",\n  "fileUrl": "https://..."\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Custom Fields */}
                {showSection('CUSTOM_FIELDS') && (
                    <Section title="Custom Fields & Attributes" badge="Flexibility">
                        <Endpoint
                            method="GET"
                            path="/custom-fields"
                            scope="custom_fields:read"
                            desc="List defined custom fields for employee profiles."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="POST"
                            path="/custom-fields"
                            scope="custom_fields:manage"
                            desc="Create custom field definition (Text, Number, Date, Select)."
                            body={`{\n  "name": "T-Shirt Size",\n  "key": "tshirt_size",\n  "type": "SELECT",\n  "options": ["S", "M", "L", "XL"]\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Notifications */}
                {showSection('NOTIFICATIONS') && (
                    <Section title="In-App Notifications" badge="Alerts">
                        <Endpoint
                            method="GET"
                            path="/notifications"
                            scope="notifications:read"
                            desc="List in-app notifications for authenticated user."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="PUT"
                            path="/notifications/read-all"
                            scope="notifications:write"
                            desc="Mark all notifications as read."
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Audit Trail */}
                {showSection('AUDIT') && (
                    <Section title="Audit Trail & System Logs" badge="Compliance">
                        <Endpoint
                            method="GET"
                            path="/audit"
                            scope="audit:read"
                            desc="List immutable audit trail events (user actions, edits, security events)."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/audit/entity/:entity/:entityId"
                            scope="audit:read"
                            desc="Get complete audit timeline for a specific record (e.g. Employee UUID)."
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Reports */}
                {showSection('REPORTS') && (
                    <Section title="Reports & Export Engine" badge="Analytics">
                        <Endpoint
                            method="GET"
                            path="/reports/employees/list"
                            scope="reports:read"
                            desc="Export full employee directory dataset."
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/reports/attendance/summary"
                            scope="reports:read"
                            desc="Export monthly attendance summary by employee."
                            params={[
                                { name: 'month', type: 'number', desc: '1-12' },
                                { name: 'year', type: 'number', desc: 'e.g. 2024' },
                            ]}
                            searchQuery={search}
                        />
                        <Endpoint
                            method="GET"
                            path="/reports/payroll/summary"
                            scope="reports:read"
                            desc="Export monthly payroll expenditure and statutory summary."
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Health */}
                {showSection('HEALTH') && (
                    <Section title="System Health & Status" badge="Monitoring">
                        <Endpoint
                            method="GET"
                            path="/health"
                            desc="Check API status, database latency, and system uptime."
                            resp={`{\n  "status": "ok",\n  "timestamp": "2024-06-15T10:00:00.000Z",\n  "database": "connected",\n  "version": "1.0.0"\n}`}
                            searchQuery={search}
                        />
                    </Section>
                )}

                {/* Footer Support */}
                <div className="bg-surface border border-line rounded-xl p-5 text-center text-xs text-fg-muted shadow-xs space-y-1">
                    <p className="font-semibold text-fg-2">WefikHR API Developer Support</p>
                    <p>Have questions or custom webhook requests? Contact engineering at <a href="mailto:support@wefik.in" className="text-brand-600 font-semibold hover:underline">support@wefik.in</a></p>
                </div>

            </div>
        </div>
    );
}