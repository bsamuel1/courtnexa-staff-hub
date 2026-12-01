import type { Department, Shift, Task } from './types';
import { timeToHour } from './helpers';

export const WEEK_DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const WEEK_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const CLUB_LOCATION = 'Calgary Padel Club';
export const DEPARTMENTS: Department[] = ['Member Services', 'Racquet Sports', 'Facility Operations'];
export const AREAS_BY_DEPT: Record<Department, string[]> = {
  'Member Services': ['Main Reception', 'Tennis Desk', 'Fitness Floor'],
  'Racquet Sports': ['Courts 1-2', 'Courts 3-4', 'All Courts'],
  'Facility Operations': ['All Courts', 'Restaurant', 'Maintenance', 'Childcare', 'Event Support'],
};
export const ROLES_BY_DEPT: Record<Department, string[]> = {
  'Member Services': ['Front Desk Lead', 'Member Services', 'Concierge'],
  'Racquet Sports': ['Padel Instructor', 'Head Padel Pro', 'Tennis Pro'],
  'Facility Operations': ['Facility Supervisor', 'Court Attendant', 'Maintenance Tech'],
};

export function dayAt(week: string, offset: number) {
  const date = new Date(week + 'T12:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

export function calendar(week: string, timeZone?: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone, year:'numeric', month:'2-digit', day:'2-digit',
    hour:'2-digit', minute:'2-digit', hourCycle:'h23'}).formatToParts(now);
  const part = (key: string) => parts.find((p) => p.type === key)!.value;
  const today = [part('year'), part('month'), part('day')].join('-');
  const index = Math.round((Date.parse(today) - Date.parse(week)) / 86400000);
  const todayDow = (new Date(today).getUTCDay() + 6) % 7;
  const dates = WEEK_DAYS.map((_, i) => new Date(dayAt(week, i) + 'T12:00:00Z'));
  const label = (index: number, options: Intl.DateTimeFormatOptions) => dates[index].toLocaleDateString('en-US', { ...options, timeZone:'UTC' });
  return {
    numbers: dates.map((date) => date.getUTCDate()),
    dateLabel: (i: number) => label(i, {weekday:'long', month:'short', day:'numeric'}),
    weekLabel: label(0, {month:'short', day:'numeric'}) + ' – ' + label(6, {month:'short', day:'numeric', year:'numeric'}),
    currentWeek: dayAt(today, -todayDow),
    todayDow, today,
    now: { dayIndex: index, hour: Number(part('hour')) + Number(part('minute')) / 60,
      label: now.toLocaleString('en-US', {timeZone, weekday:'long', hour:'numeric', minute:'2-digit'}) },
  };
}

function escapeCalendar(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, '\\$&');
}
function downloadCalendar(events: string[], filename: string) {
  const lines = ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CourtNexa//Staff Hub//EN', ...events,'END:VCALENDAR'];
  const href = URL.createObjectURL(new Blob([lines.join('\r\n') + '\r\n'], {type:'text/calendar;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = href; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
function stamp() { return new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,''); }
export function exportShifts(shifts: Shift[], week: string, timeZone?: string) {
  const events = shifts.flatMap((s) => {
    const day = dayAt(week,s.dayIndex).replace(/-/g,'');
    const time = (value: string) => {
      const mins = Math.round(timeToHour(value) * 60);
      return [Math.floor(mins/60),mins%60,0].map((n) => String(n).padStart(2,'0')).join('');
    };
    const tz = timeZone ? ';TZID=' + timeZone : '';
    return ['BEGIN:VEVENT','UID:'+s.id+'@courtnexa','DTSTAMP:'+stamp(),'DTSTART'+tz+':'+day+'T'+time(s.start),
      'DTEND'+tz+':'+day+'T'+time(s.end),'SUMMARY:'+escapeCalendar(s.role),
      'LOCATION:'+escapeCalendar(s.location + ' · ' + s.area),'DESCRIPTION:'+escapeCalendar(s.notes ?? ''),'END:VEVENT'];
  });
  downloadCalendar(events, 'staff-schedule.ics');
}
export function exportTasks(tasks: Task[]) {
  const events = tasks.filter((t) => t.dueDate).flatMap((t) => ['BEGIN:VEVENT','UID:task-'+t.id+'@courtnexa','DTSTAMP:'+stamp(),
    'DTSTART;VALUE=DATE:'+t.dueDate!.slice(0,10).replace(/-/g,''),'SUMMARY:'+escapeCalendar(t.title),
    'DESCRIPTION:'+escapeCalendar(t.detail),'END:VEVENT']);
  downloadCalendar(events, 'staff-tasks.ics');
}