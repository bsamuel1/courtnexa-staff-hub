import React from 'react';
import { Plus, X } from 'lucide-react';
import type { AvailabilityWindow, Certification, Role, UnavailableWindow } from './data/types';
import { nextId } from './data/helpers';

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ROLES: Role[] = ['Admin', 'Manager', 'Trainer', 'Staff'];
export function allowedRoles(actorRole?: Role) {
  return ROLES.filter(role => role !== 'Admin' || actorRole === 'Admin');
}

export const inputStyle = 'min-w-0 w-full h-10 px-2.5 rounded-xl border border-slate-200 bg-white text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-teal-600/30';
const cardStyle = 'space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3';
const labelStyle = 'block min-w-0 space-y-1 text-xs font-semibold text-slate-600';

function h24(value: string) {
  const match = /^(\d+):(\d\d) (AM|PM)$/i.exec(value);
  if (!match) return '';
  const hours = Number(match[1]) % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  return String(hours).padStart(2, '0') + ':' + match[2];
}

function amPm(hours: number, minutes: number) {
  return (hours % 12 || 12) + ':' + String(minutes).padStart(2, '0') + (hours < 12 ? ' AM' : ' PM');
}

function storedTime(value: string) {
  if (!value) return '';
  const [hours, minutes] = value.split(':').map(Number);
  return amPm(hours, minutes);
}

function hourLabel(value: number) {
  if (value === 24) return 'End of day';
  const total = Math.round(value * 60);
  return amPm(Math.floor(total / 60), total % 60);
}

export function blockedLabel(entry: UnavailableWindow) {
  const limits = [
    entry.beforeHour != null && 'Before ' + hourLabel(entry.beforeHour),
    entry.afterHour != null && 'After ' + hourLabel(entry.afterHour),
  ].filter(Boolean);
  return limits.length ? limits.join(' and ') : 'All day';
}

function LimitTime({ label, value, onChange }: { label: string; value?: number; onChange: (value?: number) => void }) {
  const hours = Array.from({ length: 97 }, (_, i) => i / 4);
  if (value != null && !hours.includes(value)) hours.push(value);
  hours.sort((a,b) => a - b);
  return <label className={labelStyle}>{label}
    <select className={inputStyle} value={value ?? ''} onChange={e => onChange(e.target.value === '' ? undefined : Number(e.target.value))}>
      <option value="">No limit</option>
      {hours.map(hour => <option value={hour} key={hour}>{hourLabel(hour)}</option>)}
    </select>
  </label>;
}

function DayField({ day, onChange }: { day: number; onChange: (d: number) => void }) {
  return <label className={labelStyle}>Day
    <select className={inputStyle} value={day} onChange={e => onChange(Number(e.target.value))}>
      {DAY_LABELS.map((label, index) => <option key={label} value={index}>{label}</option>)}
    </select>
  </label>;
}

function RowHeader({ label, remove }: { label: string; remove: () => void }) {
  return <div className="flex items-center justify-between">
    <strong className="text-xs text-charcoal">{label}</strong>
    <button type="button" aria-label={'Remove ' + label.toLowerCase()} onClick={remove} className="rounded-full p-1.5 hover:bg-slate-200 text-slate-500">
      <X size={15} />
    </button>
  </div>;
}

