'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { Users, ChevronDown, Eye, EyeOff } from 'lucide-react';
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
		<div className="min-h-screen bg-gradient-to-br from-gray-900 via-brand-900 to-gray-900 flex items-center justify-center p-4">
			<div className="w-full max-w-sm">
				<div className="flex items-center gap-2.5 justify-center mb-6">
					<div className="w-9 h-9 bg-brand-600 rounded-md flex items-center justify-center">
						<Users className="w-5 h-5 text-white" />
					</div>
					<div>
						<p className="text-white font-bold text-lg leading-none">WefikHR</p>
						<p className="text-gray-400 text-xs">Enterprise HRMS</p>
					</div>
				</div>

				<div className="bg-white rounded shadow p-6">
					<h2 className="text-xl font-bold text-gray-700 mb-1 text-center">Sign in</h2>

					<form onSubmit={handleSubmit} className="space-y-4 mt-6">

						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">Email</label>
							<Input type="email" value={email} onChange={e => setEmail(e.target.value)} required

								placeholder="you@company.com" />
						</div>
						<div>
							<label className="block text-xs font-medium text-gray-700 mb-1">Password</label>
							<div className="relative">
								<Input type={showPassword ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} required
									className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
									placeholder="••••••••" />
								<button
									type="button"
									onClick={() => setShowPassword(!showPassword)}
									className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
								>
									{showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
								</button>
							</div>
							<div className="flex justify-end mt-1.5">
								<button
									type="button"
									onClick={() => router.push('/forgot-password')}
									className="text-xs text-brand-600 hover:text-brand-700 hover:underline font-medium focus:outline-none transition-colors"
								>
									Forgot password?
								</button>
							</div>
						</div>
						<Button
							disabled={loading}
							loading={loading}
							label={loading ? 'Signing in…' : 'Sign in'}
							type="submit"
							className='text-white w-full mt-8 py-2.5'
						/>

					</form>

					{/* Demo accounts — only visible in dev mode */}
					{isDev && DEMOS.length > 0 && (
						<div className="mt-4 pt-4 border-t border-gray-100">
							<button onClick={() => setShowDemo(d => !d)}
								className="w-full flex items-center justify-between text-[10px] text-gray-400 font-semibold uppercase tracking-wider mb-2 hover:text-gray-600 transition-colors">
								<span>Demo Accounts</span>
								<ChevronDown className={`w-3 h-3 transition-transform ${showDemo ? 'rotate-180' : ''}`} />
							</button>
							{showDemo && (
								<div className="grid grid-cols-2 gap-1.5">
									{DEMOS.map(d => (
										<button key={d.role} onClick={() => { setEmail(d.email); setPassword(d.pass); }}
											className="text-left px-2.5 py-2 rounded-lg bg-gray-50 hover:bg-brand-50 hover:text-brand-700 border border-gray-100 hover:border-brand-200 transition-all">
											<p className="text-xs font-medium leading-none">{d.role}</p>
											<p className="text-[10px] text-gray-400 mt-0.5 truncate">{d.email}</p>
										</button>
									))}
								</div>
							)}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
