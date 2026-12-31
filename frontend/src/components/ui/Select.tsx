'use client';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import Sheet from './Sheet';

interface Option {
	value: string;
	label: string;
}

interface SelectProps {
	value: string;
	onChange: (val: string) => void;
	options: Option[];
	placeholder?: string;
	disabled?: boolean;
	className?: string;
	triggerClassName?: string;
	required?: boolean;
	direction?: 'up' | 'down';
	icon?: React.ReactNode;
	usePortal?: boolean;
}

export default function Select({
	value,
	onChange,
	options,
	placeholder = 'Select...',
	disabled = false,
	className = '',
	triggerClassName,
	required = false,
	direction = 'down',
	icon,
	usePortal = true
}: SelectProps) {
	const [open, setOpen] = useState(false);
	const [mounted, setMounted] = useState(false);
	const [searchQuery, setSearchQuery] = useState('');
	const [coords, setCoords] = useState({ top: 0, bottom: 0, left: 0, width: 0 });
	const [phone, setPhone] = useState(false);
	const [openUpward, setOpenUpward] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const dropdownRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setMounted(true);
	}, []);

	const updateCoords = () => {
		if (ref.current) {
			const rect = ref.current.getBoundingClientRect();
			const spaceBelow = window.innerHeight - rect.bottom;
			const shouldUp = direction === 'up' || (spaceBelow < 240 && rect.top > 240);
			setOpenUpward(shouldUp);
			setCoords({
				top: rect.bottom,
				bottom: window.innerHeight - rect.top,
				left: rect.left,
				width: Math.max(rect.width, 160)
			});
		}
	};

	const handleOpen = () => {
		if (disabled) return;
		setPhone(matchMedia('(max-width: 639px)').matches);
		if (!open) {
			updateCoords();
			setSearchQuery('');
			setOpen(true);
		} else {
			setOpen(false);
		}
	};

	useEffect(() => {
		if (phone) return; // the sheet closes itself
		const handleClickOutside = (event: MouseEvent) => {
			const target = event.target as Node;
			if (open && ref.current && !ref.current.contains(target)) {
				if (dropdownRef.current && dropdownRef.current.contains(target)) {
					return;
				}
				setOpen(false);
			}
		};

		const handleScroll = (event: Event) => {
			if (open) {
				const target = event.target as HTMLElement;
				if (dropdownRef.current && dropdownRef.current.contains(target)) {
					return;
				}
				setOpen(false);
			}
		};

		const handleResize = () => {
			if (open) {
				updateCoords();
			}
		};

		document.addEventListener('mousedown', handleClickOutside);
		window.addEventListener('scroll', handleScroll, true);
		window.addEventListener('resize', handleResize);
		return () => {
			document.removeEventListener('mousedown', handleClickOutside);
			window.removeEventListener('scroll', handleScroll, true);
			window.removeEventListener('resize', handleResize);
		};
	}, [open, direction, phone]);

	const selectedOption = options.find(o => o.value === value);
	const filteredOptions = options.filter(o => o.label.toLowerCase().includes(searchQuery.toLowerCase()));

	const dropdownMenu = (
		<div
			ref={dropdownRef}
			style={
				usePortal
					? openUpward
						? { position: 'fixed', bottom: coords.bottom + 4, left: coords.left, width: coords.width, zIndex: 9999 }
						: { position: 'fixed', top: coords.top + 4, left: coords.left, width: coords.width, zIndex: 9999 }
					: openUpward
						? { bottom: 'calc(100% + 4px)', top: 'auto', width: '100%', zIndex: 40 }
						: { top: 'calc(100% + 4px)', bottom: 'auto', width: '100%', zIndex: 40 }
			}
			className={`${usePortal ? '' : 'absolute left-0'
				} scrollbar-thin bg-surface border border-line rounded-lg overflow-hidden max-h-64 overflow-y-auto animate-slide-down origin-top shadow-lg p-1`}
		>
			{options.length > 8 && (
				<div className="p-1 pb-1.5 -mx-1 -mt-1 mb-1 border-b border-line sticky top-0 bg-surface z-10">
					<div className="relative">
						<Search className="w-3.5 h-3.5 text-fg-subtle absolute left-2.5 top-1/2 -translate-y-1/2" />
						<input
							type="text"
							placeholder="Search..."
							value={searchQuery}
							onChange={(e) => setSearchQuery(e.target.value)}
							className="w-full pl-8 pr-3 py-1.5 text-sm bg-transparent rounded-md focus:outline-none placeholder:text-fg-subtle"
							onClick={(e) => e.stopPropagation()}
						/>
					</div>
				</div>
			)}
			{!required && !searchQuery && (
				<div
					onClick={() => { onChange(''); setOpen(false); }}
					className={`px-2.5 py-2 rounded-md text-sm cursor-pointer transition-colors ${!value ? 'text-fg font-medium bg-surface-3' : 'text-fg-muted hover:bg-surface-3 hover:text-fg'
						}`}
				>
					{placeholder}
				</div>
			)}
			{filteredOptions.length === 0 ? (
				<div className="px-4 py-3 text-sm text-fg-muted text-center">No results found</div>
			) : (
				filteredOptions.map(o => (
					<div
						key={o.value}
						onClick={() => { onChange(o.value); setOpen(false); }}
						className={`px-2.5 py-2 rounded-md text-sm cursor-pointer transition-colors ${value === o.value
							? 'text-brand-700 font-medium bg-brand-50'
							: 'text-fg-2 hover:bg-surface-3 hover:text-fg'
							}`}
					>
						{o.label}
					</div>
				))
			)}
		</div>
	);

	// Phones: the choices come up from the bottom, large enough for a thumb.
	const phoneMenu = (
		<Sheet title={placeholder.replace(/(\.\.\.|…)$/, '')} onClose={() => setOpen(false)}>
			{options.length > 8 && <input type="search" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search" aria-label="Search" className="mb-2 h-12 w-full rounded-full bg-surface-3 px-5 text-fg placeholder:text-fg-muted focus:outline-none focus:ring-2 focus:ring-brand-500" />}
			<ul role="listbox" className="-mx-2">
				{[...(!required && !searchQuery ? [{ value: '', label: placeholder }] : []), ...filteredOptions].map(o => (
					<li key={o.value}><button type="button" role="option" aria-selected={value === o.value} onClick={() => { onChange(o.value); setOpen(false); }}
						className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl px-4 text-left text-[17px] ${value === o.value ? 'bg-pick font-medium text-on-pick' : 'text-fg'}`}>{o.label}{value === o.value && <Check className="h-5 w-5 shrink-0" aria-hidden />}</button></li>
				))}
				{filteredOptions.length === 0 && <li className="px-4 py-8 text-center text-[16px] text-fg-muted">Nothing found</li>}
			</ul>
		</Sheet>
	);

	return (
		<div className={`relative w-full ${className}`} ref={ref}>
			<button
				type="button"
				disabled={disabled}
				aria-haspopup="listbox"
				aria-expanded={open}
				className={`flex items-center justify-between w-full h-[42px] px-3 bg-surface border border-line-strong rounded-md shadow-xs cursor-pointer hover:border-fg-subtle/60 transition-[border-color,box-shadow] ${disabled ? 'opacity-50 cursor-not-allowed' : ''
					} ${open ? '!border-brand-500 ring-[3px] ring-brand-500/15' : ''} ${triggerClassName || ''}`}
				onClick={handleOpen}
			>
				<div className="flex items-center gap-2 overflow-hidden w-full">
					{icon && <span className="text-fg-subtle shrink-0">{icon}</span>}
					<span className={`truncate text-sm ${!selectedOption ? 'text-fg-subtle' : 'text-fg'}`}>
						{selectedOption ? selectedOption.label : placeholder}
					</span>
				</div>
				<ChevronDown className={`w-4 h-4 text-fg-subtle transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
			</button>

			{open && phone && phoneMenu}
			{open && !phone && (
				usePortal && mounted
					? createPortal(dropdownMenu, document.body)
					: dropdownMenu
			)}
		</div>
	);
}

