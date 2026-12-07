'use client';
import { useMemo } from 'react';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, parse, startOfWeek, getDay } from 'date-fns';
import { enUS } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { Plane, Cake, Star } from 'lucide-react';

const locales = {
  'en-US': enUS,
}

const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek,
  getDay,
  locales,
})

export default function DashboardCalendar({ leaves, birthdays, holidays }: { leaves: any[], birthdays: any[], holidays: any[] }) {
  
  const events = useMemo(() => {
    const list: any[] = [];
    
    // Process holidays
    holidays.forEach(h => {
        list.push({
            title: h.name,
            start: new Date(h.date),
            end: new Date(h.date),
            allDay: true,
            type: 'holiday'
        });
    });

    // Process birthdays
    birthdays.forEach(b => {
        if(b.dob) {
            const dob = new Date(b.dob);
            const thisYearDob = new Date(new Date().getFullYear(), dob.getMonth(), dob.getDate());
            list.push({
                title: `${b.firstName} ${b.lastName}'s Birthday`,
                start: thisYearDob,
                end: thisYearDob,
                allDay: true,
                type: 'birthday'
            });
        }
    });

    // Process leaves
    leaves.forEach(l => {
        list.push({
            title: `${l.isHalfDay ? '(HalfDay) ' : ''}${l.employee?.firstName} ${l.employee?.lastName}`,
            start: new Date(l.fromDate),
            end: new Date(l.toDate),
            allDay: true,
            type: 'leave'
        });
    });

    return list;
  }, [leaves, birthdays, holidays]);

  const EventWrapper = ({ event }: any) => {
    let icon = null;
    let bgColor = 'bg-surface-3';
    let textColor = 'text-fg';

    if (event.type === 'holiday') {
        icon = <Star className="w-3.5 h-3.5" />;
        bgColor = 'bg-blue-600';
        textColor = 'text-white';
    } else if (event.type === 'leave') {
        icon = <Plane className="w-3.5 h-3.5" />;
        bgColor = 'bg-red-600';
        textColor = 'text-white';
    } else if (event.type === 'birthday') {
        icon = <Cake className="w-3.5 h-3.5" />;
        bgColor = 'bg-pink-500';
        textColor = 'text-white';
    }

    return (
        <div className={`flex items-center gap-1.5 ${bgColor} ${textColor} px-2 py-1 rounded-md text-xs font-semibold w-full h-full`}>
            {icon}
            <span className="truncate">{event.title}</span>
        </div>
    );
  };

  return (
    <div className="flex flex-col h-full bg-surface relative">
        <div className="px-6 py-4 border-b border-line bg-gradient-to-r from-surface-2 to-surface flex items-center justify-between shrink-0">
            <p className="text-sm font-semibold text-fg ">My Calendar</p>
        </div>
        <div className="p-4 flex-1 h-[430px] overflow-hidden calendar-override">
            <style jsx global>{`
                .calendar-override .rbc-calendar {
                    font-family: inherit;
                    border: none;
                }
                .calendar-override .rbc-toolbar button {
                    border-radius: 6px;
                    border: 1px solid var(--line);
                    color: var(--fg-2);
                    font-size: 0.875rem;
                    padding: 4px 12px;
                    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
                }
                .calendar-override .rbc-toolbar button:hover {
                    background-color: var(--surface-2);
                }
                .calendar-override .rbc-toolbar button.rbc-active {
                    background-color: var(--fg);
                    color: var(--surface);
                    border-color: var(--fg);
                    box-shadow: inset 0 2px 4px 0 rgba(0,0,0,0.06);
                }
                .calendar-override .rbc-event {
                    background: transparent;
                    padding: 0;
                    border: none;
                }
                .calendar-override .rbc-agenda-view table.rbc-agenda-table {
                    border: 1px solid var(--line);
                }
                .calendar-override .rbc-agenda-view table.rbc-agenda-table thead > tr > th {
                    border-bottom: 1px solid var(--line);
                    padding: 8px 12px;
                    color: var(--fg-muted);
                    font-weight: 600;
                    text-align: left;
                }
                .calendar-override .rbc-agenda-view table.rbc-agenda-table tbody > tr > td {
                    border-top: 1px solid var(--line);
                    padding: 8px 12px;
                }
                .calendar-override .rbc-agenda-date-cell {
                    font-weight: 600;
                    color: var(--fg-2);
                    white-space: nowrap;
                }
            `}</style>
            <Calendar
                localizer={localizer}
                events={events}
                startAccessor="start"
                endAccessor="end"
                defaultView="agenda"
                views={['month', 'week', 'day', 'agenda']}
                components={{
                    event: EventWrapper,
                }}
            />
        </div>
    </div>
  )
}
