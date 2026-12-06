'use client';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';

interface Option {
	value: string;
	label: string;
}

interface MultiSelectProps {
	value: string[];
	onChange: (val: string[]) => void;
	options: Option[];
	placeholder?: string;
	disabled?: boolean;
	className?: string;
	direction?: 'up' | 'down';
}

export default function MultiSelect({
	value,
	onChange,
	options,
	placeholder = 'Select...',
	disabled = false,
	className = '',
	direction = 'down'
}: MultiSelectProps) {
	const [open, setOpen] = useState(false);
	const [mounted, setMounted] = useState(false);
	const [coords, setCoords] = useState({ top: 0, left: 0, width: 0 });
	const ref = useRef<HTMLDivElement>(null);
	const dropdownRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		setMounted(true);
	}, []);

	const updateCoords = () => {
		if (ref.current) {
			const rect = ref.current.getBoundingClientRect();
			setCoords({
				top: rect.bottom,
				left: rect.left,
				width: rect.width
			});
		}
	};

	const handleOpen = () => {
		if (disabled) return;
		if (!open) {
			updateCoords();
			setOpen(true);
		} else {
			setOpen(false);
		}
	};

	useEffect(() => {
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

		document.addEventListener('mousedown', handleClickOutside);
		window.addEventListener('scroll', handleScroll, true);
		return () => {
			document.removeEventListener('mousedown', handleClickOutside);
			window.removeEventListener('scroll', handleScroll, true);
		};
	}, [open]);

	const selectedOptions = options.filter(o => value.includes(o.value));
	const unselectedOptions = options.filter(o => !value.includes(o.value));

	const removeValue = (e: React.MouseEvent, valToRemove: string) => {
		e.stopPropagation();
		onChange(value.filter(v => v !== valToRemove));
	};

	const addValue = (valToAdd: string) => {
		onChange([...value, valToAdd]);
	};

	const dropdownMenu = (
		<div
			ref={dropdownRef}
			style={{ position: 'fixed', top: coords.top + 8, left: coords.left, width: coords.width }}
			className="scrollbar-none z-[9999] bg-white border border-gray-100 rounded-md overflow-hidden max-h-60 overflow-y-auto animate-fade-in origin-top shadow-lg"
		>
			{unselectedOptions.length === 0 ? (
				<div className="px-4 py-2.5 text-sm text-gray-500 text-center">No more options</div>
			) : (
				unselectedOptions.map(o => (
					<div
						key={o.value}
						onClick={() => { addValue(o.value); setOpen(false); }}
						className="px-4 py-2.5 text-sm cursor-pointer transition-colors text-gray-700 hover:bg-gray-50 hover:text-gray-900"
					>
						{o.label}
					</div>
				))
			)}
		</div>
	);

	return (
		<div className={`relative w-full ${className}`} ref={ref}>
			<div
				onClick={handleOpen}
				className={`min-h-[42px] px-3 py-2 rounded-md text-sm w-full bg-white border flex justify-between items-center transition-all ${disabled
					? 'opacity-60 cursor-not-allowed bg-gray-50 border-gray-200'
					: 'cursor-pointer ' + (open ? 'border-brand-500 ring-4 ring-brand-500/10' : 'border-gray-300 hover:border-gray-400')
					}`}
			>
				<div className="flex flex-wrap gap-1.5 flex-1">
					{selectedOptions.length === 0 ? (
						<span className="text-gray-400 py-0.5">{placeholder}</span>
					) : (
						selectedOptions.map(o => (
							<span key={o.value} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-brand-50 text-brand-700 text-xs font-medium">
								{o.label}
								<X
									className="w-3.5 h-3.5 cursor-pointer hover:text-brand-900 transition-colors"
									onClick={(e) => removeValue(e, o.value)}
								/>
							</span>
						))
					)}
				</div>
				<ChevronDown className={`w-4 h-4 text-gray-400 ml-2 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
			</div>

			{open && mounted && createPortal(dropdownMenu, document.body)}
		</div>
	);
}