function AddRow({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 px-3 py-1.5 text-xs font-bold text-teal-700 hover:bg-teal-50">
    <Plus size={14} />{children}
  </button>;
}

function change<T>(rows: T[], index: number, patch: Partial<T>) {
  return rows.map((row, i) => i === index ? {...row, ...patch} : row);
}

export function AvailabilityFields({ rows, onChange }: { rows: AvailabilityWindow[]; onChange: (rows: AvailabilityWindow[]) => void }) {
  return <fieldset className="space-y-2">
    <legend className="font-bold text-charcoal">Weekly availability</legend>
    {rows.map((row, index) => {
      const edit = (patch: Partial<AvailabilityWindow>) => onChange(change(rows, index, patch));
      return <div className={cardStyle} key={index}>
        <RowHeader label={'Availability window ' + (index + 1)} remove={() => onChange(rows.filter((_, i) => i !== index))} />
        <div className="grid grid-cols-2 gap-2 max-[359px]:[&_input]:px-1 sm:grid-cols-3">
          <div className="col-span-2 sm:col-span-1">
            <DayField day={row.dayOfWeek} onChange={dayOfWeek => edit({dayOfWeek})} />
          </div>
          <label className={labelStyle}>Start time<input className={inputStyle} type="time" required value={h24(row.start)} onChange={e => edit({start: storedTime(e.target.value)})} /></label>
          <label className={labelStyle}>End time<input className={inputStyle} type="time" required value={h24(row.end)} onChange={e => edit({end: storedTime(e.target.value)})} /></label>
        </div>
      </div>;
    })}
    <AddRow onClick={() => onChange([...rows, {dayOfWeek: 1, start: '9:00 AM', end: '5:00 PM'}])}>Add availability</AddRow>
  </fieldset>;
}

export function BlockedFields({ rows, onChange }: { rows: UnavailableWindow[]; onChange: (rows: UnavailableWindow[]) => void }) {
  return <fieldset className="space-y-2">
    <legend className="font-bold text-charcoal">Blocked availability</legend>
    {rows.map((row, index) => {
      const edit = (patch: Partial<UnavailableWindow>) => onChange(change(rows, index, patch));
      return <div className={cardStyle} key={index}>
        <RowHeader label={'Blocked window ' + (index + 1)} remove={() => onChange(rows.filter((_, i) => i !== index))} />
        <div className="grid grid-cols-3 gap-2">
          <DayField day={row.dayOfWeek} onChange={dayOfWeek => edit({dayOfWeek})} />
          <LimitTime label="Unavailable before" value={row.beforeHour} onChange={beforeHour => edit({beforeHour})} />
          <LimitTime label="Unavailable after" value={row.afterHour} onChange={afterHour => edit({afterHour})} />
        </div>
        <p className="text-xs text-slate-600">{DAY_LABELS[row.dayOfWeek]} · {blockedLabel(row)}</p>
        <label className={labelStyle}>Reason<input className={inputStyle} value={row.reason} onChange={e => edit({reason: e.target.value})} /></label>
      </div>;
    })}
    <AddRow onClick={() => onChange([...rows, {dayOfWeek: 1, reason: ''}])}>Add blocked window</AddRow>
  </fieldset>;
}

export function CertificationFields({ rows, onChange }: { rows: Certification[]; onChange: (rows: Certification[]) => void }) {
  return <fieldset className="space-y-2">
    <legend className="font-bold text-charcoal">Certifications</legend>
    {rows.map((row, index) => {
      const edit = (patch: Partial<Certification>) => onChange(change(rows, index, patch));
      return <div className={cardStyle} key={row.id}>
        <RowHeader label={'Certification ' + (index + 1)} remove={() => onChange(rows.filter((_, i) => i !== index))} />
        <label className={labelStyle}>Certification name<input className={inputStyle} required value={row.name} onChange={e => edit({name: e.target.value})} /></label>
        <div className="grid grid-cols-2 gap-2">
          <label className={labelStyle}>Status<select className={inputStyle} value={row.status} onChange={e => edit({status: e.target.value as Certification['status']})}>
            {['Current','Expiring soon','Expired'].map(status => <option key={status}>{status}</option>)}
          </select></label>
          <label className={labelStyle}>Expires<input className={inputStyle} value={row.expires || ''} placeholder="Mar 2027" onChange={e => edit({expires: e.target.value})} /></label>
        </div>
      </div>;
    })}
    <AddRow onClick={() => onChange([...rows, {id: nextId('cert'), name:'',status:'Current'}])}>Add certification</AddRow>
  </fieldset>;
}
