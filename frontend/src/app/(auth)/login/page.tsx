'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { ChevronDown, Eye, EyeOff } from 'lucide-react';
import AuthShell, { AuthField } from '@/components/auth/AuthShell';
import Input from '@/components/ui/Input';
import { toast } from 'sonner';
import { Button } from '@/components/common/Button';

const isDev = process.env.NEXT_PUBLIC_APP_ENV === 'development';

// Demo accounts from prisma/seed.ts — local development only. NEXT_PUBLIC_APP_ENV is
// inlined at build time, so production bundles contain none of these values.
// No Super Admin entry: that account's credentials never belong in client code.
const DEMOS = isDev
	? [
		{ role: 'Org Admin', email: 'admin@acmecorp.com', pass: 'Admin@123456' },
		{ role: 'HR Manager', email: 'hr@acmecorp.com', pass: 'HRManager@123' },
		{ role: 'Employee', email: 'rahul.v@acmecorp.com', pass: 'Employee@123' },
	]
	: [];

export default function LoginPage() {
	const [email, setEmail] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(false);
	const [showDemo, setShowDemo] = useState(false);
	const [showPassword, setShowPassword] = useState(false);
	const { login, isAuthenticated, loading: authLoading } = useAuth();
	const router = useRouter();

	useEffect(() => {
		if (isAuthenticated && !authLoading) {
			router.replace('/dashboard');
		}
	}, [isAuthenticated, authLoading, router]);

	const handleSubmit = async (e: React.FormEvent) => {
		e.preventDefault();
		setError(''); setLoading(true);
		try {
			await login(email, password);
			router.push('/dashboard');
		} catch (err: any) {
			toast.error(err.response?.data?.message || 'Internal server error');
		} finally {
			setLoading(false);
		}
	};

	return (
		<AuthShell
			eyebrow="Sign in"
			title="Welcome back"
			subtitle="Sign in with your work email to continue."
			footer={isDev && DEMOS.length > 0 ? (
				<div>
					<button onClick={() => setShowDemo(d => !d)}
						className="w-full flex items-center justify-between eyebrow hover:text-fg transition-colors">
						<span>Demo accounts · dev only</span>
						<ChevronDown className={`w-3 h-3 transition-transform ${showDemo ? 'rotate-180' : ''}`} />
					</button>
					{showDemo && (
						<div className="grid grid-cols-3 gap-px mt-3 bg-line border border-line">
							{DEMOS.map(d => (
								<button key={d.role} onClick={() => { setEmail(d.email); setPassword(d.pass); }}
									className="text-left px-3 py-2.5 bg-surface hover:bg-surface-3 transition-colors">
									<p className="text-[13px] text-fg leading-none">{d.role}</p>
									<p className="text-[11px] font-mono text-fg-subtle mt-1 truncate">{d.email}</p>
								</button>
							))}
						</div>
					)}
				</div>
			) : (
				<p className="text-[13px] text-fg-muted">No account yet? Your HR team creates it and shares your first password.</p>
			)}
		>
			<form onSubmit={handleSubmit} className="space-y-5">
				<AuthField label="Work email">
					<Input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email"
						className="h-11" placeholder="you@company.com" />
				</AuthField>
				<AuthField label="Password" aside={
					<button type="button" onClick={() => router.push('/forgot-password')}
						className="text-[13px] text-brand-600 hover:text-brand-700 transition-colors">
						Forgot password?
					</button>
				}>
					<div className="relative">
						<Input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required
							autoComplete="current-password" className="h-11 pr-11" placeholder="••••••••" />
						<button
							type="button"
							onClick={() => setShowPassword(!showPassword)}
							className="absolute inset-y-0 right-0 px-3.5 flex items-center text-fg-subtle hover:text-fg-2 transition-colors"
							aria-label={showPassword ? 'Hide password' : 'Show password'}
						>
							{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
						</button>
					</div>
				</AuthField>
				<Button
					disabled={loading}
					loading={loading}
					label={loading ? 'Signing in…' : 'Sign in'}
					type="submit"
					size="lg"
					className="w-full !mt-7"
				/>
			</form>
		</AuthShell>
	);
}
