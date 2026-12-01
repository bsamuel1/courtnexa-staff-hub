import { useState, type DragEvent } from 'react';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/outfit/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import { AlertCircle, CalendarPlus, Check, ListChecks, Plus, Repeat2, Square, Users } from 'lucide-react';
import { CLUB_LOCATION, dayAt, WEEK_DAYS } from './data/calendar';
import { initials, timeToHour } from './data/helpers';
import { useStaffHub } from './data/StaffHubContext';
import type { AvatarTone, Shift, StaffMember } from './data/types';

type Props = {
  rows: { member: StaffMember | null; shifts: Shift[] }[];
  days: number[];
  onOpenStaff: (id: string) => void;
  onOpenShift: (shift: Shift) => void;
  onAdd: (member: StaffMember | null, dayIndex: number) => void;
  onMove: (shiftId: string, employeeId: string | null, dayIndex: number) => void;
  onSwap: (sourceId: string, targetId: string) => void;
  draggedStaffId: string | null;
  onDropStaff: (staffId: string, dayIndex: number, openShiftId?: string) => void;
  selectMode: boolean;
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
};

const avatarColors: Record<AvatarTone, string> = {
  teal: 'from-teal-100 to-teal-200 text-teal-900',
  sky: 'from-sky-100 to-sky-200 text-sky-900',
  violet: 'from-violet-100 to-violet-200 text-violet-900',
  amber: 'from-amber-100 to-amber-200 text-amber-900',
  slate: 'from-slate-100 to-slate-200 text-slate-700',
};

const cardColors: Record<Shift['status'], string> = {
  Scheduled: 'border-teal-200 from-teal-50 to-[#def5ef] text-teal-950 before:bg-teal-500 hover:border-teal-500',
  Open: 'border-amber-200 from-amber-50 to-[#fff0cd] text-amber-950 before:bg-amber-500 hover:border-amber-500',
  Conflict: 'border-rose-200 from-rose-50 to-[#ffe1e3] text-rose-950 before:bg-rose-500 hover:border-rose-500',
};

