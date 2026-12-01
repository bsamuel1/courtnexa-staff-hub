import React from 'react';
import { request } from '../api';
import {
  Plus, Search, ChevronLeft, ChevronRight, CalendarDays, X, Copy, AlertTriangle, Save,
  FileText, Repeat2, Check, CheckSquare,
  Square, Trash2, Sparkles, ListChecks, LayoutTemplate, UserPlus, Users, Flag,
} from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import type { Department, Shift, StaffMember } from './data/types';
import StaffScheduleGrid from './StaffScheduleGrid';
import {
  dayAt, AREAS_BY_DEPT, CLUB_LOCATION, DEPARTMENTS, ROLES_BY_DEPT, WEEK_DAYS,
} from './data/calendar';
import { nextId, timeToHour, type CandidateScore } from './data/helpers';
import {
  Avatar, CenterModalShell, CloseBtn, Field, IconBtn, FilterChip, ModalShell, Select, SlideoutShell, TextArea, TextInput,
} from './shared/ui';

type ViewMode = 'Week' | 'Day';
type Filter = 'All staff' | 'Working' | 'Coverage gaps' | 'Conflicts';
const WEEK_COLUMNS = WEEK_DAYS.map((_, day) => day);

const SchedulingTab: React.FC<{
  onOpenStaff: (id: string) => void;
  detailShiftId: string | null;
  setDetailShiftId: (id: string | null) => void;
}> = ({ onOpenStaff, detailShiftId, setDetailShiftId }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const {
    week, setWeek, notify, shifts, staff, scheduleStatus,
    upsertShift, deleteShift, swapShiftEmployees, duplicateShift,
    bulkUpdateShifts, bulkDeleteShifts, copyShiftsToDay, copyDepartmentToDepartment,
    getPublishDiff, publishSchedule, saveScheduleTemplate, applyScheduleTemplate,
    assignStaffToOpenShift,
  } = useStaffHub();

  const [view, setView] = React.useState<ViewMode>('Week');
  const [dayIndex, setDayIndex] = React.useState(calendar.todayDow);
  function navigate(step: number) {
    const next = dayIndex + step;
    if (view === 'Week' || next < 0 || next > 6) setWeek(dayAt(week, 7*step));
    if (view === 'Day') setDayIndex((next + 7) % 7);
    setSelectedIds([]);
  }
  const [query, setQuery] = React.useState('');
  const [filter, setFilter] = React.useState<Filter>('All staff');
  const [addOpen, setAddOpen] = React.useState<{ dayIndex: number; employeeId?: string; editing?: Shift } | null>(null);
  const [templatesOpen, setTemplatesOpen] = React.useState(false);
  const [selectMode, setSelectMode] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [copyModal, setCopyModal] = React.useState<'day' | 'department' | 'selected' | null>(null);
  const [publishReviewOpen, setPublishReviewOpen] = React.useState(false);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [draggedStaffId, setDraggedStaffId] = React.useState<string | null>(null);

  const totals = React.useMemo(() => {
    const scheduled = shifts.filter((s) => s.employeeId).reduce((a, s) => a + s.hours, 0);
    const labor = shifts.filter((s) => s.employeeId).reduce((a, s) => a + s.cost, 0);
    const staffCount = new Set(shifts.filter((s) => s.employeeId).map((s) => s.employeeId)).size;
    const gaps = shifts.filter((s) => !s.employeeId).length;
    const conflicts = shifts.filter((s) => s.status === 'Conflict').length;
    return { scheduled, labor, staff: staffCount, gaps, conflicts };
  }, [shifts]);

  const pendingDiffCount = getPublishDiff().length;

  const unscheduledStaff = staff.filter((s) => s.active && !shifts.some((sh) => sh.employeeId === s.id));

  const rosterRows = React.useMemo(() => {
    const search = query.trim().toLowerCase();
    const matches = (value: string) => value.toLowerCase().includes(search);
    const visibleShifts = shifts
      .filter(s => view === 'Week' || s.dayIndex === dayIndex)
      .filter(s => filter !== 'Conflicts' || s.status === 'Conflict')
      .sort((a, b) => a.dayIndex - b.dayIndex || timeToHour(a.start) - timeToHour(b.start) || a.id.localeCompare(b.id));
    const byStaff = new Map<string | null, Shift[]>();
    for (const shift of visibleShifts) {
      const row = byStaff.get(shift.employeeId);
      if (row) row.push(shift);
      else byStaff.set(shift.employeeId, [shift]);
    }

    const matchesShift = (s: Shift) => [s.role, s.department, s.area].some(matches);
    const rows: { member: StaffMember | null; shifts: Shift[] }[] = [];
    if (filter !== 'Coverage gaps') {
      for (const member of staff) {
        const assigned = byStaff.get(member.id) ?? [];
        const matchesStaff = [member.name, member.jobTitle, member.department, member.role].some(matches);
        const shown = matchesStaff ? assigned : assigned.filter(matchesShift);
        if (shown.length || (filter === 'All staff' && member.active && matchesStaff)) {
          rows.push({ member, shifts: shown });
        }
      }
    }
    if (filter === 'All staff' || filter === 'Coverage gaps') {
      const open = byStaff.get(null) ?? [];
      const matchesOpen = matches('Open shifts') || matches('Unassigned');
      const shown = matchesOpen ? open : open.filter(matchesShift);
      if (shown.length || (filter === 'All staff' && matchesOpen)) rows.push({ member: null, shifts: shown });
    }
    return rows;
  }, [shifts, staff, query, filter, view, dayIndex]);

  const detailShift = shifts.find((s) => s.id === detailShiftId) ?? null;

  const toggleSelect = (id: string) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const instantAssign = async (staffId: string, di: number, openShiftId?: string) => {
    const member = staff.find((s) => s.id === staffId);
    if (!member?.active) return;
    if (openShiftId) {
      if (await assignStaffToOpenShift(openShiftId, staffId)) setDetailShiftId(openShiftId);
      return;
    }
    const department = member.department;
    const id = nextId('sh');
    const saved = await upsertShift({
      id, employeeId: staffId, department, role: member.jobTitle || ROLES_BY_DEPT[department][0], dayIndex: di,
      start: '9:00 AM', end: '5:00 PM', hours: 8, cost: 8 * 22, location: CLUB_LOCATION,
      area: AREAS_BY_DEPT[department][0], break: '30 min', status: 'Scheduled',
    });
    if (saved) setDetailShiftId(id);
  };

  return (
    <>
      <div className="mb-4">
        <div className="text-[11px] font-black tracking-widest text-[#0D9488] mb-1">STAFF HUB / SCHEDULE</div>
        <div className="flex items-start justify-between gap-6">
          <div>
            <h2 className="font-display font-black text-3xl tracking-tight text-charcoal">Staff schedule</h2>
            <p className="text-sm text-slate-500 mt-1">Build coverage, control labor, and keep every shift accountable.</p>
          </div>
          <div className="flex items-center gap-3 flex-wrap justify-end">
            <button
              onClick={() => setAddOpen({ dayIndex })}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95"
            >
              <Plus className="w-4 h-4" />
              Add shift
            </button>
          </div>
        </div>
      </div>

      {/* Status bar */}
      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 mb-4">
        <div className="grid grid-cols-2 items-center gap-4 sm:grid-cols-3 xl:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
          <div className="col-span-2 flex items-start gap-3 sm:col-span-1">
            <div className="w-7 h-7 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0 mt-0.5">
              <div className="w-2 h-2 rounded-full bg-amber-500" />
            </div>
            <div>
              <div className="text-[11px] font-black tracking-widest text-slate-500 mb-0.5">SCHEDULE STATUS</div>
              <div className="flex items-baseline gap-3">
                <span className="font-display font-black text-2xl text-charcoal">{scheduleStatus}</span>
                {pendingDiffCount > 0 && scheduleStatus === 'Published' && (
                  <span className="text-xs text-amber-600 font-bold">{pendingDiffCount} unpublished change{pendingDiffCount === 1 ? '' : 's'}</span>
                )}
              </div>
            </div>
          </div>
          <StatCell label="SCHEDULED" value={`${totals.scheduled}h`} sub={`${totals.staff} staff`} />
          <StatCell label="EST. LABOR" value={`$${totals.labor.toLocaleString()}`} sub="Assigned shifts" />
          <StatCell label="COVERAGE" value={`${totals.gaps} gaps`} tone={totals.gaps ? 'amber' : 'ok'} sub={totals.gaps ? 'Needs attention' : 'All covered'} />
          <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 xl:col-span-1">
            <StatCell inline label="CONFLICTS" value={`${totals.conflicts}`} tone={totals.conflicts ? 'red' : 'ok'} sub={totals.conflicts ? 'Blocks publish' : 'On track'} />
            <button
              onClick={() => setPublishReviewOpen(true)}
              className="inline-flex shrink-0 items-center gap-2 h-11 px-5 whitespace-nowrap rounded-full bg-charcoal text-white font-bold text-sm hover:opacity-95"
            >
              {scheduleStatus === 'Draft' ? 'Review and publish' : pendingDiffCount > 0 ? 'Review changes' : 'View published'}
            </button>
          </div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-4 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100/70 border border-slate-100">
            {(['Week', 'Day'] as const).map((v) => (
              <button
                key={v}
                onClick={() => {setView(v); setSelectedIds([]);}}
                aria-pressed={view === v}
                className={`h-9 px-6 rounded-full text-sm font-bold transition-all ${
                  view === v ? 'bg-white text-charcoal shadow-sm' : 'text-slate-500 hover:text-charcoal'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="inline-flex flex-wrap items-center gap-2">
            <IconBtn title="Previous" onClick={() => navigate(-1)}>
              <ChevronLeft className="w-4 h-4" />
            </IconBtn>
            <button onClick={() => {setWeek(calendar.currentWeek); setDayIndex(calendar.todayDow); setSelectedIds([]);}} className="h-10 px-4 rounded-full bg-white border border-slate-200 text-sm font-bold text-charcoal hover:bg-slate-50">
              Today
            </button>
            <IconBtn title="Next" onClick={() => navigate(1)}>
              <ChevronRight className="w-4 h-4" />
            </IconBtn>
            <div className="ml-2 inline-flex items-center gap-2 text-sm font-bold text-charcoal">
              <CalendarDays className="w-4 h-4 text-[#0D9488]" />
              {view === 'Week' ? calendar.weekLabel : dateLabel(dayIndex)}
            </div>
          </div>
          <div className="inline-flex items-center gap-2 flex-wrap justify-end">
            <button
              onClick={() => { setSelectMode((v) => !v); setSelectedIds([]); }}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-bold border ${
                selectMode ? 'bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/30' : 'bg-white border-slate-200 text-charcoal hover:bg-slate-50'
              }`}
            >
              {selectMode ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
              Select shifts
            </button>
            <button
              onClick={() => setCopyModal('day')}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-white border border-slate-200 text-sm font-bold text-charcoal hover:bg-slate-50"
            >
              <Copy className="w-4 h-4" />
              Copy
            </button>
            <button
              onClick={() => setTemplatesOpen(true)}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-white border border-slate-200 text-sm font-bold text-charcoal hover:bg-slate-50"
            >
              <LayoutTemplate className="w-4 h-4" />
              Templates
            </button>
            <button
              onClick={() => setSidebarOpen((v) => !v)}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-bold border ${
                sidebarOpen ? 'bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/30' : 'bg-white border-slate-200 text-charcoal hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4" />
              Unscheduled ({unscheduledStaff.length})
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[min(100%,16rem)] flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search staff, role, department, or area"
              placeholder="Search staff, role, department, or area"
              className="w-full h-11 pl-11 pr-4 rounded-full bg-slate-50 border border-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
            />
          </div>
          <div className="inline-flex flex-wrap items-center gap-2">
            <FilterChip active={filter === 'All staff'} onClick={() => setFilter('All staff')}>All staff</FilterChip>
            <FilterChip active={filter === 'Working'} onClick={() => setFilter('Working')}>Working</FilterChip>
            <FilterChip active={filter === 'Coverage gaps'} onClick={() => setFilter('Coverage gaps')} tone="amber">
              {totals.gaps} coverage gaps
            </FilterChip>
            <FilterChip active={filter === 'Conflicts'} onClick={() => setFilter('Conflicts')} tone="red">Conflicts</FilterChip>
          </div>
        </div>
      </div>

      {/* Grid + sidebar */}
      <div className="flex flex-col-reverse items-start gap-4 xl:flex-row">
        <div className="w-full min-w-0 xl:flex-1">
          <StaffScheduleGrid
            rows={rosterRows}
            days={view === 'Week' ? WEEK_COLUMNS : [dayIndex]}
            onOpenStaff={onOpenStaff}
            onOpenShift={s => setDetailShiftId(s.id)}
            onAdd={(member, day) => setAddOpen({ dayIndex: day, employeeId: member?.id ?? '' })}
            onMove={(id, employeeId, day) => bulkUpdateShifts([id], { employeeId, dayIndex: day })}
            onSwap={swapShiftEmployees}
            draggedStaffId={draggedStaffId}
            onDropStaff={instantAssign}
            selectMode={selectMode}
            selectedIds={selectedIds}
            onToggleSelect={toggleSelect}
          />
        </div>

        {sidebarOpen && (
          <UnscheduledSidebar
            staffList={unscheduledStaff}
            onOpenStaff={onOpenStaff}
            onAssign={(staffId) => setAddOpen({ dayIndex, employeeId: staffId })}
            onDragStaff={setDraggedStaffId}
          />
        )}
      </div>

      {selectMode && selectedIds.length > 0 && (
        <BulkActionBar
          count={selectedIds.length}
          onClear={() => setSelectedIds([])}
          onCopy={() => setCopyModal('selected')}
          onDelete={() => { bulkDeleteShifts(selectedIds); setSelectedIds([]); }}
          onBulkEdit={(patch) => { bulkUpdateShifts(selectedIds, patch); setSelectedIds([]); }}
        />
      )}

      {addOpen && (
        <AddShiftModal
          defaultDayIndex={addOpen.dayIndex}
          editing={addOpen.editing}
          defaultEmployeeId={addOpen.employeeId}
          onClose={() => setAddOpen(null)}
          onSave={async (s) => {
            if (await upsertShift(s)) setAddOpen(null);
          }}
        />
      )}

      {detailShift && (
        <ShiftDetailsSlideout
          shift={detailShift}
          onClose={() => setDetailShiftId(null)}
          onEdit={() => {setDetailShiftId(null);setAddOpen({dayIndex: detailShift.dayIndex, editing:detailShift});}}
          onDelete={(id) => { deleteShift(id); setDetailShiftId(null); }}
          onDuplicate={(s) => { duplicateShift(s); setDetailShiftId(null); }}
          onOpenStaff={(id) => { onOpenStaff(id); }}
          onAssign={(staffId) => assignStaffToOpenShift(detailShift.id, staffId)}
        />
      )}

      {templatesOpen && (
        <TemplatesPanel
          onClose={() => setTemplatesOpen(false)}
          onSave={saveScheduleTemplate}
          onApply={applyScheduleTemplate}
        />
      )}

      {copyModal && (
        <CopyModal
          mode={copyModal}
          dayIndex={dayIndex}
          selectedIds={selectedIds}
          shifts={shifts}
          onClose={() => setCopyModal(null)}
          onCopied={()=>{setCopyModal(null); notify('Shifts copied to the draft.');}}
          onCopyDay={(source, target) => copyShiftsToDay(shifts.filter((s) => s.dayIndex === source).map((s) => s.id), target)}
          onCopySelected={async (target) => { const ok = await copyShiftsToDay(selectedIds, target); if(ok) {setSelectedIds([]); setSelectMode(false);} return ok; }}
          onCopyDepartment={(source, target) => copyDepartmentToDepartment(source, target)}
        />
      )}

      {publishReviewOpen && (
        <PublishReviewModal
          onClose={() => setPublishReviewOpen(false)}
          onPublish={async () => { if(await publishSchedule()) setPublishReviewOpen(false); }}
        />
      )}
    </>
  );
};

// ============================================================
//  Unscheduled staff sidebar
// ============================================================

const UnscheduledSidebar: React.FC<{
  staffList: ReturnType<typeof useStaffHub>['staff'];
  onOpenStaff: (id: string) => void;
  onAssign: (staffId: string) => void;
  onDragStaff: (staffId: string | null) => void;
}> = ({ staffList, onOpenStaff, onAssign, onDragStaff }) => (
  <div className="w-full flex-shrink-0 rounded-3xl bg-white border border-slate-100 shadow-sm p-4 xl:sticky xl:top-4 xl:w-64">
    <div className="text-[11px] font-black tracking-widest text-slate-500 mb-1">UNSCHEDULED THIS WEEK</div>
    <div className="text-[11px] text-slate-500 mb-3">Drag to a date in the staff member’s row or onto an open shift.</div>
    <div className="space-y-2">
      {staffList.length === 0 && <div className="text-xs text-slate-400 py-4 text-center">Everyone active has at least one shift.</div>}
      {staffList.map((s) => (
        <div
          key={s.id}
          draggable
          onDragStart={(e) => { e.dataTransfer.setData('text/staff-id', s.id); e.dataTransfer.effectAllowed = 'move'; onDragStaff(s.id); }}
          onDragEnd={() => onDragStaff(null)}
          className="rounded-2xl border border-slate-100 bg-slate-50/60 p-2.5 flex items-center gap-2.5 cursor-grab active:cursor-grabbing hover:border-[#0D9488]/30"
        >
          <button aria-label={'Open profile for ' + s.name} onClick={() => onOpenStaff(s.id)}>
            <Avatar name={s.name} tone={s.avatarTone} size="sm" />
          </button>
          <div className="flex-1 min-w-0">
            <button onClick={() => onOpenStaff(s.id)} className="text-xs font-bold text-charcoal truncate block hover:text-[#0D9488]">{s.name}</button>
            <div className="text-[10px] text-slate-500 truncate">{s.jobTitle}</div>
          </div>
          <button aria-label={'Add shift for ' + s.name} onClick={() => onAssign(s.id)} className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center hover:bg-[#0D9488]/10 flex-shrink-0">
            <UserPlus className="w-3.5 h-3.5 text-[#0D9488]" />
          </button>
        </div>
      ))}
    </div>
  </div>
);

// ============================================================
//  Bulk action bar
// ============================================================

const BulkActionBar: React.FC<{
  count: number;
  onClear: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onBulkEdit: (patch: Partial<Shift>) => void;
}> = ({ count, onClear, onCopy, onDelete, onBulkEdit }) => {
  const [editing, setEditing] = React.useState(false);
  const [area, setArea] = React.useState('');
  const [breakVal, setBreakVal] = React.useState('');

  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[90] rounded-full bg-charcoal text-white shadow-2xl px-3 py-2 flex items-center gap-2">
      <span className="text-sm font-bold px-3">{count} selected</span>
      {editing ? (
        <>
          <input value={area} onChange={(e) => setArea(e.target.value)} placeholder="New area…" className="h-9 px-3 rounded-full bg-white/10 border border-white/20 text-sm text-white placeholder:text-white/40 w-36" />
          <input value={breakVal} onChange={(e) => setBreakVal(e.target.value)} placeholder="New break…" className="h-9 px-3 rounded-full bg-white/10 border border-white/20 text-sm text-white placeholder:text-white/40 w-36" />
          <button
            onClick={() => { const patch: Partial<Shift> = {}; if (area) patch.area = area; if (breakVal) patch.break = breakVal; onBulkEdit(patch); setEditing(false); setArea(''); setBreakVal(''); }}
            className="h-9 px-4 rounded-full bg-[#0D9488] text-white text-sm font-bold"
          >
            Apply
          </button>
        </>
      ) : (
        <button onClick={() => setEditing(true)} className="h-9 px-4 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold">Bulk edit</button>
      )}
      <button onClick={onCopy} className="h-9 px-4 rounded-full bg-white/10 hover:bg-white/20 text-sm font-bold inline-flex items-center gap-1.5">
        <Copy className="w-3.5 h-3.5" /> Copy
      </button>
      <button onClick={onDelete} className="h-9 px-4 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-200 text-sm font-bold inline-flex items-center gap-1.5">
        <Trash2 className="w-3.5 h-3.5" /> Delete
      </button>
      <button onClick={onClear} className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center">
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

// ============================================================
//  Add shift modal
// ============================================================

const AddShiftModal: React.FC<{
  defaultDayIndex: number;
  editing?: Shift;
  defaultEmployeeId?: string;
  onClose: () => void;
  onSave: (s: Shift) => void;
}> = ({ defaultDayIndex, defaultEmployeeId, editing, onClose, onSave }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const { staff, week } = useStaffHub();
  const defaultEmp = defaultEmployeeId ? staff.find((s) => s.id === defaultEmployeeId) : undefined;
  const [dept, setDept] = React.useState<Department>(editing?.department ?? defaultEmp?.department ?? 'Member Services');
  const [employeeId, setEmployeeId] = React.useState<string>(editing ? editing.employeeId ?? '' : defaultEmployeeId ?? staff.find((e) => e.active && e.department === dept)?.id ?? '');
  const [role, setRole] = React.useState(editing?.role ?? (defaultEmp?.jobTitle || ROLES_BY_DEPT[dept][0]));
  const [dayIndex, setDayIndex] = React.useState(defaultDayIndex);
  const [start, setStart] = React.useState(editing?.start ?? '4:00 PM');
  const [end, setEnd] = React.useState(editing?.end ?? '9:00 PM');
  const [area, setArea] = React.useState(editing?.area ?? AREAS_BY_DEPT[dept][0]);
  const [breakVal, setBreakVal] = React.useState(editing?.break ?? '15 minutes, paid');
  const [notes, setNotes] = React.useState(editing?.notes ?? '');
  const [repeatWeekly, setRepeatWeekly] = React.useState(false);
  const [location, setLocation] = React.useState(editing?.location ?? CLUB_LOCATION);

  function changeDepartment(next: Department) {
    setDept(next); setRole(ROLES_BY_DEPT[next][0]); setArea(AREAS_BY_DEPT[next][0]);
    setEmployeeId('');
  }

  const hours = Math.max(0, timeToHour(end) - timeToHour(start));
  const departmentRate = dept === 'Racquet Sports' ? 38 : dept === 'Member Services' ? 22 : 21;
  const roleRates: Record<string,number> = {'Front Desk Lead':24, 'Head Padel Pro':42, 'Facility Supervisor':28};
  const cost = Math.round(hours * (roleRates[role] ?? departmentRate) * 100) / 100;

  const [recommendations, setRecommendations] = React.useState<CandidateScore[]>([]);
  const [suggestionError,setSuggestionError] = React.useState('');
  React.useEffect(() => {
    setRecommendations([]); setSuggestionError('');
    if (employeeId || !hours) return;
    const controller = new AbortController();
    const params = new URLSearchParams({week,department:dept,role,dayIndex:String(dayIndex),start,end});
    if (editing) params.set('shiftId',editing.id);
    const timer = window.setTimeout(async () => {
      try {
        const {candidates} = await request<{candidates:CandidateScore[]}>('recommendations/?'+params,undefined,controller.signal);
        if (!controller.signal.aborted) setRecommendations(candidates.slice(0,4));
      } catch (e) {
        if (!controller.signal.aborted) setSuggestionError(e instanceof Error ? e.message : 'Suggestions unavailable.');
      }
    },250);
    return () => {clearTimeout(timer);controller.abort();};
  }, [week,dept,role,dayIndex,start,end,employeeId,hours,editing?.id]);

  return (
    <ModalShell onClose={onClose}>
      <div className="flex items-start justify-between mb-6">
        <h3 className="font-display font-black text-3xl tracking-tight text-charcoal">{editing ? 'Edit shift' : 'Add a shift'}</h3>
        <CloseBtn onClick={onClose} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field label="Employee">
          <Select value={employeeId} onChange={setEmployeeId}>
            {staff.filter((e) => e.active && (e.department === dept || e.id === employeeId)).map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
            <option value="">— Leave unassigned (open shift)</option>
          </Select>
        </Field>
        <Field label="Role">
          <Select value={role} onChange={setRole}>
            {[...new Set([role,...ROLES_BY_DEPT[dept]])].map((r) => <option key={r} value={r}>{r}</option>)}
          </Select>
        </Field>

        <Field label="Date">
          <Select value={String(dayIndex)} onChange={(v) => setDayIndex(Number(v))}>
            {WEEK_DAYS.map((d, i) => (
              <option key={d} value={i}>{dateLabel(i)}</option>
            ))}
          </Select>
        </Field>
        <Field label="Club location">
          <TextInput value={location} onChange={setLocation} />
        </Field>

        <Field label="Start time">
          <TextInput value={start} onChange={setStart} />
        </Field>
        <Field label="End time">
          <TextInput value={end} onChange={setEnd} />
        </Field>

        <Field label="Assigned area">
          <Select value={area} onChange={setArea}>
            {[...new Set([area,...AREAS_BY_DEPT[dept]])].map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        </Field>
        <Field label="Break">
          <Select value={breakVal} onChange={setBreakVal}>
            {[...new Set([breakVal,'None','15 minutes, paid','30 minutes, paid','30 minutes, unpaid'])].map(b=><option key={b}>{b}</option>)}
          </Select>
        </Field>

        <div className="col-span-2">
          <Field label="Shift notes">
            <TextArea value={notes} onChange={setNotes} rows={3} />
          </Field>
        </div>

        {!editing && <div className="col-span-2 flex items-center gap-2">
          <input id="repeat-weekly" type="checkbox" checked={repeatWeekly} onChange={(e) => setRepeatWeekly(e.target.checked)} className="w-4 h-4 accent-[#0D9488]" />
          <label htmlFor="repeat-weekly" className="text-sm font-bold text-charcoal inline-flex items-center gap-1.5">
            <Repeat2 className="w-4 h-4 text-[#0D9488]" /> Repeat for four weeks
          </label>
        </div>}
        {suggestionError && <p className="col-span-2 text-sm text-red-600">{suggestionError}</p>}
        {!employeeId && recommendations.length > 0 && (
          <div className="col-span-2 rounded-2xl border border-[#0D9488]/20 bg-[#0D9488]/5 p-4">
            <div className="text-[11px] font-black tracking-widest text-[#0D9488] mb-2 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> RECOMMENDED
            </div>
            <div className="space-y-2">
              {recommendations.map((c) => (
                <CandidateRow key={c.staff.id} candidate={c} onPick={() => setEmployeeId(c.staff.id)} />
              ))}
            </div>
          </div>
        )}

        <div className="col-span-2 rounded-2xl bg-[#0D9488]/5 border border-[#0D9488]/10 px-5 py-4 flex items-center justify-between">
          <div className="text-sm font-bold text-slate-500">Estimated shift</div>
          <div className="flex items-center gap-6 text-sm font-bold text-charcoal tabular-nums">
            <span>{hours.toFixed(1)} hours</span>
            <span>${cost.toFixed(2)} labor</span>
          </div>
        </div>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4 flex-wrap">
        <div className="inline-flex items-center gap-2 flex-wrap">
          {DEPARTMENTS.map((d) => (
            <button
              key={d}
              onClick={() => changeDepartment(d)}
              className={`h-9 px-4 rounded-full text-xs font-bold whitespace-nowrap ${dept === d ? 'bg-charcoal text-white' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
            >
              {d}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <button onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100 whitespace-nowrap">Cancel</button>
          <button
            onClick={() =>
              onSave({
                id: editing?.id ?? nextId('sh'),
                employeeId: employeeId || null,
                department: dept,
                role,
                dayIndex,
                start,
                end,
                hours,
                cost,
                location,
                area,
                break: breakVal,
                notes,
                status: 'Scheduled',
                recurring: repeatWeekly ? { frequency: 'Weekly', weeks: 4 } : undefined,
              })
            }
            className="h-11 px-6 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95 whitespace-nowrap"
          >
            {editing ? 'Save changes' : 'Add to draft'}
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

const CandidateRow: React.FC<{ candidate: CandidateScore; onPick: () => void }> = ({ candidate, onPick }) => (
  <button onClick={onPick} className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-white border border-slate-100 hover:border-[#0D9488]/40 text-left">
    <Avatar name={candidate.staff.name} tone={candidate.staff.avatarTone} size="sm" />
    <div className="flex-1 min-w-0">
      <div className="text-sm font-bold text-charcoal">{candidate.staff.name}</div>
      <div className="text-[11px] text-slate-500 truncate">{candidate.reasons.slice(0, 2).join(' · ') || 'Available'}</div>
      {candidate.warnings.length > 0 && <div className="text-[11px] text-amber-600 truncate">{candidate.warnings[0]}</div>}
    </div>
    <span className="text-[10px] font-black text-[#0D9488] bg-[#0D9488]/10 px-2 py-1 rounded-full flex-shrink-0">Assign</span>
  </button>
);

// ============================================================
//  Shift details slideout
// ============================================================

const ShiftDetailsSlideout: React.FC<{
  shift: Shift;
  onClose: () => void;
  onEdit: () => void;
  onDelete: (id: string) => void;
  onDuplicate: (s: Shift) => void;
  onOpenStaff: (id: string) => void;
  onAssign: (staffId: string) => void;
}> = ({ shift, onClose, onEdit, onDelete, onDuplicate, onOpenStaff, onAssign }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const { staff, recommendations: byShift, checklistTemplates, checklistInstances, attachChecklistToShift, removeChecklistFromShift, toggleChecklistItem, flagChecklistIssue, createTaskFromChecklistIssue } = useStaffHub();
  const emp = staff.find((e) => e.id === shift.employeeId);
  const isConflict = shift.status === 'Conflict';
  const isOpen = !shift.employeeId;
  const checklist = checklistInstances.find((c) => c.id === shift.checklistInstanceId);
  const [templatePick, setTemplatePick] = React.useState('');
  const [issueDraft, setIssueDraft] = React.useState<{ itemId: string; text: string; assigneeIds: string[] } | null>(null);
  async function saveIssue(createTask: boolean) {
    if (!checklist || !issueDraft) return;
    const item = checklist.items.find(row => row.id === issueDraft.itemId);
    if (!item) return;
    const issue = issueDraft.text.trim();
    if (item.issue !== issue && !await flagChecklistIssue(checklist.id, item.id, issue)) return;
    if (createTask && !await createTaskFromChecklistIssue(checklist.id, item.id, issueDraft.assigneeIds)) return;
    setIssueDraft(null);
  }

  const recommendations = (byShift[shift.id] ?? []).slice(0,3);

  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-[540px]" ariaLabel="Shift details">
      <div className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div>
            {isConflict && (
              <span className="inline-block text-[10px] font-black tracking-widest bg-red-50 text-red-600 border border-red-200 px-2 py-1 rounded-full mb-2">
                Conflict
              </span>
            )}
            <h3 className="font-display font-black text-3xl tracking-tight text-charcoal">Shift details</h3>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <div className="rounded-2xl border border-slate-200 p-4 flex items-center justify-between mb-4">
          <button onClick={() => emp && onOpenStaff(emp.id)} className="flex items-center gap-3 text-left">
            <Avatar name={emp?.name ?? '?'} tone={emp?.avatarTone} />
            <div>
              <div className="font-bold text-charcoal">{emp?.name ?? 'Unassigned'}</div>
              <div className="text-xs text-slate-500">{shift.role}</div>
            </div>
          </button>
        </div>

        {isOpen && recommendations.length > 0 && (
          <div className="rounded-2xl border border-[#0D9488]/20 bg-[#0D9488]/5 p-4 mb-4">
            <div className="text-[11px] font-black tracking-widest text-[#0D9488] mb-2 inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> RECOMMENDED FOR THIS SHIFT
            </div>
            <div className="space-y-2">
              {recommendations.map((c) => (
                <CandidateRow key={c.staff.id} candidate={c} onPick={() => onAssign(c.staff.id)} />
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 mb-4">
          <SlideRow label="DATE" value={dateLabel(shift.dayIndex)} label2="TIME" value2={`${shift.start} - ${shift.end}`} />
          <SlideRow label="CLUB LOCATION" value={shift.location} label2="ASSIGNED AREA" value2={shift.area} />
          <SlideRow label="BREAK" value={shift.break} label2="ESTIMATED HOURS" value2={`${shift.hours} hours`} />
          <SlideRow label="ESTIMATED LABOR" value={`$${shift.cost.toFixed(2)}`} label2="DEPARTMENT" value2={shift.department} />
        </div>

        <div className="rounded-2xl border border-slate-200 p-4 mb-4">
          <div className="text-[11px] font-black tracking-widest text-slate-500 mb-2 flex items-center gap-2">
            <FileText className="w-3 h-3" /> SHIFT NOTES
          </div>
          <div className="text-sm text-charcoal">{shift.notes || 'No notes for this shift.'}</div>
        </div>

        {/* Checklist */}
        <div className="rounded-2xl border border-slate-200 p-4 mb-4">
          <div className="flex items-center justify-between mb-2">
            <div className="text-[11px] font-black tracking-widest text-slate-500 flex items-center gap-2">
              <ListChecks className="w-3 h-3" /> SHIFT CHECKLIST
            </div>
            {checklist && (
              <span className="text-[11px] font-bold text-[#0D9488]">{checklist.items.filter((i) => i.done).length}/{checklist.items.length} complete</span>
            )}
          </div>
          {!checklist ? (
            <div className="flex items-center gap-2">
              <Select value={templatePick} onChange={setTemplatePick}>
                <option value="">Attach a checklist template…</option>
                {checklistTemplates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </Select>
              <button
                disabled={!templatePick}
                onClick={() => attachChecklistToShift(shift.id, templatePick)}
                className={`h-11 px-4 rounded-full font-bold text-sm flex-shrink-0 ${templatePick ? 'bg-charcoal text-white' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
              >
                Attach
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden mb-2">
                <div className="h-full bg-[#0D9488] rounded-full transition-all" style={{ width: `${(checklist.items.filter((i) => i.done).length / checklist.items.length) * 100}%` }} />
              </div>
              {checklist.items.map((item) => (
                <div key={item.id} className="rounded-xl border border-slate-100 p-2.5">
                  <div className="flex items-center gap-2.5">
                    <button onClick={() => toggleChecklistItem(checklist.id, item.id)} className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${item.done ? 'bg-[#0D9488] border-[#0D9488]' : 'border-slate-300'}`}>
                      {item.done && <Check className="w-3.5 h-3.5 text-white" />}
                    </button>
                    <span className={`text-sm flex-1 ${item.done ? 'text-slate-400 line-through' : 'text-charcoal'}`}>{item.label}</span>
                    <button
                      onClick={() => setIssueDraft(issueDraft?.itemId === item.id ? null : {
                        itemId: item.id, text: item.issue ?? '', assigneeIds: emp?.active ? [emp.id] : [],
                      })}
                      className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 ${item.issue ? 'bg-red-50 text-red-500' : 'hover:bg-slate-100 text-slate-400'}`}
                      title="Flag an issue"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {item.issue && issueDraft?.itemId !== item.id && (
                    <div className="mt-2 ml-7 text-xs text-red-600 bg-red-50 rounded-lg p-2">{item.issue}</div>
                  )}
                  {issueDraft?.itemId === item.id && (
                    <div className="mt-2 ml-7 space-y-2">
                      <Field label="Issue"><TextInput value={issueDraft.text} onChange={text => setIssueDraft({...issueDraft, text})} placeholder="What's wrong?" /></Field>
                      <details className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
                        <summary className="cursor-pointer font-bold text-slate-600">Task assignees ({issueDraft.assigneeIds.length})</summary>
                        <fieldset className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1">
                          <legend className="sr-only">Task assignees</legend>
                          {staff.filter(person => person.active).map(person => <label key={person.id} className="flex items-center gap-2 py-1">
                            <input type="checkbox" className="accent-teal-700" checked={issueDraft.assigneeIds.includes(person.id)} onChange={event => {
                              const ids = event.target.checked ? [...issueDraft.assigneeIds, person.id] : issueDraft.assigneeIds.filter(id => id !== person.id);
                              setIssueDraft({...issueDraft, assigneeIds: ids});
                            }} />{person.name}
                          </label>)}
                        </fieldset>
                      </details>
                      <div className="flex flex-wrap items-center gap-2">
                        <button type="button" disabled={!issueDraft.text.trim() && !item.issue} onClick={() => void saveIssue(false)}
                          className="h-8 px-3 rounded-full bg-red-500 disabled:opacity-50 text-white text-xs font-bold">
                          {item.issue && !issueDraft.text.trim() ? 'Clear issue' : 'Flag issue'}
                        </button>
                        <button type="button" disabled={!issueDraft.text.trim()} onClick={() => void saveIssue(true)}
                          className="h-8 px-3 rounded-full bg-slate-100 disabled:opacity-50 text-charcoal text-xs font-bold">Create task</button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
              <button onClick={() => removeChecklistFromShift(shift.id)} className="text-xs font-bold text-slate-400 hover:text-red-500 mt-1">Remove checklist</button>
            </div>
          )}
        </div>

        {isConflict && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 mb-4">
            <div className="flex items-center gap-2 text-red-600 font-bold text-sm mb-1">
              <AlertTriangle className="w-4 h-4" /> Availability conflict
            </div>
            <div className="text-sm text-red-700/90 leading-relaxed">{shift.conflictReason}</div>
            <div className="mt-3 text-[11px] text-red-600/80">Resolve this conflict before publishing the schedule.</div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 mt-4 flex-wrap">
          <button onClick={() => onDelete(shift.id)} className="text-sm font-bold text-red-500 hover:text-red-600 whitespace-nowrap">Delete</button>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            <button onClick={() => onDuplicate(shift)} className="h-11 px-4 rounded-full border border-slate-200 text-charcoal font-bold text-sm hover:bg-slate-50 whitespace-nowrap">
              Duplicate shift
            </button>
            <button
              onClick={onEdit}
              className="h-11 px-5 rounded-full bg-teal-700 text-sm font-bold text-white"
            >
              Edit shift
            </button>
          </div>
        </div>
      </div>
    </SlideoutShell>
  );
};

// ============================================================
//  Copy modal — day / department / selected
// ============================================================

const CopyModal: React.FC<{
  mode: 'day' | 'department' | 'selected';
  dayIndex: number;
  selectedIds: string[];
  shifts: Shift[];
  onClose: () => void;
  onCopied: () => void;
  onCopyDay: (source: number, target: number) => Promise<boolean>;
  onCopySelected: (target: number) => Promise<boolean>;
  onCopyDepartment: (source: Department, target: Department) => Promise<boolean>;
}> = ({ mode: initialMode, dayIndex, selectedIds, shifts, onClose, onCopied, onCopyDay, onCopySelected, onCopyDepartment }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const [mode, setMode] = React.useState(initialMode);
  const [sourceDay, setSourceDay] = React.useState(dayIndex);
  const [targetDay, setTargetDay] = React.useState((dayIndex + 1) % 7);
  const [sourceDept, setSourceDept] = React.useState<Department>('Member Services');
  const [targetDept, setTargetDept] = React.useState<Department>('Racquet Sports');

  const run = async () => {
    const saved = mode === 'day' ? await onCopyDay(sourceDay,targetDay)
      : mode === 'selected' ? await onCopySelected(targetDay) : await onCopyDepartment(sourceDept,targetDept);
    if (saved) onCopied();
  };

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-md" ariaLabel="Copy shifts">
      <div className="flex items-start justify-between mb-6">
        <h3 className="font-display font-black text-2xl tracking-tight text-charcoal">Copy shifts</h3>
        <CloseBtn onClick={onClose} />
      </div>

      <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 mb-5">
        {(['day', 'department', 'selected'] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`h-9 px-4 rounded-full text-xs font-bold capitalize ${mode === m ? 'bg-white text-charcoal shadow-sm' : 'text-slate-500'}`}>
            {m === 'day' ? 'Copy day' : m === 'department' ? 'Copy department' : `Selected (${selectedIds.length})`}
          </button>
        ))}
      </div>

      {mode === 'day' && (
        <div className="space-y-4">
          <Field label="Copy shifts from">
            <Select value={String(sourceDay)} onChange={(v) => setSourceDay(Number(v))}>
              {WEEK_DAYS.map((d, i) => <option key={d} value={i}>{dateLabel(i)} ({shifts.filter((s) => s.dayIndex === i).length} shifts)</option>)}
            </Select>
          </Field>
          <Field label="Copy to">
            <Select value={String(targetDay)} onChange={(v) => setTargetDay(Number(v))}>
              {WEEK_DAYS.map((d, i) => <option key={d} value={i}>{dateLabel(i)}</option>)}
            </Select>
          </Field>
        </div>
      )}

      {mode === 'department' && (
        <div className="space-y-4">
          <Field label="Copy pattern from">
            <Select value={sourceDept} onChange={(v) => setSourceDept(v as Department)}>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
          </Field>
          <Field label="Into">
            <Select value={targetDept} onChange={(v) => setTargetDept(v as Department)}>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </Select>
          </Field>
          <p className="text-xs text-slate-500">Creates open shifts in the target department using the source's day/time pattern. Staff must be assigned afterward.</p>
        </div>
      )}

      {mode === 'selected' && (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{selectedIds.length} shift{selectedIds.length === 1 ? '' : 's'} selected on the grid.</p>
          <Field label="Copy to">
            <Select value={String(targetDay)} onChange={(v) => setTargetDay(Number(v))}>
              {WEEK_DAYS.map((d, i) => <option key={d} value={i}>{dateLabel(i)}</option>)}
            </Select>
          </Field>
        </div>
      )}

      <div className="mt-6 flex items-center justify-end gap-3">
        <button onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100">Cancel</button>
        <button
          disabled={mode === 'selected' && selectedIds.length === 0}
          onClick={run}
          className={`h-11 px-6 rounded-full font-bold text-sm shadow-sm ${mode === 'selected' && selectedIds.length === 0 ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95'}`}
        >
          Copy
        </button>
      </div>
    </CenterModalShell>
  );
};

// ============================================================
//  Templates panel — save / apply saved schedule templates
// ============================================================

const TemplatesPanel: React.FC<{ onClose: () => void; onSave: (name: string) => Promise<boolean>; onApply: (id: string) => Promise<boolean> }> = ({ onClose, onSave, onApply }) => {
  const { scheduleTemplates, notify } = useStaffHub();
  const [name, setName] = React.useState('');
  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-md" ariaLabel="Schedule templates">
      <div className="p-6">
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="text-[11px] font-black tracking-widest text-[#0D9488]">SCHEDULING</div>
            <h3 className="font-display font-black text-2xl tracking-tight text-charcoal mt-1">Saved templates</h3>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <div className="rounded-2xl border border-slate-200 p-4 my-5">
          <div className="text-xs font-bold text-slate-600 mb-2">Save the current week as a template</div>
          <div className="flex items-center gap-2">
            <TextInput value={name} onChange={setName} placeholder="e.g. Summer week" />
            <button
              disabled={!name.trim()}
              onClick={async () => { if(await onSave(name)) {setName(''); notify('Schedule template saved.');} }}
              className={`h-11 px-4 rounded-full font-bold text-sm flex-shrink-0 inline-flex items-center gap-1.5 ${name.trim() ? 'bg-charcoal text-white' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
            >
              <Save className="w-4 h-4" /> Save
            </button>
          </div>
        </div>

        <div className="text-[11px] font-black tracking-widest text-slate-500 mb-2">TEMPLATES ({scheduleTemplates.length})</div>
        <div className="space-y-2">
          {scheduleTemplates.map((t) => (
            <div key={t.id} className="rounded-xl border border-slate-100 p-3 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-charcoal">{t.name}</div>
                <div className="text-[11px] text-slate-500">{t.shifts.length} shifts · saved {t.savedAt}</div>
              </div>
              <button onClick={async () => {if(await onApply(t.id)) {onClose();notify('Template shifts added to this draft.');}}} className="h-9 px-4 rounded-full bg-[#0D9488]/10 text-[#0D9488] font-bold text-xs">Apply</button>
            </div>
          ))}
        </div>
      </div>
    </SlideoutShell>
  );
};

// ============================================================
//  Publish review modal — diff, notify preview, confirm
// ============================================================

const PublishReviewModal: React.FC<{ onClose: () => void; onPublish: () => void }> = ({ onClose, onPublish }) => {
  const { getPublishDiff, staffName, scheduleStatus, shifts, unpublishSchedule } = useStaffHub();
  const changes = getPublishDiff();
  const blockingConflicts = shifts.filter((s) => s.status === 'Conflict').length;
  const affected = new Map<string, string[]>();
  for (const c of changes) {
    if (c.kind === 'removed' || !c.shift.employeeId) continue;
    const name = staffName(c.shift.employeeId);
    affected.set(name, [...(affected.get(name) ?? []), c.summary]);
  }

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-xl" ariaLabel="Review and publish">
      <div className="flex items-start justify-between mb-1">
        <div>
          <div className="text-[11px] font-black tracking-widest text-[#0D9488]">SCHEDULE</div>
          <h3 className="font-display font-black text-2xl tracking-tight text-charcoal mt-1">
            {scheduleStatus === 'Draft' ? 'Review and publish' : 'Changes since last publish'}
          </h3>
        </div>
        <CloseBtn onClick={onClose} />
      </div>

      {blockingConflicts > 0 && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3 mt-4 text-sm text-red-700 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          {blockingConflicts} shift{blockingConflicts === 1 ? '' : 's'} still {blockingConflicts === 1 ? 'has' : 'have'} an unresolved availability conflict. Resolve the flagged shifts before publishing.
        </div>
      )}

      <div className="text-[11px] font-black tracking-widest text-slate-500 mt-5 mb-2">CHANGE SUMMARY ({changes.length})</div>
      <div className="space-y-2 max-h-48 overflow-y-auto mb-5">
        {changes.length === 0 && <div className="text-sm text-slate-400">No changes since the last publish.</div>}
        {changes.map((c, idx) => (
          <div key={idx} className="rounded-xl border border-slate-100 p-3 text-sm flex items-start justify-between gap-3">
            <div>
              <span className="font-bold text-charcoal">{c.shift.employeeId ? staffName(c.shift.employeeId) : c.shift.role}</span>
              <span className="text-slate-500"> — {c.summary}</span>
            </div>
            <span className="text-[10px] font-black tracking-widest px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 flex-shrink-0">{c.kind.replace('-', ' ').toUpperCase()}</span>
          </div>
        ))}
      </div>

      <div className="text-[11px] font-black tracking-widest text-slate-500 mb-2">NOTIFY AFFECTED STAFF ({affected.size})</div>
      <div className="space-y-2 max-h-40 overflow-y-auto mb-5">
        {affected.size === 0 && <div className="text-sm text-slate-400">No one needs to be notified.</div>}
        {[...affected.entries()].map(([name, items]) => (
          <div key={name} className="rounded-xl bg-slate-50 border border-slate-100 p-3">
            <div className="text-sm font-bold text-charcoal">{name}</div>
            <div className="text-xs text-slate-500">{items.join('; ')}</div>
            <div className="text-[11px] text-[#0D9488] font-bold mt-1">Will receive an acknowledgement request</div>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
        <button onClick={onClose} className="h-11 px-5 rounded-full border border-slate-200 text-charcoal font-bold text-sm hover:bg-slate-50">Close</button>
        {scheduleStatus === 'Published' && <button className="text-sm font-bold text-teal-700" onClick={async ()=>{if(await unpublishSchedule()) onClose();}}>Reopen draft</button>}
        <button
          disabled={blockingConflicts > 0 || (changes.length === 0 && scheduleStatus === 'Published')}
          onClick={onPublish}
          className={`inline-flex items-center gap-2 h-11 px-5 rounded-full font-bold text-sm shadow-sm ${changes.length === 0 ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95'}`}
        >
          <Check className="w-4 h-4" /> {scheduleStatus === 'Draft' ? 'Publish schedule' : 'Republish'}
        </button>
      </div>
    </CenterModalShell>
  );
};

// ============================================================
//  Primitives
// ============================================================

const StatCell: React.FC<{ label: string; value: string; sub?: string; tone?: 'ok' | 'amber' | 'red'; inline?: boolean }> = ({ label, value, sub, tone, inline }) => {
  const valueColor = tone === 'amber' ? 'text-amber-600' : tone === 'red' ? 'text-red-600' : 'text-charcoal';
  return (
    <div className={inline ? 'inline-block' : ''}>
      <div className="text-[11px] font-black tracking-widest text-slate-500 mb-0.5">{label}</div>
      <div className={`font-display font-black text-2xl ${valueColor}`}>{value}</div>
      {sub && <div className={`text-xs mt-0.5 ${tone ? valueColor + '/80 opacity-80' : 'text-slate-400'}`}>{sub}</div>}
    </div>
  );
};

const SlideRow: React.FC<{ label: string; value: string; label2: string; value2: string }> = ({ label, value, label2, value2 }) => (
  <div className="grid grid-cols-2 divide-x divide-slate-100">
    <div className="p-4">
      <div className="text-[10px] font-black tracking-widest text-slate-400 mb-1">{label}</div>
      <div className="text-sm font-bold text-charcoal">{value}</div>
    </div>
    <div className="p-4">
      <div className="text-[10px] font-black tracking-widest text-slate-400 mb-1">{label2}</div>
      <div className="text-sm font-bold text-charcoal">{value2}</div>
    </div>
  </div>
);

export default SchedulingTab;
