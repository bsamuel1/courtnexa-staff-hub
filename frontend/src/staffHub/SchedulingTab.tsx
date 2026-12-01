import React from 'react';
import { request } from '../api';
import {
  Plus, Search, ChevronLeft, ChevronRight, CalendarDays, MoreHorizontal, X, Copy, AlertTriangle, Save,
  ChevronDown, ChevronUp, FileText, CalendarOff, Repeat2, Check, ArrowRightLeft, GripVertical, CheckSquare,
  Square, Trash2, Sparkles, ListChecks, Bell, LayoutTemplate, UserPlus, Users, Flag,
} from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import type { TradeCandidate } from './data/StaffHubContext';
import type { Department, Shift, ShiftStatus, TimeOffStatus, TradeRequest, TradeStatus } from './data/types';
import {
  dayAt, AREAS_BY_DEPT, CLUB_LOCATION, DEPARTMENTS, ROLES_BY_DEPT, WEEK_DAYS, WEEK_LONG,
} from './data/calendar';
import { nextId, timeToHour, toDow, type CandidateScore } from './data/helpers';
import {
  Avatar, CenterModalShell, CloseBtn, Field, IconBtn, FilterChip, ModalShell, Select, SlideoutShell, TextArea, TextInput,
} from './shared/ui';

type ViewMode = 'Week' | 'Day';
type Filter = 'All staff' | 'Working' | 'Coverage gaps' | 'Conflicts';
type PanelKind = 'timeoff' | 'trades' | 'acks' | 'templates' | null;

