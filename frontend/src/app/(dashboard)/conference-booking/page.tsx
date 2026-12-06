'use client';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Loader2, Pencil, Plus, Repeat, X } from 'lucide-react';
import Topbar from '@/components/layout/Topbar';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';

type Booking = {
    id: string;
    date: string; // yyyy-mm-dd
    startTime: string; // HH:mm
    endTime: string;
    reason: string;
    bookedBy: string;
    mine: boolean;
    seriesId: string | null;
    past: boolean;
};

const DAY_START_HOUR = 8; // grid shows 8 AM ...
const DAY_END_HOUR = 24; // ... to midnight (last row is 11 PM - 12 AM)
const ROW_PX = 48;
const FREQUENCIES = [
    { value: '', label: 'Does not repeat' },
    { value: 'DAILY', label: 'Every day' },
    { value: 'WEEKDAYS', label: 'Every weekday (Mon–Fri)' },
    { value: 'WEEKLY', label: 'Every week (same day)' },
    { value: 'MONTHLY', label: 'Every month (same date)' },
];

const ic =
    'w-full px-3 py-2.5 bg-white border border-gray-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-gray-400 text-gray-900';

const pad = (n: number) => String(n).padStart(2, '0');
const toYmd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromYmd = (s: string) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d);
};
const addDays = (s: string, n: number) => {
    const d = fromYmd(s);
    d.setDate(d.getDate() + n);
    return toYmd(d);
};
const mins = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    return h * 60 + m;
};
const fmtTime = (t: string) => {
    const [h, m] = t.split(':').map(Number);
    const ap = h >= 12 && h < 24 ? 'PM' : 'AM';
    const hh = h % 12 === 0 ? 12 : h % 12;
    return `${hh}:${pad(m)} ${ap}`;
};
const fmtLong = (s: string) =>
    fromYmd(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const unwrap = (res: any) => res?.data?.data ?? res?.data;

export default function ConferenceBookingPage() {
    const qc = useQueryClient();
    const { user } = useAuth() as any;
    // HR / Admin may change or cancel anyone's upcoming booking; everyone else only their own.
    const isHr = user?.role === 'ORG_ADMIN' || user?.role === 'HR_MANAGER';
    const canManage = (b: Booking) => !b.past && (b.mine || isHr);
    const today = toYmd(new Date());
    const [tab, setTab] = useState<'calendar' | 'mine'>('calendar');
    const [day, setDay] = useState(today);
    const [modal, setModal] = useState<{ date: string; start: string } | null>(null);
    const [editTarget, setEditTarget] = useState<Booking | null>(null);
    const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
    const [cancelSeries, setCancelSeries] = useState(false);

    const dayQuery = useQuery({
        queryKey: ['conference-bookings', 'day', day],
        queryFn: async () => (unwrap(await api.get('/conference-bookings', { params: { from: day, to: day } })) || []) as Booking[],
    });
    const mineQuery = useQuery({
        queryKey: ['conference-bookings', 'mine'],
        queryFn: async () => (unwrap(await api.get('/conference-bookings/mine')) || []) as Booking[],
        enabled: tab === 'mine',
    });

    const refresh = () => qc.invalidateQueries({ queryKey: ['conference-bookings'] });

    const cancelMutation = useMutation({
        mutationFn: async () => {
            if (!cancelTarget) return;
            return api.delete(`/conference-bookings/${cancelTarget.id}`, {
                params: cancelSeries && cancelTarget.seriesId ? { scope: 'series' } : undefined,
            });
        },
        onSuccess: () => {
            toast.success(cancelSeries ? 'Booking series cancelled' : 'Booking cancelled');
            setCancelTarget(null);
            setCancelSeries(false);
            refresh();
        },
        onError: (e: any) => toast.error(e?.response?.data?.message || 'Could not cancel the booking'),
    });

    const hours = useMemo(
        () => Array.from({ length: DAY_END_HOUR - DAY_START_HOUR }, (_, i) => DAY_START_HOUR + i),
        [],
    );
    const bookings = dayQuery.data || [];

    const openFor = (hour?: number) => {
        const now = new Date();
        let start = hour !== undefined ? hour : Math.min(Math.max(now.getHours() + 1, DAY_START_HOUR), DAY_END_HOUR - 1);
        setModal({ date: day < today ? today : day, start: `${pad(start)}:00` });
    };

    return (
        <div>
            <Topbar title="Conference Booking" breadcrumb={['Workplace', 'Conference Booking']} />
            <div className="p-4 sm:p-6 space-y-5 max-w-7xl mx-auto">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                    <div>
                        <h1 className="text-xl font-bold text-gray-900 tracking-tight">Conference Room</h1>
                        <p className="text-sm text-gray-500 mt-1">See when the conference room is free and book it. No two bookings can overlap.</p>
                    </div>
                    <button
                        type="button"
                        onClick={() => openFor()}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold w-full sm:w-auto"
                    >
                        <Plus className="w-4 h-4" /> Book the room
                    </button>
                </div>

                <div className="flex gap-1 border-b border-gray-200">
                    {(['calendar', 'mine'] as const).map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => setTab(t)}
                            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors ${tab === t ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-gray-800'
                                }`}
                        >
                            {t === 'calendar' ? 'Calendar' : 'My bookings'}
                        </button>
                    ))}
                </div>

                {tab === 'calendar' && (
                    <div className="bg-white border border-gray-100 rounded-lg overflow-hidden">
                        <div className="flex flex-wrap items-center gap-2 p-3 border-b border-gray-100">
                            <button type="button" aria-label="Previous day" onClick={() => setDay(addDays(day, -1))} className="p-2 border border-gray-200 rounded-md hover:bg-gray-50">
                                <ChevronLeft className="w-4 h-4" />
                            </button>
                            <button type="button" aria-label="Next day" onClick={() => setDay(addDays(day, 1))} className="p-2 border border-gray-200 rounded-md hover:bg-gray-50">
                                <ChevronRight className="w-4 h-4" />
                            </button>
                            <button type="button" onClick={() => setDay(today)} className="px-3 py-2 text-sm border border-gray-200 rounded-md hover:bg-gray-50">
                                Today
                            </button>
                            <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} className="px-3 py-2 text-sm border border-gray-200 rounded-md" />
                            <b className="text-sm text-gray-900 ml-1">{fmtLong(day)}</b>
                            <div className="ml-auto flex items-center gap-4 text-xs text-gray-500">
                                <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-indigo-500 inline-block" />Booked</span>
                                <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" />Your booking</span>
                            </div>
                        </div>

                        {dayQuery.isLoading ? (
                            <div className="flex justify-center py-16 text-gray-400"><Loader2 className="w-5 h-5 animate-spin" /></div>
                        ) : dayQuery.isError ? (
                            <p className="text-center py-12 text-sm text-gray-500">Could not load bookings.</p>
                        ) : (
                            <div className="relative grid grid-cols-[76px_1fr]" style={{ height: hours.length * ROW_PX }}>
                                <div>
                                    {hours.map((h) => (
                                        <div key={h} className="text-[11px] text-gray-400 px-2 pt-1 whitespace-nowrap border-b border-gray-100" style={{ height: ROW_PX }}>
                                            {fmtTime(`${pad(h)}:00`)}
                                        </div>
                                    ))}
                                </div>
                                <div className="relative border-l border-gray-100">
                                    {hours.map((h) => (
                                        <button
                                            key={h}
                                            type="button"
                                            onClick={() => openFor(h)}
                                            className="block w-full border-b border-gray-100 hover:bg-indigo-50/60 transition-colors"
                                            style={{ height: ROW_PX }}
                                            aria-label={`Book at ${fmtTime(`${pad(h)}:00`)}`}
                                        />
                                    ))}
                                    {bookings.map((b) => {
                                        const top = ((mins(b.startTime) - DAY_START_HOUR * 60) / 60) * ROW_PX;
                                        const gridPx = hours.length * ROW_PX;
                                        const rawHeight = Math.max(((mins(b.endTime) - mins(b.startTime)) / 60) * ROW_PX, 24);
                                        if (top + rawHeight < 0 || top >= gridPx) return null;
                                        // Keep the block inside the grid: clip anything before the first row or after the last.
                                        const clippedTop = Math.max(top, 0);
                                        const height = Math.max(Math.min(top + rawHeight, gridPx) - clippedTop, 24);
                                        return (
                                            <div
                                                key={b.id}
                                                className={`absolute left-1 right-1 rounded-md px-2.5 py-1.5 text-xs overflow-hidden border-l-[3px] ${b.mine ? 'bg-emerald-50 border-emerald-500' : 'bg-indigo-50 border-indigo-500'
                                                    }`}
                                                style={{ top: clippedTop, height }}
                                                title={`${b.reason} · ${b.bookedBy}`}
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <b className="text-gray-900 truncate">{b.reason}</b>
                                                    {canManage(b) && (
                                                        <span className="flex items-center gap-1.5 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => setEditTarget(b)}
                                                                className="text-gray-500 hover:text-brand-600"
                                                                aria-label="Edit booking"
                                                            >
                                                                <Pencil className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => { setCancelTarget(b); setCancelSeries(false); }}
                                                                className="text-red-500 hover:text-red-700"
                                                                aria-label="Cancel booking"
                                                            >
                                                                <X className="w-3.5 h-3.5" />
                                                            </button>
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="text-gray-500 flex items-center gap-1">
                                                    {fmtTime(b.startTime)}–{fmtTime(b.endTime)} · {b.mine ? 'You' : b.bookedBy}
                                                    {b.seriesId && <Repeat className="w-3 h-3" />}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                        <p className="text-xs text-gray-400 px-4 py-2 border-t border-gray-100">Click an empty hour to book it.</p>
                    </div>
                )}

                {tab === 'mine' && (
                    <MyBookings
                        loading={mineQuery.isLoading}
                        error={mineQuery.isError}
                        bookings={mineQuery.data || []}
                        onCancel={(b) => { setCancelTarget(b); setCancelSeries(false); }}
                        onEdit={(b) => setEditTarget(b)}
                    />
                )}
            </div>

            {modal && (
                <BookingModal
                    initial={modal}
                    today={today}
                    onClose={() => setModal(null)}
                    onBooked={(d) => { setModal(null); setDay(d); refresh(); }}
                />
            )}

            {editTarget && (
                <BookingModal
                    initial={{ date: editTarget.date, start: editTarget.startTime }}
                    editing={editTarget}
                    today={today}
                    onClose={() => setEditTarget(null)}
                    onBooked={(d) => { setEditTarget(null); setDay(d); refresh(); }}
                />
            )}

            {cancelTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="bg-white rounded-xl w-full max-w-md p-6 shadow-xl">
                        <h3 className="text-lg font-bold text-gray-900">Cancel this booking?</h3>
                        <p className="text-sm text-gray-500 mt-1">
                            {cancelTarget.reason} · {fmtLong(cancelTarget.date)}, {fmtTime(cancelTarget.startTime)}–{fmtTime(cancelTarget.endTime)}
                            {!cancelTarget.mine && <> · booked by {cancelTarget.bookedBy}</>}
                        </p>
                        {cancelTarget.seriesId && (
                            <label className="flex items-start gap-2 mt-4 text-sm text-gray-700 cursor-pointer">
                                <input type="checkbox" className="mt-1" checked={cancelSeries} onChange={(e) => setCancelSeries(e.target.checked)} />
                                <span>Also cancel all later bookings in this repeating series</span>
                            </label>
                        )}
                        <div className="flex justify-end gap-3 mt-6">
                            <button type="button" onClick={() => setCancelTarget(null)} className="px-4 py-2 text-sm border border-gray-200 rounded-md hover:bg-gray-50">
                                Keep booking
                            </button>
                            <button
                                type="button"
                                onClick={() => cancelMutation.mutate()}
                                disabled={cancelMutation.isPending}
                                className="px-4 py-2 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md disabled:opacity-60 inline-flex items-center gap-2"
                            >
                                {cancelMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                                Cancel booking
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function MyBookings({
    loading, error, bookings, onCancel, onEdit,
}: { loading: boolean; error: boolean; bookings: Booking[]; onCancel: (b: Booking) => void; onEdit: (b: Booking) => void }) {
    if (loading) return <div className="flex justify-center py-16 text-gray-400"><Loader2 className="w-5 h-5 animate-spin" /></div>;
    if (error) return <p className="text-center py-12 text-sm text-gray-500">Could not load your bookings.</p>;
    if (!bookings.length) {
        return (
            <div className="bg-white border border-gray-100 rounded-lg p-10 text-center">
                <CalendarDays className="w-9 h-9 mx-auto text-gray-300 mb-2" />
                <p className="text-gray-500 text-sm">You have no bookings yet.</p>
            </div>
        );
    }
    const upcoming = bookings.filter((b) => !b.past).sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime));
    const past = bookings.filter((b) => b.past);
    const Table = ({ rows, canCancel }: { rows: Booking[]; canCancel: boolean }) => (
        <div className="bg-white border border-gray-100 rounded-lg overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-100">
                <thead className="bg-gray-50">
                    <tr>
                        {['Date', 'Time', 'Reason', 'Status', ''].map((h) => (
                            <th key={h} className="px-5 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">{h}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {rows.map((b) => (
                        <tr key={b.id}>
                            <td className="px-5 py-3 text-sm text-gray-900 whitespace-nowrap">{fmtLong(b.date)}</td>
                            <td className="px-5 py-3 text-sm text-gray-700 whitespace-nowrap">{fmtTime(b.startTime)}–{fmtTime(b.endTime)}</td>
                            <td className="px-5 py-3 text-sm text-gray-700">
                                {b.reason} {b.seriesId && <Repeat className="w-3.5 h-3.5 inline text-gray-400 ml-1" />}
                            </td>
                            <td className="px-5 py-3">
                                <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${canCancel ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                                    {canCancel ? 'Upcoming' : 'Completed'}
                                </span>
                            </td>
                            <td className="px-5 py-3 text-right">
                                {canCancel && (
                                    <span className="inline-flex items-center gap-4">
                                        <button type="button" onClick={() => onEdit(b)} className="text-sm text-brand-600 hover:text-brand-700 font-medium">Edit</button>
                                        <button type="button" onClick={() => onCancel(b)} className="text-sm text-red-600 hover:text-red-700 font-medium">Cancel</button>
                                    </span>
                                )}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
    return (
        <div className="space-y-6">
            <div>
                <h3 className="text-sm font-bold text-gray-700 mb-2">Upcoming</h3>
                {upcoming.length ? <Table rows={upcoming} canCancel /> : <p className="text-sm text-gray-500">No upcoming bookings.</p>}
            </div>
            {past.length > 0 && (
                <div>
                    <h3 className="text-sm font-bold text-gray-700 mb-2">Past</h3>
                    <Table rows={past} canCancel={false} />
                </div>
            )}
        </div>
    );
}

function BookingModal({
    initial, today, onClose, onBooked, editing,
}: { initial: { date: string; start: string }; today: string; onClose: () => void; onBooked: (date: string) => void; editing?: Booking }) {
    const initEnd = editing
        ? editing.endTime
        : `${pad(Math.min(mins(initial.start) / 60 + 1, 24) | 0)}:${pad(mins(initial.start) % 60)}`;
    const [date, setDate] = useState(initial.date);
    const [start, setStart] = useState(initial.start);
    const [end, setEnd] = useState(initEnd === '24:00' ? '23:59' : initEnd);
    const [reason, setReason] = useState(editing?.reason || '');
    const [freq, setFreq] = useState('');
    const [until, setUntil] = useState(addDays(initial.date, 28));
    const [message, setMessage] = useState('');

    const problem =
        !reason.trim() ? 'Please give a reason for the booking.'
            : mins(end) <= mins(start) ? 'End time must be after start time.'
                : date < today ? 'You cannot book a past date.'
                    : !editing && freq && until < date ? 'The repeat end date must be on or after the booking date.'
                        : '';

    const book = useMutation({
        mutationFn: async () => {
            const body: any = { date, startTime: start, endTime: end, reason: reason.trim() };
            if (editing) return unwrap(await api.patch(`/conference-bookings/${editing.id}`, body));
            if (freq) body.repeat = { frequency: freq, until };
            return unwrap(await api.post('/conference-bookings', body));
        },
        onSuccess: (r: any) => {
            toast.success(editing ? 'Booking updated' : r?.count > 1 ? `${r.count} bookings created` : 'Conference room booked');
            onBooked(date);
        },
        onError: (e: any) => {
            const data = e?.response?.data;
            const m = data?.message;
            setMessage(Array.isArray(m) ? m[0] : typeof m === 'string' ? m : 'Could not create the booking');
        },
    });

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto">
            <div className="bg-white rounded-xl w-full max-w-lg p-6 shadow-xl my-8">
                <div className="flex items-center justify-between mb-4">
                    <h3 className="text-lg font-bold text-gray-900">{editing ? 'Change booking' : 'Book the conference room'}</h3>
                    <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600"><X className="w-5 h-5" /></button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Date *</label>
                        <input type="date" className={ic} value={date} min={today} onChange={(e) => { setDate(e.target.value); setMessage(''); }} />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Start time *</label>
                        <input type="time" step={300} className={ic} value={start} onChange={(e) => { setStart(e.target.value); setMessage(''); }} />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">End time *</label>
                        <input type="time" step={300} className={ic} value={end} onChange={(e) => { setEnd(e.target.value); setMessage(''); }} />
                    </div>
                </div>

                <div className="mt-3">
                    <label className="block text-xs font-semibold text-gray-600 mb-1.5">Reason for booking *</label>
                    <textarea className={ic} rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Client review, interview, team meeting" />
                </div>

                {editing && (
                    <p className="text-xs text-gray-500 mt-2">
                        Booked by {editing.bookedBy}.{editing.seriesId ? ' Only this one booking changes, the rest of the series stays as it is.' : ''}
                    </p>
                )}

                {!editing && (<>
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1.5">Repeat</label>
                            <select className={ic} value={freq} onChange={(e) => { setFreq(e.target.value); setMessage(''); }}>
                                {FREQUENCIES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                            </select>
                        </div>
                        {freq && (
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1.5">Repeat until *</label>
                                <input type="date" className={ic} value={until} min={date} onChange={(e) => { setUntil(e.target.value); setMessage(''); }} />
                            </div>
                        )}
                    </div>
                    {freq && <p className="text-xs text-gray-400 mt-1.5">Up to 12 months or 120 bookings. If any day is already taken, nothing is booked and you will see which days clash.</p>}
                </>)}

                {message && (
                    <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                        <div className="flex items-start gap-2">
                            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
                            <div>
                                <b className="font-semibold whitespace-pre-line">{message}</b>
                            </div>
                        </div>
                    </div>
                )}

                {problem && reason !== '' && <p className="text-xs text-amber-600 mt-3">{problem}</p>}

                <div className="flex justify-end gap-3 mt-6">
                    <button type="button" onClick={onClose} className="px-4 py-2 text-sm border border-gray-200 rounded-md hover:bg-gray-50">Cancel</button>
                    <button
                        type="button"
                        onClick={() => book.mutate()}
                        disabled={!!problem || book.isPending}
                        className="px-4 py-2 text-sm font-semibold text-white bg-brand-600 hover:bg-brand-700 rounded-md disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center gap-2"
                    >
                        {book.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                        {editing ? 'Save changes' : 'Confirm booking'}
                    </button>
                </div>
            </div>
        </div>
    );
}