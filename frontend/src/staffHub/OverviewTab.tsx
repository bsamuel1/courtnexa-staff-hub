import React from 'react';
import {
  AlertCircle, CalendarOff, Repeat2, Bell, Users, ClipboardList, AlertTriangle, ArrowRight, CircleDot,
} from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import { Avatar } from './shared/ui';
import { WEEK_DAYS } from './data/calendar';
import { timeToHour } from './data/helpers';

type Nav = {
  onOpenStaff: (id: string) => void;
  onGoToScheduling: (shiftId?: string) => void;
  onGoToTasks: (taskId?: string) => void;
  onGoToRequests: (panel: 'timeoff' | 'trades') => void;
};

const OverviewTab: React.FC<Nav> = ({ onOpenStaff, onGoToScheduling, onGoToTasks, onGoToRequests }) => {
  const { calendar } = useStaffHub();
  const { numbers, now: clock } = calendar;
  const { staff, shifts, tasks, timeOff, trades, acknowledgements, activity, staffName } = useStaffHub();

  const pendingTimeOff = timeOff.filter((t) => t.status === 'Pending');
  const pendingTrades = trades.filter((t) => t.status === 'Pending' || t.status === 'Accepted');
  const overdueTasks = tasks.filter((t) => t.overdueDays && t.overdueDays > 0 && t.state !== 'Done');
  const pendingAcks = acknowledgements.filter((a) => a.status === 'Pending');
  const openGaps = shifts.filter((s) => s.status === 'Open');
  const conflicts = shifts.filter((s) => s.status === 'Conflict');

  const workingNow = shifts.filter((s) => {
    if (!s.employeeId || s.dayIndex !== clock.dayIndex) return false;
    const start = timeToHour(s.start);
    const end = timeToHour(s.end);
    return clock.hour >= start && clock.hour < end;
  });

  const nextShiftChange = React.useMemo(() => {
    const upcoming = shifts
      .filter((s) => s.employeeId)
      .filter((s) => s.dayIndex > clock.dayIndex || (s.dayIndex === clock.dayIndex && timeToHour(s.start) > clock.hour))
      .sort((a, b) => (a.dayIndex - b.dayIndex) || (timeToHour(a.start) - timeToHour(b.start)));
    return upcoming[0];
  }, [shifts, clock.dayIndex, clock.hour]);

  const totalAttention = pendingTimeOff.length + pendingTrades.length + overdueTasks.length + pendingAcks.length + openGaps.length + conflicts.length;

  return (
    <>
      <div className="mb-6">
        <div className="text-[11px] font-black tracking-widest text-[#0D9488] mb-1">STAFF HUB / OVERVIEW</div>
        <div className="flex items-start justify-between gap-6">
          <div>
            <h2 className="font-display font-black text-3xl tracking-tight text-charcoal">{clock.hour < 12 ? 'Good morning' : clock.hour < 18 ? 'Good afternoon' : 'Good evening'}</h2>
            <p className="text-sm text-slate-500 mt-1">{clock.label} · {totalAttention} item{totalAttention === 1 ? '' : 's'} need your attention</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        {/* Pending requests */}
        <Card title="Pending requests" count={pendingTimeOff.length + pendingTrades.length}>
          {pendingTimeOff.length === 0 && pendingTrades.length === 0 && <Empty>Nothing waiting on you.</Empty>}
          {pendingTimeOff.map((r) => (
            <Row
              key={r.id}
              icon={<CalendarOff className="w-4 h-4 text-amber-600" />}
              tone="amber"
              title={`${staffName(r.employeeId)} requested ${r.kind === 'PTO' ? 'PTO' : 'unpaid time off'}`}
              sub={`${r.dayIndices.map((d) => WEEK_DAYS[d]).join(', ')} · ${r.reason}`}
              onClick={() => onGoToRequests('timeoff')}
            />
          ))}
          {pendingTrades.map((t) => (
            <Row
              key={t.id}
              icon={<Repeat2 className="w-4 h-4 text-[#0D9488]" />}
              tone="teal"
              title="Shift trade proposed"
              sub={t.message ?? 'Awaiting manager decision'}
              onClick={() => onGoToRequests('trades')}
            />
          ))}
        </Card>

        {/* Overdue tasks */}
        <Card title="Overdue tasks" count={overdueTasks.length}>
          {overdueTasks.length === 0 && <Empty>No overdue tasks — nice.</Empty>}
          {overdueTasks.map((t) => (
            <Row
              key={t.id}
              icon={<AlertCircle className="w-4 h-4 text-red-500" />}
              tone="red"
              title={t.title}
              sub={`${t.overdueDays}d overdue · Assigned to ${staffName(t.assigneeId)}`}
              onClick={() => onGoToTasks(t.id)}
            />
          ))}
        </Card>

        {/* Working now */}
        <Card title="Working now" count={workingNow.length}>
          {workingNow.length === 0 && <Empty>Nobody is scheduled for this window.</Empty>}
          {workingNow.map((s) => (
            <button key={s.id} onClick={() => onOpenStaff(s.employeeId as string)} className="w-full flex items-center gap-3 p-2.5 rounded-2xl hover:bg-slate-50 text-left">
              <Avatar name={staffName(s.employeeId)} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-charcoal truncate">{staffName(s.employeeId)}</div>
                <div className="text-xs text-slate-500 truncate">{s.role} · {s.area} · until {s.end}</div>
              </div>
              <CircleDot className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
            </button>
          ))}
        </Card>

        {/* Awaiting acknowledgement */}
        <Card title="Schedule changes awaiting acknowledgement" count={pendingAcks.length}>
          {pendingAcks.length === 0 && <Empty>Everyone has confirmed their shifts.</Empty>}
          {pendingAcks.map((a) => (
            <Row
              key={a.id}
              icon={<Bell className="w-4 h-4 text-amber-600" />}
              tone="amber"
              title={staffName(a.staffId)}
              sub={a.changeSummary}
              onClick={() => onGoToScheduling(a.shiftId)}
            />
          ))}
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mb-5">
        {/* Next shift change */}
        <Card title="Next shift change">
          {!nextShiftChange && <Empty>No more shifts scheduled this week.</Empty>}
          {nextShiftChange && (
            <button onClick={() => onGoToScheduling(nextShiftChange.id)} className="w-full flex items-center gap-3 p-2.5 rounded-2xl hover:bg-slate-50 text-left">
              <Avatar name={staffName(nextShiftChange.employeeId)} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-charcoal truncate">{staffName(nextShiftChange.employeeId)} starts {nextShiftChange.start}</div>
                <div className="text-xs text-slate-500 truncate">
                  {WEEK_DAYS[nextShiftChange.dayIndex]} {numbers[nextShiftChange.dayIndex]} · {nextShiftChange.role} · {nextShiftChange.area}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300 flex-shrink-0" />
            </button>
          )}
        </Card>

        {/* Coverage gaps + conflicts */}
        <Card title="Coverage gaps and conflicts" count={openGaps.length + conflicts.length}>
          {openGaps.length === 0 && conflicts.length === 0 && <Empty>Fully staffed, no conflicts.</Empty>}
          {conflicts.map((s) => (
            <Row
              key={s.id}
              icon={<AlertTriangle className="w-4 h-4 text-red-500" />}
              tone="red"
              title={`Conflict · ${staffName(s.employeeId)}`}
              sub={s.conflictReason ?? 'Needs review'}
              onClick={() => onGoToScheduling(s.id)}
            />
          ))}
          {openGaps.map((s) => (
            <Row
              key={s.id}
              icon={<Users className="w-4 h-4 text-amber-600" />}
              tone="amber"
              title={`Open shift · ${s.role}`}
              sub={`${WEEK_DAYS[s.dayIndex]} ${numbers[s.dayIndex]} · ${s.start}–${s.end} · ${s.area}`}
              onClick={() => onGoToScheduling(s.id)}
            />
          ))}
        </Card>
      </div>

      {/* Recent activity */}
      <section className="rounded-3xl bg-white border border-slate-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-display font-black text-xl tracking-tight text-charcoal">Recent activity</h2>
          <ClipboardList className="w-4 h-4 text-slate-300" />
        </div>
        <ul className="space-y-4 text-sm">
          {activity.slice(0, 8).map((a) => (
            <li key={a.id} className="flex items-start gap-3">
              <button onClick={() => a.staffId && onOpenStaff(a.staffId)} className="flex-shrink-0">
                <Avatar name={a.who} size="sm" />
              </button>
              <div className="flex-1 min-w-0">
                <div className="text-sm text-slate-700">
                  <span className="font-bold text-charcoal">{a.who}</span> {a.what}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{a.when}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
};

const Card: React.FC<{ title: string; count?: number; children: React.ReactNode }> = ({ title, count, children }) => (
  <section className="rounded-3xl bg-white border border-slate-100 shadow-sm p-6">
    <div className="flex items-center justify-between mb-4">
      <h2 className="font-display font-black text-xl tracking-tight text-charcoal">{title}</h2>
      {count !== undefined && <span className="text-xs font-bold text-slate-500">{count}</span>}
    </div>
    <div className="space-y-2">{children}</div>
  </section>
);

const Empty: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-sm text-slate-400 py-2">{children}</div>
);

const TONE_STYLES: Record<'amber' | 'red' | 'teal', string> = {
  amber: 'bg-amber-50/70 border-amber-100',
  red: 'bg-red-50/70 border-red-100',
  teal: 'bg-[#0D9488]/5 border-[#0D9488]/15',
};

const Row: React.FC<{ icon: React.ReactNode; tone: 'amber' | 'red' | 'teal'; title: string; sub: string; onClick: () => void }> = ({
  icon,
  tone,
  title,
  sub,
  onClick,
}) => (
  <button onClick={onClick} className={`w-full flex items-start gap-3 p-3 rounded-2xl border text-left hover:shadow-sm transition-shadow ${TONE_STYLES[tone]}`}>
    <div className="mt-0.5">{icon}</div>
    <div className="min-w-0 flex-1">
      <div className="font-bold text-charcoal text-sm truncate">{title}</div>
      <div className="text-xs text-slate-500 line-clamp-2">{sub}</div>
    </div>
  </button>
);

export default OverviewTab;