const SchedulingTab: React.FC<{
  onOpenStaff: (id: string) => void;
  focusShiftId?: string | null;
  openPanel?: 'timeoff' | 'trades' | null;
}> = ({ onOpenStaff, focusShiftId, openPanel }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const {
    week, setWeek, notify, shifts, staff, timeOff, trades, acknowledgements, scheduleStatus,
    upsertShift, deleteShift, moveShiftToCell, swapShiftEmployees, duplicateShift,
    bulkUpdateShifts, bulkDeleteShifts, copyShiftsToDay, copyDepartmentToDepartment,
    getPublishDiff, publishSchedule, saveScheduleTemplate, applyScheduleTemplate,
    decideTimeOff, proposeTrade, decideTrade, approveTrade,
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
  const [addOpen, setAddOpen] = React.useState<{ dayIndex: number; department?: Department; employeeId?: string; editing?: Shift } | null>(null);
  const [detailShiftId, setDetailShiftId] = React.useState<string | null>(null);
  const [panel, setPanel] = React.useState<PanelKind>(openPanel ?? null);
  const [tradePropose, setTradePropose] = React.useState<Shift | null>(null);
  const [selectMode, setSelectMode] = React.useState(false);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);
  const [copyModal, setCopyModal] = React.useState<'day' | 'department' | 'selected' | null>(null);
  const [publishReviewOpen, setPublishReviewOpen] = React.useState(false);
  const [sidebarOpen, setSidebarOpen] = React.useState(() => window.innerWidth > 1100);

  React.useEffect(() => {
    if (focusShiftId) setDetailShiftId(focusShiftId);
  }, [focusShiftId]);

  React.useEffect(() => {
    if (openPanel) setPanel(openPanel);
  }, [openPanel]);

  const totals = React.useMemo(() => {
    const scheduled = shifts.filter((s) => s.employeeId).reduce((a, s) => a + s.hours, 0);
    const labor = shifts.filter((s) => s.employeeId).reduce((a, s) => a + s.cost, 0);
    const staffCount = new Set(shifts.filter((s) => s.employeeId).map((s) => s.employeeId)).size;
    const gaps = shifts.filter((s) => !s.employeeId).length;
    const conflicts = shifts.filter((s) => s.status === 'Conflict').length;
    return { scheduled, labor, staff: staffCount, gaps, conflicts };
  }, [shifts]);

  const pendingTimeOffCount = timeOff.filter((t) => t.status === 'Pending').length;
  const openTradeCount = trades.filter((t) => t.status === 'Pending' || t.status === 'Accepted').length;
  const pendingAckCount = acknowledgements.filter((a) => a.status === 'Pending').length;
  const pendingDiffCount = getPublishDiff().length;

  const unscheduledStaff = staff.filter((s) => s.active && !shifts.some((sh) => sh.employeeId === s.id));

  const filteredShifts = React.useMemo(() => {
    let list = shifts;
    if (query) {
      const q = query.toLowerCase();
      list = list.filter((s) => {
        const emp = staff.find((e) => e.id === s.employeeId);
        return (
          (emp?.name.toLowerCase().includes(q) ?? false) ||
          s.role.toLowerCase().includes(q) ||
          s.department.toLowerCase().includes(q) ||
          s.area.toLowerCase().includes(q)
        );
      });
    }
    if (filter === 'Working') list = list.filter((s) => s.employeeId);
    if (filter === 'Coverage gaps') list = list.filter((s) => !s.employeeId);
    if (filter === 'Conflicts') list = list.filter((s) => s.status === 'Conflict');
    return list;
  }, [shifts, staff, query, filter]);

  const detailShift = shifts.find((s) => s.id === detailShiftId) ?? null;

  const toggleSelect = (id: string) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const instantAssign = (staffId: string, department: Department, di: number) => {
    const member = staff.find((s) => s.id === staffId);
    if (!member) return;
    const id = nextId('sh');
    upsertShift({
      id, employeeId: staffId, department, role: ROLES_BY_DEPT[department][0], dayIndex: di,
      start: '9:00 AM', end: '5:00 PM', hours: 8, cost: 8 * 22, location: CLUB_LOCATION,
      area: AREAS_BY_DEPT[department][0], break: '30 min', status: 'Scheduled',
    });
    setDetailShiftId(id);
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
            <HeaderChipBtn onClick={() => setPanel('acks')} icon={<Bell className="w-4 h-4" />} count={pendingAckCount} tone="amber">
              Acknowledgements
            </HeaderChipBtn>
            <HeaderChipBtn onClick={() => setPanel('timeoff')} icon={<CalendarOff className="w-4 h-4" />} count={pendingTimeOffCount} tone="amber">
              Time off
            </HeaderChipBtn>
            <HeaderChipBtn onClick={() => setPanel('trades')} icon={<Repeat2 className="w-4 h-4" />} count={openTradeCount} tone="teal">
              Trades
            </HeaderChipBtn>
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
        <div className="grid grid-cols-6 gap-4 items-center">
          <div className="col-span-2 flex items-start gap-3">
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
          <div className="flex items-center justify-end">
            <StatCell inline label="CONFLICTS" value={`${totals.conflicts}`} tone={totals.conflicts ? 'red' : 'ok'} sub={totals.conflicts ? 'Blocks publish' : 'On track'} />
            <button
              onClick={() => setPublishReviewOpen(true)}
              className="ml-4 inline-flex shrink-0 items-center gap-2 h-11 px-5 whitespace-nowrap rounded-full bg-charcoal text-white font-bold text-sm hover:opacity-95"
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
                onClick={() => setView(v)}
                className={`h-9 px-6 rounded-full text-sm font-bold transition-all ${
                  view === v ? 'bg-white text-charcoal shadow-sm' : 'text-slate-500 hover:text-charcoal'
                }`}
              >
                {v}
              </button>
            ))}
          </div>
          <div className="inline-flex items-center gap-2">
            <IconBtn title="Previous" onClick={() => navigate(-1)}>
              <ChevronLeft className="w-4 h-4" />
            </IconBtn>
            <button onClick={() => {setWeek(calendar.currentWeek); setDayIndex(calendar.todayDow);}} className="h-10 px-4 rounded-full bg-white border border-slate-200 text-sm font-bold text-charcoal hover:bg-slate-50">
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
              onClick={() => setPanel('templates')}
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

        <div className="mt-3 flex items-center gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search staff, role, department, or area"
              className="w-full h-11 pl-11 pr-4 rounded-full bg-slate-50 border border-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
            />
          </div>
          <div className="inline-flex items-center gap-2">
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
      <div className="flex items-start gap-4">
        <div className="flex-1 min-w-0">
          {view === 'Week' ? (
            <WeekGrid
              shifts={filteredShifts}
              onOpenShift={(s) => setDetailShiftId(s.id)}
              onAdd={(dept, di) => setAddOpen({ dayIndex: di, department: dept })}
              onMoveShift={moveShiftToCell}
              onSwapShifts={swapShiftEmployees}
              onDropStaff={instantAssign}
              selectMode={selectMode}
              selectedIds={selectedIds}
              onToggleSelect={toggleSelect}
            />
          ) : (
            <DayView
              dayIndex={dayIndex}
              shifts={filteredShifts.filter((s) => s.dayIndex === dayIndex)}
              onOpenShift={(s) => setDetailShiftId(s.id)}
              onAdd={(dept) => setAddOpen({ dayIndex, department: dept })}
            />
          )}
        </div>

        {sidebarOpen && (
          <UnscheduledSidebar
            staffList={unscheduledStaff}
            onOpenStaff={onOpenStaff}
            onAssign={(staffId) => setAddOpen({ dayIndex, employeeId: staffId })}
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
          defaultDepartment={addOpen.department}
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
          onPropose={(s) => { setDetailShiftId(null); setTradePropose(s); }}
          onOpenStaff={(id) => { onOpenStaff(id); }}
          onAssign={(staffId) => assignStaffToOpenShift(detailShift.id, staffId)}
        />
      )}

      {panel === 'timeoff' && (
        <TimeOffPanel
          requests={timeOff}
          onClose={() => setPanel(null)}
          onDecision={(id, next, note) => decideTimeOff(id, next, note)}
          onOpenStaff={onOpenStaff}
        />
      )}

      {panel === 'trades' && (
        <TradesPanel
          trades={trades}
          shifts={shifts}
          onClose={() => setPanel(null)}
          onDecision={(id, next) => decideTrade(id, next)}
          onApprove={(t) => approveTrade(t)}
          onOpenStaff={onOpenStaff}
        />
      )}

      {panel === 'acks' && (
        <AcknowledgementsPanel
          onClose={() => setPanel(null)}
          onOpenStaff={onOpenStaff}
          onOpenShift={(id) => { setPanel(null); setDetailShiftId(id); }}
        />
      )}

      {panel === 'templates' && (
        <TemplatesPanel
          onClose={() => setPanel(null)}
          onSave={saveScheduleTemplate}
          onApply={applyScheduleTemplate}
        />
      )}

      {tradePropose && (
        <ProposeTradeModal
          shift={tradePropose}
          shifts={shifts}
          onClose={() => setTradePropose(null)}
          onSubmit={async (req) => { if(await proposeTrade(req)) {setTradePropose(null); setPanel('trades');} }}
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
//  Week grid — rows grouped by department
// ============================================================

const DEPT_TONES: Record<Department, string> = {
  'Member Services': 'from-[#2DD4BF]/10 to-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/25',
  'Racquet Sports': 'from-sky-100 to-sky-50 text-sky-700 border-sky-200',
  'Facility Operations': 'from-violet-100 to-violet-50 text-violet-700 border-violet-200',
};

const WeekGrid: React.FC<{
  shifts: Shift[];
  onOpenShift: (s: Shift) => void;
  onAdd: (dept: Department, dayIndex: number) => void;
  onMoveShift: (shiftId: string, department: Department, targetDayIndex: number) => void;
  onSwapShifts: (sourceId: string, targetId: string) => void;
  onDropStaff: (staffId: string, department: Department, dayIndex: number) => void;
  selectMode: boolean;
  selectedIds: string[];
  onToggleSelect: (id: string) => void;
}> = ({ shifts, onOpenShift, onAdd, onMoveShift, onSwapShifts, onDropStaff, selectMode, selectedIds, onToggleSelect }) => {
  const { calendar } = useStaffHub();
  const { numbers } = calendar;
  const [collapsed, setCollapsed] = React.useState<Record<Department, boolean>>({
    'Member Services': false,
    'Racquet Sports': false,
    'Facility Operations': false,
  });
  const [dragOverCell, setDragOverCell] = React.useState<string | null>(null);
  const [draggingId, setDraggingId] = React.useState<string | null>(null);

  const handleCellDrop = (e: React.DragEvent, dept: Department, di: number) => {
    e.preventDefault();
    const shiftId = e.dataTransfer.getData('text/shift-id');
    const staffId = e.dataTransfer.getData('text/staff-id');
    const targetShiftId = (e.target as HTMLElement).closest('[data-shift-id]')?.getAttribute('data-shift-id');
    setDragOverCell(null);
    setDraggingId(null);
    if (staffId) {
      onDropStaff(staffId, dept, di);
      return;
    }
    if (!shiftId) return;
    if (targetShiftId && targetShiftId !== shiftId) {
      onSwapShifts(shiftId, targetShiftId);
    } else {
      onMoveShift(shiftId, dept, di);
    }
  };

  return (
    <div className="rounded-3xl bg-white border border-slate-100 shadow-sm overflow-x-auto">
      <div className="min-w-[875px] grid grid-cols-[155px_repeat(7,minmax(0,1fr))] border-b border-slate-100 bg-slate-50/60">
        <div className="px-5 py-4">
          <div className="text-[11px] font-black tracking-widest text-slate-500">TEAM AND COVERAGE</div>
          <div className="text-[11px] text-slate-400 mt-0.5">Drag shifts between days · drop on a shift to swap</div>
        </div>
        {WEEK_DAYS.map((d, i) => {
          const isToday = i === calendar.now.dayIndex;
          return (
            <div key={d} className={`relative px-3 py-4 text-center border-l border-slate-100 ${isToday ? 'bg-[#0D9488]/5' : ''}`}>
              {isToday && (
                <div className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-black tracking-widest text-[#0D9488] bg-white px-2 py-0.5 rounded-full border border-[#0D9488]/20">
                  TODAY
                </div>
              )}
              <div className="text-[11px] font-black tracking-widest text-slate-500 mt-1">{d}</div>
              <div className="font-display font-black text-2xl text-charcoal tabular-nums">{numbers[i]}</div>
            </div>
          );
        })}
      </div>

      {DEPARTMENTS.map((dept) => {
        const rows = shifts.filter((s) => s.department === dept);
        const staffCount = new Set(rows.filter((r) => r.employeeId).map((r) => r.employeeId)).size;
        const hours = rows.reduce((a, r) => a + r.hours, 0);
        const isCollapsed = collapsed[dept];
        return (
          <div key={dept} className="border-b border-slate-100 last:border-b-0">
            <div className="min-w-[875px] grid grid-cols-[155px_repeat(7,minmax(0,1fr))]">
              <button onClick={() => setCollapsed((c) => ({ ...c, [dept]: !c[dept] }))} className="text-left px-5 py-4 flex items-start gap-2 hover:bg-slate-50/60">
                {isCollapsed ? <ChevronDown className="w-4 h-4 text-slate-400 mt-1" /> : <ChevronUp className="w-4 h-4 text-slate-400 mt-1" />}
                <div>
                  <div className="font-bold text-sm text-charcoal">{dept}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{staffCount} staff · {hours}h scheduled</div>
                </div>
              </button>
              {!isCollapsed && WEEK_DAYS.map((_, di) => {
                const cellShifts = rows.filter((r) => r.dayIndex === di);
                const isToday = di === calendar.now.dayIndex;
                const cellKey = `${dept}-${di}`;
                const isOver = dragOverCell === cellKey;
                return (
                  <div
                    key={di}
                    onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setDragOverCell(cellKey); }}
                    onDragLeave={() => setDragOverCell((c) => (c === cellKey ? null : c))}
                    onDrop={(e) => handleCellDrop(e, dept, di)}
                    className={`border-l border-slate-100 p-2 min-h-[132px] flex flex-col gap-2 transition-colors ${
                      isOver ? 'bg-[#0D9488]/10 ring-2 ring-inset ring-[#0D9488]/40' : isToday ? 'bg-[#0D9488]/[0.03]' : ''
                    }`}
                  >
                    {cellShifts.map((sh) => (
                      <ShiftCard
                        key={sh.id}
                        shift={sh}
                        dragging={draggingId === sh.id}
                        selectMode={selectMode}
                        selected={selectedIds.includes(sh.id)}
                        onOpen={() => (selectMode ? onToggleSelect(sh.id) : onOpenShift(sh))}
                        onDragStart={(e) => { e.dataTransfer.setData('text/shift-id', sh.id); e.dataTransfer.effectAllowed = 'move'; setDraggingId(sh.id); }}
                        onDragEnd={() => { setDraggingId(null); setDragOverCell(null); }}
                      />
                    ))}
                    <button onClick={() => onAdd(dept, di)} className="mt-auto w-full h-8 rounded-lg border border-dashed border-slate-200 text-slate-300 hover:border-[#0D9488]/40 hover:text-[#0D9488] flex items-center justify-center">
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
              {isCollapsed && <div className="col-span-7 border-l border-slate-100" />}
            </div>
          </div>
        );
      })}

      <div className="flex items-center gap-5 px-5 py-3 bg-slate-50/60 border-t border-slate-100 text-[11px]">
        <LegendDot color="bg-[#0D9488]" label="Scheduled" />
        <LegendDot color="bg-amber-400" label="Open shift" />
        <LegendDot color="bg-red-500" label="Conflict" />
        <div className="ml-auto inline-flex items-center gap-1.5 text-slate-400">
          <GripVertical className="w-3 h-3" /> Drag any shift to reschedule · drag a staff card from the sidebar to assign
        </div>
      </div>
    </div>
  );
};

// ============================================================
//  Unscheduled staff sidebar
// ============================================================

const UnscheduledSidebar: React.FC<{
  staffList: ReturnType<typeof useStaffHub>['staff'];
  onOpenStaff: (id: string) => void;
  onAssign: (staffId: string) => void;
}> = ({ staffList, onOpenStaff, onAssign }) => (
  <div className="w-64 flex-shrink-0 rounded-3xl bg-white border border-slate-100 shadow-sm p-4 sticky top-4">
    <div className="text-[11px] font-black tracking-widest text-slate-500 mb-1">UNSCHEDULED THIS WEEK</div>
    <div className="text-[11px] text-slate-400 mb-3">Drag onto a cell, or tap to add a shift</div>
    <div className="space-y-2">
      {staffList.length === 0 && <div className="text-xs text-slate-400 py-4 text-center">Everyone active has at least one shift.</div>}
      {staffList.map((s) => (
        <div
          key={s.id}
          draggable
          onDragStart={(e) => { e.dataTransfer.setData('text/staff-id', s.id); e.dataTransfer.effectAllowed = 'move'; }}
          className="rounded-2xl border border-slate-100 bg-slate-50/60 p-2.5 flex items-center gap-2.5 cursor-grab active:cursor-grabbing hover:border-[#0D9488]/30"
        >
          <button onClick={() => onOpenStaff(s.id)}>
            <Avatar name={s.name} tone={s.avatarTone} size="sm" />
          </button>
          <div className="flex-1 min-w-0">
            <button onClick={() => onOpenStaff(s.id)} className="text-xs font-bold text-charcoal truncate block hover:text-[#0D9488]">{s.name}</button>
            <div className="text-[10px] text-slate-500 truncate">{s.jobTitle}</div>
          </div>
          <button onClick={() => onAssign(s.id)} className="w-7 h-7 rounded-full bg-white border border-slate-200 flex items-center justify-center hover:bg-[#0D9488]/10 flex-shrink-0">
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
//  Day view — 7Shifts-style list per department
// ============================================================

const DayView: React.FC<{
  dayIndex: number;
  shifts: Shift[];
  onOpenShift: (s: Shift) => void;
  onAdd: (dept: Department) => void;
}> = ({ dayIndex, shifts, onOpenShift, onAdd }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const { staff } = useStaffHub();
  return (
    <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-6">
      <div className="flex items-start justify-between mb-5">
        <div>
          <div className="text-[11px] font-black tracking-widest text-[#0D9488] mb-0.5">{WEEK_DAYS[dayIndex]}</div>
          <div className="font-display font-black text-3xl tracking-tight text-charcoal">{dateLabel(dayIndex)}</div>
        </div>
        <button onClick={() => onAdd('Member Services')} className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm">
          <Plus className="w-4 h-4" /> Add shift
        </button>
      </div>

      {DEPARTMENTS.map((dept) => {
        const rows = shifts.filter((s) => s.department === dept);
        return (
          <div key={dept} className="rounded-2xl border border-slate-100 mb-4 last:mb-0 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 bg-slate-50/70 border-b border-slate-100">
              <div>
                <div className="font-bold text-sm text-charcoal">{dept}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">{rows.length} shifts</div>
              </div>
              <button aria-label={"Add shift to " + dept} onClick={() => onAdd(dept)} className="w-8 h-8 rounded-full hover:bg-slate-200/60 flex items-center justify-center">
                <Plus className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            {rows.length === 0 && (
              <button onClick={() => onAdd(dept)} className="w-full py-6 text-sm text-slate-400 hover:text-[#0D9488] flex items-center justify-center gap-2">
                <Plus className="w-4 h-4" /> Add shift to {dept}
              </button>
            )}
            {rows.map((sh) => {
              const emp = staff.find((e) => e.id === sh.employeeId);
              return (
                <button key={sh.id} onClick={() => onOpenShift(sh)} className="w-full grid grid-cols-[auto_1.4fr_1fr_1.4fr_1fr_1fr_auto] items-center gap-4 px-5 py-4 border-b border-slate-100 last:border-b-0 hover:bg-slate-50/60 text-left">
                  <Avatar name={emp?.name ?? '?'} tone={emp?.avatarTone} />
                  <div>
                    <div className="font-bold text-sm text-charcoal">{emp?.name || 'Unassigned'}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{sh.role}</div>
                  </div>
                  <MetaCol label="TIME" value={`${sh.start} – ${sh.end}`} />
                  <MetaCol label="LOCATION / AREA" value={sh.location} sub={sh.area} />
                  <MetaCol label="BREAK" value={sh.break} />
                  <MetaCol label="HOURS / COST" value={`${sh.hours}h / $${sh.cost}`} />
                  <StatusChip status={sh.status} />
                </button>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

// ============================================================
//  Shift card
// ============================================================

const ShiftCard: React.FC<{
  shift: Shift;
  onOpen: () => void;
  dragging?: boolean;
  selectMode?: boolean;
  selected?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragEnd?: (e: React.DragEvent) => void;
}> = ({ shift, onOpen, dragging, selectMode, selected, onDragStart, onDragEnd }) => {
  const { staff, checklistInstances } = useStaffHub();
  const emp = staff.find((e) => e.id === shift.employeeId);
  const isConflict = shift.status === 'Conflict';
  const isOpen = !shift.employeeId;
  const checklist = checklistInstances.find((c) => c.id === shift.checklistInstanceId);

  const shell = isConflict
    ? 'bg-red-50/60 border-red-300 ring-1 ring-red-300'
    : isOpen
    ? 'bg-amber-50/70 border-amber-300 border-dashed'
    : `bg-gradient-to-br ${DEPT_TONES[shift.department]}`;

  return (
    <div
      role="button" tabIndex={0} onKeyDown={(e) => {if (e.key === 'Enter' || e.key === ' ') {e.preventDefault();onOpen();}}}
      data-shift-id={shift.id}
      draggable={!selectMode}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      className={`group relative w-full text-left rounded-xl border px-2.5 py-2 text-[11px] cursor-pointer hover:shadow-sm transition ${shell} ${dragging ? 'opacity-40' : ''} ${selected ? 'ring-2 ring-[#0D9488] ring-offset-1' : ''}`}
    >
      {selectMode && (
        <span className={`absolute -top-1.5 -left-1.5 w-4 h-4 rounded flex items-center justify-center ${selected ? 'bg-[#0D9488]' : 'bg-white border border-slate-300'}`}>
          {selected && <Check className="w-3 h-3 text-white" />}
        </span>
      )}
      {isConflict && (
        <span className="absolute -top-1.5 right-2 text-[9px] font-black tracking-widest bg-red-50 text-red-600 border border-red-200 px-1.5 py-0.5 rounded-full">
          Conflict
        </span>
      )}
      {shift.recurring && (
        <span className="absolute -top-1.5 right-2 text-[9px] font-black tracking-widest bg-white text-slate-500 border border-slate-200 px-1 py-0.5 rounded-full" title="Repeats weekly">
          <Repeat2 className="w-2.5 h-2.5" />
        </span>
      )}
      {!selectMode && (
        <div className="flex items-center gap-1 text-slate-400 opacity-0 group-hover:opacity-100 absolute top-1.5 left-1.5">
          <GripVertical className="w-3 h-3" />
        </div>
      )}
      <div className="font-bold text-charcoal tabular-nums pl-3">{shift.start}-{shift.end}</div>
      <div className="font-bold text-charcoal mt-0.5 truncate">{emp?.name || 'Unassigned'}</div>
      <div className="text-[10px] font-semibold opacity-80 truncate">{shift.role}</div>
      <div className="text-[10px] text-slate-500 truncate">{shift.area}</div>
      <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-500">
        <span className="tabular-nums">{shift.hours}h · ${shift.cost}</span>
        {checklist ? (
          <span className="inline-flex items-center gap-0.5 font-bold text-[#0D9488]">
            <ListChecks className="w-3 h-3" /> {checklist.items.filter((i) => i.done).length}/{checklist.items.length}
          </span>
        ) : (
          <span className="w-4 h-4 rounded bg-white/70 border border-slate-200 flex items-center justify-center font-black text-[8px] text-slate-500">N</span>
        )}
      </div>
    </div>
  );
};

// ============================================================
//  Add shift modal
// ============================================================

const AddShiftModal: React.FC<{
  defaultDayIndex: number;
  defaultDepartment?: Department;
  editing?: Shift;
  defaultEmployeeId?: string;
  onClose: () => void;
  onSave: (s: Shift) => void;
}> = ({ defaultDayIndex, defaultDepartment, defaultEmployeeId, editing, onClose, onSave }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const { staff, week } = useStaffHub();
  const defaultEmp = defaultEmployeeId ? staff.find((s) => s.id === defaultEmployeeId) : undefined;
  const [dept, setDept] = React.useState<Department>(editing?.department ?? defaultEmp?.department ?? defaultDepartment ?? 'Member Services');
  const [employeeId, setEmployeeId] = React.useState<string>(editing ? editing.employeeId ?? '' : defaultEmployeeId ?? staff.find((e) => e.active && e.department === dept)?.id ?? '');
  const [role, setRole] = React.useState(editing?.role ?? defaultEmp?.jobTitle ?? ROLES_BY_DEPT[dept][0]);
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
  onPropose?: (s: Shift) => void;
  onOpenStaff: (id: string) => void;
  onAssign: (staffId: string) => void;
}> = ({ shift, onClose, onEdit, onDelete, onDuplicate, onPropose, onOpenStaff, onAssign }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const { staff, recommendations: byShift, checklistTemplates, checklistInstances, attachChecklistToShift, removeChecklistFromShift, toggleChecklistItem, flagChecklistIssue, createLogbookFromChecklistIssue, createTaskFromChecklistIssue } = useStaffHub();
  const emp = staff.find((e) => e.id === shift.employeeId);
  const isConflict = shift.status === 'Conflict';
  const isOpen = !shift.employeeId;
  const checklist = checklistInstances.find((c) => c.id === shift.checklistInstanceId);
  const [templatePick, setTemplatePick] = React.useState('');
  const [issueDraft, setIssueDraft] = React.useState<{ itemId: string; text: string } | null>(null);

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
                      onClick={() => setIssueDraft(issueDraft?.itemId === item.id ? null : { itemId: item.id, text: item.issue ?? '' })}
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
                      <TextInput value={issueDraft.text} onChange={(v) => setIssueDraft({ itemId: item.id, text: v })} placeholder="What's wrong?" />
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => { flagChecklistIssue(checklist.id, item.id, issueDraft.text); setIssueDraft(null); }}
                          className="h-8 px-3 rounded-full bg-red-500 text-white text-xs font-bold"
                        >
                          Flag issue
                        </button>
                        <button
                          onClick={() => { flagChecklistIssue(checklist.id, item.id, issueDraft.text); createLogbookFromChecklistIssue(checklist.id, item.id, 'Facility problem'); setIssueDraft(null); }}
                          className="h-8 px-3 rounded-full bg-slate-100 text-charcoal text-xs font-bold"
                        >
                          + Logbook entry
                        </button>
                        <button
                          onClick={() => { flagChecklistIssue(checklist.id, item.id, issueDraft.text); createTaskFromChecklistIssue(checklist.id, item.id, shift.employeeId); setIssueDraft(null); }}
                          className="h-8 px-3 rounded-full bg-slate-100 text-charcoal text-xs font-bold"
                        >
                          + Task
                        </button>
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
            <div className="mt-3 text-[11px] text-red-600/80">Approved availability is a hard constraint — this shift cannot be published until it is resolved.</div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 mt-4 flex-wrap">
          <button onClick={() => onDelete(shift.id)} className="text-sm font-bold text-red-500 hover:text-red-600 whitespace-nowrap">Delete</button>
          <div className="flex items-center gap-2 flex-wrap justify-end">
            {onPropose && emp && (
              <button onClick={() => onPropose(shift)} className="inline-flex items-center gap-2 h-11 px-4 rounded-full border border-slate-200 text-charcoal font-bold text-sm hover:bg-slate-50 whitespace-nowrap">
                <Repeat2 className="w-4 h-4" /> Propose trade
              </button>
            )}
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
//  Acknowledgements panel
// ============================================================

const AcknowledgementsPanel: React.FC<{ onClose: () => void; onOpenStaff: (id: string) => void; onOpenShift: (id: string) => void }> = ({ onClose, onOpenStaff, onOpenShift }) => {
  const { acknowledgements, staffName } = useStaffHub();
  const pending = acknowledgements.filter((a) => a.status === 'Pending');
  const resolved = acknowledgements.filter((a) => a.status === 'Acknowledged' || a.status === 'Cannot work');

  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-[500px]" ariaLabel="Acknowledgements">
      <div className="p-6">
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="text-[11px] font-black tracking-widest text-amber-600">SCHEDULE ACKNOWLEDGEMENTS</div>
            <h3 className="font-display font-black text-2xl tracking-tight text-charcoal mt-1">Confirmations</h3>
            <p className="text-sm text-slate-500 mt-1">Staff must confirm published shift changes.</p>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <div className="text-[11px] font-black tracking-widest text-slate-500 mt-6 mb-2">PENDING ({pending.length})</div>
        <div className="space-y-2 mb-6">
          {pending.length === 0 && <div className="text-sm text-slate-400">Everyone has responded.</div>}
          {pending.map((a) => (
            <div key={a.id} className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
              <button onClick={() => onOpenStaff(a.staffId)} className="text-sm font-bold text-charcoal hover:text-[#0D9488]">{staffName(a.staffId)}</button>
              <div className="text-xs text-slate-600 mt-0.5">{a.changeSummary}</div>
              <button onClick={() => onOpenShift(a.shiftId)} className="text-[11px] font-bold text-[#0D9488] mt-1">View shift →</button>
            </div>
          ))}
        </div>

        {resolved.length > 0 && (
          <>
            <div className="text-[11px] font-black tracking-widest text-slate-500 mb-2">RESOLVED</div>
            <div className="space-y-2">
              {resolved.map((a) => (
                <div key={a.id} className="rounded-xl border border-slate-100 p-3 flex items-center justify-between text-sm">
                  <span className="text-charcoal font-bold">{staffName(a.staffId)}</span>
                  <span className={`text-[11px] font-black tracking-widest px-2 py-0.5 rounded-full ${a.status === 'Acknowledged' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                    {a.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </SlideoutShell>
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

const MetaCol: React.FC<{ label: string; value: string; sub?: string }> = ({ label, value, sub }) => (
  <div>
    <div className="text-[10px] font-black tracking-widest text-slate-400 mb-0.5">{label}</div>
    <div className="text-sm font-bold text-charcoal">{value}</div>
    {sub && <div className="text-[11px] text-slate-500 mt-0.5">{sub}</div>}
  </div>
);

const StatusChip: React.FC<{ status: ShiftStatus }> = ({ status }) => {
  const styles: Record<ShiftStatus, string> = {
    Scheduled: 'bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/25',
    Conflict: 'bg-red-50 text-red-600 border-red-200',
    Open: 'bg-amber-50 text-amber-600 border-amber-200',
  };
  return <span className={`text-[11px] font-bold px-3 py-1 rounded-full border ${styles[status]}`}>{status}</span>;
};

const LegendDot: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <div className="inline-flex items-center gap-2 text-slate-500">
    <span className={`w-2 h-2 rounded-full ${color}`} />
    {label}
  </div>
);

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

const HeaderChipBtn: React.FC<{
  onClick: () => void;
  icon: React.ReactNode;
  count?: number;
  tone: 'amber' | 'teal';
  children: React.ReactNode;
}> = ({ onClick, icon, count = 0, tone, children }) => {
  const badge = tone === 'amber' ? 'bg-amber-500' : 'bg-[#0D9488]';
  return (
    <button onClick={onClick} className="relative inline-flex items-center gap-2 h-11 px-5 rounded-full bg-white border border-slate-200 text-charcoal font-bold text-sm hover:bg-slate-50">
      {icon}
      {children}
      {count > 0 && (
        <span className={`ml-1 min-w-[20px] h-5 px-1.5 rounded-full text-white text-[11px] font-black flex items-center justify-center ${badge}`}>{count}</span>
      )}
    </button>
  );
};

// ============================================================
//  Time-off approval panel
// ============================================================

const TimeOffPanel: React.FC<{
  requests: ReturnType<typeof useStaffHub>['timeOff'];
  onClose: () => void;
  onDecision: (id: string, next: TimeOffStatus, note?: string) => void;
  onOpenStaff: (id: string) => void;
}> = ({ requests, onClose, onDecision, onOpenStaff }) => {
  const { calendar } = useStaffHub();
  const { numbers } = calendar;
  const { staffName } = useStaffHub();
  const pending = requests.filter((r) => r.status === 'Pending');
  const resolved = requests.filter((r) => r.status !== 'Pending');
  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-[520px]" ariaLabel="Time off requests">
      <div className="p-6">
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="text-[11px] font-black tracking-widest text-amber-600">TIME OFF</div>
            <h3 className="font-display font-black text-3xl tracking-tight text-charcoal mt-1">Requests</h3>
            <p className="text-sm text-slate-500 mt-1">Approved requests become hard scheduling constraints automatically.</p>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <div className="text-[11px] font-black tracking-widest text-slate-500 mt-6 mb-2">PENDING ({pending.length})</div>
        <div className="space-y-3">
          {pending.length === 0 && <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-sm text-slate-500 text-center">Nothing waiting on you — nice.</div>}
          {pending.map((r) => (
            <div key={r.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex items-start gap-3">
                <button onClick={() => onOpenStaff(r.employeeId)}><Avatar name={staffName(r.employeeId)} /></button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <button onClick={() => onOpenStaff(r.employeeId)} className="font-bold text-charcoal hover:text-[#0D9488]">{staffName(r.employeeId)}</button>
                    <span className={`text-[10px] font-black tracking-widest px-2 py-0.5 rounded-full ${r.kind === 'PTO' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                      {r.kind === 'PTO' ? 'PTO' : 'UNPAID'}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">{r.dayIndices.map((d) => `${WEEK_DAYS[d]} ${numbers[d]}`).join(', ')} · submitted {r.submittedAt}</div>
                  <div className="text-sm text-charcoal mt-2">{r.reason}</div>
                  <div className="flex items-center gap-2 mt-3">
                    <button onClick={() => onDecision(r.id, 'Approved')} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-xs">
                      <Check className="w-3.5 h-3.5" /> Approve
                    </button>
                    <button onClick={() => onDecision(r.id, 'Rejected')} className="h-9 px-4 rounded-full border border-slate-200 text-charcoal font-bold text-xs hover:bg-slate-50">Reject</button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {resolved.length > 0 && (
          <>
            <div className="text-[11px] font-black tracking-widest text-slate-500 mt-6 mb-2">RESOLVED</div>
            <div className="space-y-2">
              {resolved.map((r) => {
                const tone = r.status === 'Approved' ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-red-600 bg-red-50 border-red-200';
                return (
                  <div key={r.id} className="rounded-xl border border-slate-100 p-3 flex items-center gap-3">
                    <Avatar name={staffName(r.employeeId)} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-bold text-charcoal truncate">{staffName(r.employeeId)} · {r.dayIndices.map((d) => WEEK_DAYS[d]).join(', ')}</div>
                      <div className="text-[11px] text-slate-500 truncate">{r.reason}</div>
                    </div>
                    <span className={`text-[10px] font-black tracking-widest px-2 py-0.5 rounded-full border ${tone}`}>{r.status.toUpperCase()}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </SlideoutShell>
  );
};

// ============================================================
//  Shift-trade requests panel
// ============================================================

const TradesPanel: React.FC<{
  trades: TradeRequest[];
  shifts: Shift[];
  onClose: () => void;
  onDecision: (id: string, next: TradeStatus) => void;
  onApprove: (t: TradeRequest) => void;
  onOpenStaff: (id: string) => void;
}> = ({ trades, shifts, onClose, onDecision, onApprove, onOpenStaff }) => {
  const { staff } = useStaffHub();
  const open = trades.filter((t) => t.status === 'Pending' || t.status === 'Accepted');
  const closed = trades.filter((t) => t.status === 'Declined' || t.status === 'Approved');
  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-[560px]" ariaLabel="Shift trades">
      <div className="p-6">
        <div className="flex items-start justify-between mb-1">
          <div>
            <div className="text-[11px] font-black tracking-widest text-[#0D9488]">SHIFT TRADES</div>
            <h3 className="font-display font-black text-3xl tracking-tight text-charcoal mt-1">Trades &amp; swaps</h3>
            <p className="text-sm text-slate-500 mt-1">Employees propose, coworkers accept, and managers give the final sign-off.</p>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <div className="text-[11px] font-black tracking-widest text-slate-500 mt-6 mb-2">OPEN ({open.length})</div>
        <div className="space-y-3">
          {open.length === 0 && <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-sm text-slate-500 text-center">No trade requests waiting.</div>}
          {open.map((t) => {
            const from = shifts.find((s) => s.id === t.fromShiftId);
            const to = t.toShiftId ? shifts.find((s) => s.id === t.toShiftId) : null;
            const fromEmp = staff.find((e) => e.id === (t.fromEmployeeId ?? from?.employeeId));
            const toEmp = staff.find((e) => e.id === t.toEmployeeId);
            const kind = t.toShiftId ? 'Swap' : 'Give away';
            return (
              <div key={t.id} className="rounded-2xl border border-slate-200 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-black tracking-widest bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/20 px-2 py-0.5 rounded-full">{kind.toUpperCase()}</span>
                  <span className="text-[11px] text-slate-500">Proposed {t.proposedAt}</span>
                  {t.status === 'Accepted' && <span className="text-[10px] font-black tracking-widest bg-amber-50 text-amber-700 border border-amber-200 px-2 py-0.5 rounded-full">AWAITING APPROVAL</span>}
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <TradeSide label="From" name={fromEmp?.name} shift={from} onOpen={() => fromEmp && onOpenStaff(fromEmp.id)} />
                  <ArrowRightLeft className="w-5 h-5 text-slate-400" />
                  <TradeSide label={to ? 'For' : 'Covered by'} name={toEmp?.name} shift={to ?? undefined} placeholder={!to ? 'Open pickup' : undefined} onOpen={() => toEmp && onOpenStaff(toEmp.id)} />
                </div>

                {t.message && <div className="mt-3 text-sm text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-100">&ldquo;{t.message}&rdquo;</div>}
                {t.conflictReason && (
                  <div className="mt-3 text-xs text-red-600 flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /> {t.conflictReason}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 mt-4">
                  <button onClick={() => onDecision(t.id, 'Declined')} className="h-9 px-4 rounded-full border border-slate-200 text-charcoal font-bold text-xs hover:bg-slate-50">Decline</button>
                  {t.status === 'Pending' && (
                    <button onClick={() => onDecision(t.id, 'Accepted')} className="h-9 px-4 rounded-full border border-[#0D9488]/30 bg-[#0D9488]/10 text-[#0D9488] font-bold text-xs hover:bg-[#0D9488]/15">Mark accepted</button>
                  )}
                  <button
                    onClick={() => onApprove(t)}
                    disabled={!!t.conflictReason}
                    className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full font-bold text-xs shadow-sm ${t.conflictReason ? 'bg-slate-200 text-slate-400 cursor-not-allowed' : 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95'}`}
                  >
                    <Check className="w-3.5 h-3.5" /> Approve trade
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {closed.length > 0 && (
          <>
            <div className="text-[11px] font-black tracking-widest text-slate-500 mt-6 mb-2">HISTORY</div>
            <div className="space-y-2">
              {closed.map((t) => {
                const from = shifts.find((s) => s.id === t.fromShiftId);
                const fromEmp = staff.find((e) => e.id === (t.fromEmployeeId ?? from?.employeeId));
                const toEmp = staff.find((e) => e.id === t.toEmployeeId);
                const tone = t.status === 'Approved' ? 'text-emerald-700 bg-emerald-50 border-emerald-200' : 'text-red-600 bg-red-50 border-red-200';
                return (
                  <div key={t.id} className="rounded-xl border border-slate-100 p-3 flex items-center gap-3 text-sm">
                    <div className="flex-1 truncate text-slate-600">
                      <span className="font-bold text-charcoal">{fromEmp?.name}</span> → <span className="font-bold text-charcoal">{toEmp?.name}</span>
                    </div>
                    <span className={`text-[10px] font-black tracking-widest px-2 py-0.5 rounded-full border ${tone}`}>{t.status.toUpperCase()}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </SlideoutShell>
  );
};

const TradeSide: React.FC<{ label: string; name?: string; shift?: Shift; placeholder?: string; onOpen: () => void }> = ({ label, name, shift, placeholder, onOpen }) => {
  const { calendar } = useStaffHub();
  const { numbers } = calendar;
  return (
  <button onClick={onOpen} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-left hover:border-[#0D9488]/30">
    <div className="text-[10px] font-black tracking-widest text-slate-500 mb-1">{label.toUpperCase()}</div>
    <div className="font-bold text-charcoal truncate">{name ?? placeholder ?? 'Unassigned'}</div>
    {shift && (
      <div className="text-[11px] text-slate-500 mt-0.5">
        {WEEK_DAYS[shift.dayIndex]} {numbers[shift.dayIndex]} · {shift.start}-{shift.end}
        <div className="truncate">{shift.role} · {shift.area}</div>
      </div>
    )}
  </button>
  );
};

// ============================================================
//  Propose trade modal
// ============================================================

export const ProposeTradeModal: React.FC<{
  shift: Shift;
  shifts: TradeCandidate[];
  onClose: () => void;
  onSubmit: (req: Omit<TradeRequest, 'id' | 'status' | 'proposedAt'>) => void;
}> = ({ shift, shifts, onClose, onSubmit }) => {
  const { calendar } = useStaffHub();
  const { numbers } = calendar;
  const { staff } = useStaffHub();
  const currentEmp = staff.find((e) => e.id === shift.employeeId);
  const candidates = staff.filter((e) => e.active !== false && e.id !== shift.employeeId);
  const [toEmployeeId, setToEmployeeId] = React.useState<string>(candidates[0]?.id ?? '');
  const [toShiftId, setToShiftId] = React.useState<string>('');
  const [message, setMessage] = React.useState('');

  const theirShifts = shifts.filter((s) => s.employeeId === toEmployeeId && s.id !== shift.id);
  const target = staff.find((e) => e.id === toEmployeeId);

  const conflictPreview = React.useMemo(() => {
    if (!target) return undefined;
    const dow = toDow(shift.dayIndex);
    const endH = timeToHour(shift.end);
    const startH = timeToHour(shift.start);
    const hit = target.unavailable?.find(
      (u) => u.dayOfWeek === dow && ((u.afterHour !== undefined && endH > u.afterHour) || (u.beforeHour !== undefined && startH < u.beforeHour)),
    );
    return hit ? `${target.name.split(' ')[0]} is unavailable ${hit.reason.toLowerCase()}.` : undefined;
  }, [target, shift]);

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-[520px]" ariaLabel="Propose shift trade">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="text-[11px] font-black tracking-widest text-[#0D9488]">SHIFT TRADE</div>
          <h3 className="font-display font-black text-2xl tracking-tight text-charcoal mt-1">Propose a swap</h3>
          <p className="text-sm text-slate-500 mt-1">{currentEmp?.name} · {WEEK_DAYS[shift.dayIndex]} {numbers[shift.dayIndex]} · {shift.start}-{shift.end}</p>
        </div>
        <CloseBtn onClick={onClose} />
      </div>

      <label className="block text-[11px] font-black tracking-widest text-slate-500 mb-1">TRADE WITH</label>
      <select value={toEmployeeId} onChange={(e) => { setToEmployeeId(e.target.value); setToShiftId(''); }} className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm mb-4">
        {candidates.map((e) => <option key={e.id} value={e.id}>{e.name} · {e.jobTitle}</option>)}
      </select>

      <label className="block text-[11px] font-black tracking-widest text-slate-500 mb-1">THEIR SHIFT (OPTIONAL)</label>
      <select value={toShiftId} onChange={(e) => setToShiftId(e.target.value)} className="w-full h-11 px-3 rounded-xl border border-slate-200 bg-white text-sm mb-1">
        <option value="">Give away — no return shift</option>
        {theirShifts.map((s) => <option key={s.id} value={s.id}>{WEEK_DAYS[s.dayIndex]} {numbers[s.dayIndex]} · {s.start}-{s.end} · {s.role}</option>)}
      </select>
      <p className="text-[11px] text-slate-500 mb-4">Leave empty to offer the shift for pickup without trading one back.</p>

      <label className="block text-[11px] font-black tracking-widest text-slate-500 mb-1">MESSAGE</label>
      <textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={3} placeholder="Add a quick note for the person you're trading with…" className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm mb-4" />

      {conflictPreview && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-3 mb-4 text-xs text-red-700 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
          <div>
            <div className="font-bold mb-0.5">Heads up — a manager will see this conflict</div>
            {conflictPreview} You can still propose the trade, but it can&rsquo;t be approved until the conflict is resolved.
          </div>
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
        <button onClick={onClose} className="h-11 px-5 rounded-full border border-slate-200 text-charcoal font-bold text-sm hover:bg-slate-50">Cancel</button>
        <button
          disabled={!toEmployeeId}
          onClick={() => onSubmit({ fromShiftId: shift.id, toShiftId: toShiftId || null, toEmployeeId, message: message || undefined, conflictReason: conflictPreview })}
          className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95"
        >
          <Repeat2 className="w-4 h-4" /> Send request
        </button>
      </div>
    </CenterModalShell>
  );
};

export default SchedulingTab;