function clock24(value: string) {
  const minutes = Math.round(timeToHour(value) * 60);
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

function cardAt(event: DragEvent) {
  return event.target instanceof Element
    ? event.target.closest<HTMLElement>('[data-shift-id]')?.dataset.shiftId
    : undefined;
}

export default function StaffScheduleGrid({
  rows, days, onOpenStaff, onOpenShift, onAdd, onMove, onSwap, onDropStaff, draggedStaffId,
  selectMode, selectedIds, onToggleSelect,
}: Props) {
  const { calendar, week, getStaff } = useStaffHub();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const shiftsById = new Map(rows.flatMap(row => row.shifts.map(shift => [shift.id, shift] as const)));
  const daily = days.length === 1;

  function clearDrag() {
    setDraggingId(null);
    setDropTarget(null);
  }

  function canDrop(staffId: string | null, shiftId: string | null, member: StaffMember | null, day: number, targetId?: string) {
    if (selectMode || member?.active === false) return false;
    if (staffId) {
      if (!getStaff(staffId)?.active) return false;
      return member ? member.id === staffId : Boolean(targetId && shiftsById.get(targetId)?.employeeId === null);
    }
    const source = shiftId ? shiftsById.get(shiftId) : undefined;
    if (!source || source.id === targetId) return false;
    if (targetId) return !source.employeeId || getStaff(source.employeeId)?.active !== false;
    return source.employeeId !== (member?.id ?? null) || source.dayIndex !== day;
  }

  function allowDrop(event: DragEvent, member: StaffMember | null, day: number, cellKey: string) {
    const types = event.dataTransfer.types;
    const targetId = cardAt(event);
    const staffId = types.includes('text/staff-id') ? draggedStaffId : null;
    const shiftId = types.includes('text/shift-id') ? draggingId : null;
    if (!canDrop(staffId, shiftId, member, day, targetId)) {
      setDropTarget(null);
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setDropTarget(targetId ? 'shift:' + targetId : cellKey);
  }

  function drop(event: DragEvent, member: StaffMember | null, day: number) {
    event.preventDefault();
    clearDrag();
    const staffId = event.dataTransfer.getData('text/staff-id');
    const shiftId = event.dataTransfer.getData('text/shift-id');
    const targetId = cardAt(event);
    if (!canDrop(staffId, shiftId, member, day, targetId)) return;
    if (staffId) onDropStaff(staffId, day, member ? undefined : targetId);
    else if (targetId) onSwap(shiftId, targetId);
    else onMove(shiftId, member?.id ?? null, day);
  }

  return (
    <div role="region" aria-label="Staff schedule grid" tabIndex={0}
      className="isolate min-w-0 max-w-full overflow-x-auto rounded-[20px] border border-slate-200 bg-white font-inter shadow-sm focus-visible:outline-teal-700">
      <table className={'w-full table-fixed border-separate border-spacing-0 text-left ' + (daily ? '' : 'min-w-[1060px]')}>
        <caption className="sr-only">Staff schedule for {calendar.weekLabel}</caption>
        <colgroup><col className="w-[132px] sm:w-[185px]"/>{days.map(day => <col key={day}/>)}</colgroup>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 z-10 border-b border-r border-slate-200 bg-[#f8fafb]">
              <span className="sr-only">Staff member</span>
            </th>
            {days.map(day => {
              const today = calendar.now.dayIndex === day;
              const hasShifts = rows.some(row => row.shifts.some(s => s.dayIndex === day));
              const weekday = WEEK_DAYS[day][0] + WEEK_DAYS[day].slice(1).toLowerCase();
              return <th scope="col" key={day} data-day-index={day}
                className={'relative border-b border-r border-slate-200 px-3 py-2 align-middle font-medium last:border-r-0 ' +
                  (today ? 'bg-teal-50 text-teal-800 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-teal-500' : 'bg-[#f8fafb] text-slate-700')}>
                <time dateTime={dayAt(week, day)} aria-label={calendar.dateLabel(day)} aria-current={today ? 'date' : undefined}>
                  <span className="block text-xs leading-4">{weekday}</span>
                  <span className="block font-outfit text-base font-bold leading-5 tabular-nums">{String(calendar.numbers[day]).padStart(2, '0')}</span>
                </time>
                {hasShifts && <span aria-hidden="true" title="Shifts scheduled" className="absolute right-3 top-3 h-1.5 w-1.5 rounded-full bg-teal-500 ring-2 ring-teal-100"/>}
              </th>;
            })}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="rowgroup" colSpan={days.length + 1} className="border-b border-teal-100 bg-gradient-to-r from-teal-100 via-teal-50 to-[#f8fafb] px-0 py-1 font-outfit text-xs font-semibold text-teal-900">
              <span className="sticky left-1 inline-flex min-h-5 items-center border-l-[3px] border-teal-500 pl-2.5">{CLUB_LOCATION}</span>
            </th>
          </tr>
          {rows.map(({member, shifts}) => {
            const rowId = member?.id ?? 'open';
            const name = member?.name ?? 'Open shifts';
            const canAdd = !selectMode && member?.active !== false;
            return <tr key={rowId} data-staff-id={rowId}>
              <th scope="row" className="sticky left-0 z-10 border-b border-r border-slate-200 bg-white px-2 py-1 text-left align-middle text-[13px] font-semibold text-charcoal sm:px-3">
                {member ? <button type="button" aria-label={'Open profile for ' + name} title={name} onClick={() => onOpenStaff(member.id)}
                  className="flex min-h-8 w-full items-center gap-2 rounded-lg text-left hover:text-teal-700">
                  <span aria-hidden="true" className={'flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-outfit text-[10px] font-bold ' + avatarColors[member.avatarTone]}>{initials(name)}</span>
                  <span className="min-w-0"><span className="block break-words font-medium leading-tight tracking-tight sm:font-semibold sm:tracking-normal">{name}</span>
                    {!member.active && <span className="block text-[10px] font-normal text-slate-500">Inactive</span>}
                  </span>
                </button> : <span className="flex min-h-8 items-center gap-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-700"><Users aria-hidden="true" size={14}/></span>{name}
                </span>}
              </th>
              {days.map(day => {
                const cellKey = 'cell:' + rowId + ':' + day;
                const cellShifts = shifts.filter(shift => shift.dayIndex === day);
                const date = calendar.dateLabel(day);
                const addLabel = 'Add ' + (member ? 'shift for ' + name : 'open shift') + ' on ' + date;
                return <td key={day} data-day-index={day}
                  onDragOver={event => allowDrop(event, member, day, cellKey)}
                  onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropTarget(null); }}
                  onDrop={event => drop(event, member, day)}
                  className={'group/cell relative border-b border-r border-slate-200 p-1 align-middle last:border-r-0 ' +
                    (dropTarget === cellKey ? 'bg-teal-50 ring-1 ring-inset ring-teal-500' : 'bg-white')}>
                  {cellShifts.length > 0 ? <div className={daily ? 'flex flex-wrap gap-1 pr-6' : 'flex flex-col gap-1'}>
                    {cellShifts.map(shift => {
                      const selected = selectMode && selectedIds.includes(shift.id);
                      const times = clock24(shift.start) + ' – ' + clock24(shift.end);
                      const label = [shift.role, times, name, date, shift.status,
                        shift.checklistInstanceId && 'Checklist attached', shift.recurring && 'Repeats weekly'].filter(Boolean).join(', ');
                      return <button type="button" key={shift.id} data-shift-id={shift.id} draggable={!selectMode}
                        aria-label={label} aria-pressed={selectMode ? selected : undefined} title={shift.conflictReason || label}
                        onClick={() => selectMode ? onToggleSelect(shift.id) : onOpenShift(shift)}
                        onDragStart={event => {
                          event.dataTransfer.setData('text/shift-id', shift.id);
                          event.dataTransfer.effectAllowed = 'move';
                          setDraggingId(shift.id);
                        }}
                        onDragEnd={clearDrag}
                        className={'relative flex min-w-0 flex-col justify-center rounded-[10px] border bg-gradient-to-br py-0.5 pl-2.5 pr-1 text-left before:absolute before:inset-y-1 before:left-[3px] before:w-0.5 before:rounded-full ' +
                          cardColors[shift.status] + (daily ? ' w-full max-w-[230px]' : ' w-full') +
                          (selected || dropTarget === 'shift:' + shift.id ? ' ring-2 ring-teal-600' : '') + (draggingId === shift.id ? ' opacity-50' : '')}>
                        <span className="flex w-full min-w-0 items-center gap-1 font-outfit text-[11px] font-semibold leading-[14px]">
                          {selectMode && (selected ? <Check size={11} aria-hidden="true"/> : <Square size={10} aria-hidden="true"/>)}
                          <span className="truncate">{shift.role}</span>
                        </span>
                        <span className="flex w-full items-center gap-1 font-jetbrains text-[10px] font-medium leading-[13px] tabular-nums">
                          <span className="whitespace-nowrap">{times}</span>
                          {shift.status === 'Conflict' && <AlertCircle aria-label="Conflict" size={10}/>}
                          {shift.checklistInstanceId && <ListChecks aria-label="Checklist attached" size={10}/>}
                          {shift.recurring && <Repeat2 aria-label="Repeats weekly" size={10}/>}
                        </span>
                      </button>;
                    })}
                    {canAdd && <button type="button" aria-label={addLabel} title={addLabel} onClick={() => onAdd(member, day)}
                      className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full border border-teal-200 bg-white text-teal-700 opacity-0 shadow-sm hover:bg-teal-50 focus:opacity-100 group-hover/cell:opacity-100 [@media(hover:none)]:opacity-100">
                      <Plus size={12} aria-hidden="true"/>
                    </button>}
                  </div> : canAdd && <button type="button" aria-label={addLabel} title={addLabel} onClick={() => onAdd(member, day)}
                    className="absolute inset-0 flex items-center justify-center text-teal-700 opacity-0 hover:bg-teal-50 hover:opacity-100 focus:opacity-100 focus-visible:-outline-offset-2">
                    <CalendarPlus size={15} aria-hidden="true"/>
                  </button>}
                </td>;
              })}
            </tr>;
          })}
          {rows.length === 0 && <tr><td colSpan={days.length + 1} className="p-6 text-center text-sm text-slate-500">No staff or open shifts match these filters.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
