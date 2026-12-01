import React from 'react';
import { ProposeTradeModal } from './staffHub/SchedulingTab';
import {
  ArrowLeft, AlertCircle, CalendarDays, MapPin, DoorOpen, CheckCircle2, Users, Briefcase, Clock, Coffee,
  FileText, Zap, ArrowLeftRight, ChevronRight, Home, Calendar as CalendarIcon, Inbox, User,
  ListChecks, Bell, Filter, X, Award, Check, ClipboardList, Flag,
} from 'lucide-react';
import { useStaffHub } from './staffHub/data/StaffHubContext';
import { WEEK_DAYS, WEEK_LONG, CLUB_LOCATION, dayAt, exportShifts } from './staffHub/data/calendar';
import { timeToHour } from './staffHub/data/helpers';
import type { Shift } from './staffHub/data/types';
import { CenterModalShell, CloseBtn, Field, Select, TextArea } from './staffHub/shared/ui';

// ============================================================
// Employee Portal — mobile-first, driven by the shared Staff Hub
// state so shift changes, tasks, checklists, and requests made on
// the operator side show up here immediately (and vice versa).
// ============================================================



type Screen = 'my-schedule' | 'shift-details' | 'open-shifts' | 'tasks' | 'inbox' | 'profile';

const EmployeePortalPage: React.FC = () => {
  const [screen, setScreen] = React.useState<Screen>('my-schedule');
  const [activeShiftId, setActiveShiftId] = React.useState<string | null>(null);
  const { session, staff, shifts, tasks, acknowledgements, logbook, trades, week, setWeek, calendar } = useStaffHub();
  React.useEffect(() => {setScreen('my-schedule');setActiveShiftId(null);}, [week]);
  const meId = session.staffId;
  const me = staff.find((s) => s.id === meId);
  if (!me) return <p role="alert" className="p-6">Your staff profile is unavailable.</p>;

  const openShiftDetails = (shiftId: string) => {
    setActiveShiftId(shiftId);
    setScreen('shift-details');
  };

  const myPendingAcks = acknowledgements.filter((a) => a.staffId === meId && a.status === 'Pending');
  const myTasks = tasks.filter((t) => t.assigneeId === meId && t.state !== 'Done');
  const myLogbook = logbook.filter((l) => l.assignedTo === meId && l.status !== 'Resolved');
  const notifCount = trades.filter((t) => t.toEmployeeId === meId && t.status === 'Pending').length + myPendingAcks.length + myTasks.filter((t) => t.overdueDays).length + myLogbook.length;

  return (
    <div className="pt-6 pb-16 max-w-7xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          {session.manager && <a href="/" className="inline-flex items-center gap-1 text-xs font-bold text-teal-700"><ArrowLeft size={14}/> Staff Hub</a>}
          <h1 className="font-display font-black text-3xl tracking-tight sm:text-4xl">Employee Portal</h1>
          <p className="mt-1 text-sm text-slate-600">{me.name} · {me.jobTitle} · {me.department}</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border bg-white p-1 text-sm">
          <button aria-label="Previous week" className="rounded-full px-3 py-1.5 hover:bg-slate-100" onClick={()=>setWeek(dayAt(week,-7))}>‹</button>
          <button title="Go to current week" onClick={()=>setWeek(calendar.currentWeek)} className="font-semibold">{calendar.weekLabel}</button>
          <button aria-label="Next week" className="rounded-full px-3 py-1.5 hover:bg-slate-100" onClick={()=>setWeek(dayAt(week,7))}>›</button>
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,600px)_minmax(260px,1fr)]">
        <section className="relative flex h-[min(820px,80dvh)] min-h-[440px] min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-slate-50 pt-4 shadow-sm">
              {screen === 'my-schedule' && (
                <MyScheduleScreen me={me} onOpenShift={openShiftDetails} onOpenOpenShifts={() => setScreen('open-shifts')} />
              )}
              {screen === 'shift-details' && activeShiftId && (
                <ShiftDetailsScreen shiftId={activeShiftId} onBack={() => setScreen('my-schedule')} />
              )}
              {screen === 'open-shifts' && <OpenShiftsScreen me={me} onBack={() => setScreen('my-schedule')} />}
              {screen === 'tasks' && <TasksScreen me={me} onBack={() => setScreen('my-schedule')} />}
              {screen === 'inbox' && <InboxScreen me={me} onOpenTasks={() => setScreen('tasks')} onOpenRequests={() => setScreen('open-shifts')} onOpenShift={openShiftDetails} onBack={() => setScreen('my-schedule')} />}
              {screen === 'profile' && <ProfileScreen me={me} onBack={() => setScreen('my-schedule')} />}

              <BottomNav screen={screen} setScreen={setScreen} notifCount={notifCount} />
        </section>
        <aside className="hidden self-start rounded-3xl border border-slate-100 bg-white p-6 shadow-sm lg:block">
          <h2 className="font-display text-xl font-black">Your week</h2>
          <p className="mt-1 text-sm text-slate-500">{calendar.weekLabel}</p>
          <div className="my-4 grid grid-cols-2 gap-3">
            <button onClick={()=>setScreen('tasks')} className="rounded-xl bg-teal-50 p-4 text-left"><strong className="block text-2xl">{myTasks.length}</strong><span className="text-sm">Open tasks</span></button>
            <button onClick={()=>setScreen('inbox')} className="rounded-xl bg-amber-50 p-4 text-left"><strong className="block text-2xl">{notifCount}</strong><span className="text-sm">Inbox items</span></button>
          </div>
          {shifts.filter((s)=>s.employeeId === meId).map((s) => <button key={s.id} onClick={() => openShiftDetails(s.id)} className="block w-full border-t py-3 text-left hover:text-teal-700">
            <strong className="block text-sm">{calendar.dateLabel(s.dayIndex)} · {s.role}</strong>
            <span className="text-xs text-slate-500">{s.start} – {s.end} · {s.area}</span></button>)}
        </aside>
      </div>
    </div>
  );
};

// ============================================================
// Screens
// ============================================================

const MyScheduleScreen: React.FC<{ me: ReturnType<typeof useStaffHub>['staff'][number]; onOpenShift: (id: string) => void; onOpenOpenShifts: () => void }> = ({
  me,
  onOpenShift,
  onOpenOpenShifts,
}) => {
  const { calendar } = useStaffHub();
  const { numbers, now: clock } = calendar;
  const { week, session, notify, shifts, acknowledgements, checklistInstances } = useStaffHub();
  const [timeOffOpen, setTimeOffOpen] = React.useState(false);
  const myShifts = shifts.filter((s) => s.employeeId === me.id).sort((a, b) => a.dayIndex - b.dayIndex || timeToHour(a.start) - timeToHour(b.start));
  const pendingAck = acknowledgements.find((a) => a.staffId === me.id && a.status === 'Pending');

  const upNext = React.useMemo(() => {
    const inProgress = myShifts.find((s) => s.dayIndex === clock.dayIndex && timeToHour(s.start) <= clock.hour && timeToHour(s.end) > clock.hour);
    if (inProgress) return { shift: inProgress, status: 'in-progress' as const };
    const upcoming = myShifts.find((s) => s.dayIndex > clock.dayIndex || (s.dayIndex === clock.dayIndex && timeToHour(s.start) > clock.hour));
    return upcoming ? { shift: upcoming, status: 'upcoming' as const } : null;
  }, [myShifts]);

  const scheduledHours = myShifts.reduce((a, s) => a + s.hours, 0);

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <div className="w-9 h-9 rounded-xl bg-[#0D9488]/10 flex items-center justify-center font-display font-black text-[#0D9488] text-lg">N</div>
        <h1 className="font-display font-black text-lg text-charcoal">My Schedule</h1>
        <div className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[11px] font-bold text-[#0D9488]">
          {me.name.split(' ').map((n) => n[0]).join('')}
        </div>
      </div>

      {pendingAck && (
        <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3 flex items-center gap-3 mb-5">
          <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-charcoal">Schedule updated</div>
            <div className="text-xs text-slate-600 truncate">{pendingAck.changeSummary}</div>
          </div>
          <button onClick={() => onOpenShift(pendingAck.shiftId)} className="text-xs font-bold text-amber-700 px-3 py-1.5 rounded-full border border-amber-300 flex-shrink-0">
            Review
          </button>
        </div>
      )}

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">{upNext ? (upNext.status === 'in-progress' ? 'In Progress' : 'Up Next') : 'Up Next'}</div>
      {upNext ? (
        <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 mb-6">
          <div className="flex items-start justify-between mb-3">
            <div className="w-10 h-10 rounded-full bg-[#0D9488]/10 flex items-center justify-center">
              <CalendarDays className="w-5 h-5 text-[#0D9488]" />
            </div>
            <div className="text-right">
              <div className="text-[11px] font-black uppercase tracking-widest text-[#0D9488]">
                {upNext.shift.dayIndex === clock.dayIndex ? 'Today' : WEEK_LONG[upNext.shift.dayIndex]}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {upNext.status === 'in-progress' ? `Ends at ${upNext.shift.end}` : `Starts ${upNext.shift.start}`}
              </div>
            </div>
          </div>
          <div className="font-display font-black text-2xl tracking-tight text-charcoal mb-1">
            {upNext.shift.start} <span className="text-sm font-black text-slate-400">–</span> {upNext.shift.end}
          </div>
          <div className="font-bold text-charcoal mb-2">{upNext.shift.role}</div>
          <div className="space-y-1.5 text-sm text-slate-600 mb-4">
            <div className="flex items-center gap-2"><MapPin className="w-4 h-4 text-[#0D9488]" /> {upNext.shift.location}</div>
            <div className="flex items-center gap-2"><DoorOpen className="w-4 h-4 text-[#0D9488]" /> {upNext.shift.area}</div>
          </div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0D9488] text-white text-xs font-bold">
            <CheckCircle2 className="w-3.5 h-3.5" /> {pendingAck?.shiftId === upNext.shift.id ? 'Change pending' : 'Confirmed'}
          </span>
          {checklistInstances.find((c) => c.id === upNext.shift.checklistInstanceId) && (
            <div className="mt-3 text-xs font-bold text-[#0D9488] inline-flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" />
              {(() => {
                const cl = checklistInstances.find((c) => c.id === upNext.shift.checklistInstanceId)!;
                return `${cl.items.filter((i) => i.done).length}/${cl.items.length} checklist items done`;
              })()}
            </div>
          )}
          <button onClick={() => onOpenShift(upNext.shift.id)} className="w-full mt-4 h-11 rounded-2xl border border-[#0D9488]/40 text-[#0D9488] font-bold text-sm hover:bg-[#0D9488]/5 transition-all">
            View shift details
          </button>
        </div>
      ) : (
        <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 mb-6 text-sm text-slate-400">No upcoming shifts this week.</div>
      )}

      <div className="flex items-center justify-between mb-3">
        <div className="font-display font-black text-lg text-charcoal">This week</div>
      </div>
      <div className="grid grid-cols-7 gap-1.5 mb-3">
        {WEEK_DAYS.map((d, i) => {
          const hasShift = myShifts.some((s) => s.dayIndex === i);
          const active = i === clock.dayIndex;
          return (
            <div key={d} className={`aspect-[3/5] rounded-xl border flex flex-col items-center justify-center ${active ? 'bg-[#0D9488] border-[#0D9488] text-white' : 'bg-white border-slate-200 text-charcoal'}`}>
              <div className="text-[10px] font-bold opacity-70">{d[0]}</div>
              <div className="font-display font-black text-lg mt-0.5">{numbers[i]}</div>
              {hasShift && <div className={`w-1.5 h-1.5 rounded-full mt-1 ${active ? 'bg-white' : 'bg-[#0D9488]'}`} />}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-2 text-sm text-slate-600 mb-5">
        <Clock className="w-4 h-4 text-[#0D9488]" /> {scheduledHours} scheduled hours
      </div>

      <div className="mb-4 space-y-1">
        {myShifts.map((s) => <button key={s.id} onClick={()=>onOpenShift(s.id)} className="flex w-full items-center justify-between rounded-xl bg-white px-3 py-2 text-left text-sm">
          <span><strong>{calendar.dateLabel(s.dayIndex)}</strong> · {s.role}<small className="block text-slate-600">{s.start} – {s.end}</small></span><ChevronRight size={16}/></button>)}
      </div>
      <div className="grid grid-cols-3 gap-2">
        <QuickTile icon={<Users className="w-5 h-5 text-[#0D9488]" />} label="Open shifts" onClick={onOpenOpenShifts} />
        <QuickTile icon={<Briefcase className="w-5 h-5 text-[#0D9488]" />} label="Request time off" onClick={() => setTimeOffOpen(true)} />
        <QuickTile icon={<CalendarIcon className="w-5 h-5 text-[#0D9488]" />} label="Export calendar" onClick={() => {exportShifts(myShifts, week, session.timeZone); notify('Schedule calendar downloaded.');}} />
      </div>

      {timeOffOpen && <RequestTimeOffModal employeeId={me.id} onClose={() => setTimeOffOpen(false)} />}
    </div>
  );
};

const ShiftDetailsScreen: React.FC<{ shiftId: string; onBack: () => void }> = ({ shiftId, onBack }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  const { shifts, session, week, notify, tradeCandidates, proposeTrade, acknowledgements, respondAcknowledgement, checklistInstances, toggleChecklistItem, flagChecklistIssue } = useStaffHub();
  const [trading,setTrading] = React.useState(false);
  const [flag,setFlag] = React.useState<{id:string; text:string}|null>(null);
  const shift = shifts.find((s) => s.id === shiftId);
  const ack = acknowledgements.find((a) => a.shiftId === shiftId && a.status === 'Pending');
  const checklist = checklistInstances.find((c) => c.id === shift?.checklistInstanceId);

  if (!shift) return <div className="space-y-3 p-5"><button onClick={onBack} className="font-bold text-teal-700">← My schedule</button>
    <p>{ack?.changeSummary || 'This shift is no longer assigned to you.'}</p>
    {ack && <button className="rounded-xl bg-teal-700 px-4 py-2 text-white" onClick={()=>respondAcknowledgement(ack.id,'Acknowledged')}>Acknowledge update</button>}</div>;

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onBack} className="w-9 h-9 rounded-full flex items-center justify-center text-charcoal">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="font-display font-black text-lg text-charcoal">Shift details</h1>
        <div className="w-9 h-9" />
      </div>

      {ack && (
        <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3 flex items-start gap-3 mb-4">
          <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
            <AlertCircle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-charcoal">Schedule updated</div>
            <div className="text-xs text-slate-600">{ack.changeSummary}</div>
          </div>
        </div>
      )}

      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 mb-4">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-10 h-10 rounded-full bg-[#0D9488]/10 flex items-center justify-center">
            <CalendarDays className="w-5 h-5 text-[#0D9488]" />
          </div>
          <div className="text-[11px] font-black uppercase tracking-widest text-[#0D9488]">{dateLabel(shift.dayIndex)}</div>
        </div>
        <div className="font-display font-black text-2xl tracking-tight text-charcoal mb-1">
          {shift.start} <span className="text-sm font-black text-slate-400">–</span> {shift.end}
        </div>
        <div className="flex items-center gap-2 mb-4">
          <span className="font-bold text-charcoal">{shift.role}</span>
          {ack && (
            <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-1 rounded-full bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/20">Change pending</span>
          )}
        </div>

        <ul className="divide-y divide-slate-100 -mx-2">
          <DetailRow icon={<MapPin className="w-4 h-4 text-[#0D9488]" />} label="Location" value={shift.location} />
          <DetailRow icon={<DoorOpen className="w-4 h-4 text-[#0D9488]" />} label="Assigned Area" value={shift.area} />
          <DetailRow icon={<Coffee className="w-4 h-4 text-[#0D9488]" />} label="Break" value={shift.break} />
          <DetailRow icon={<Clock className="w-4 h-4 text-[#0D9488]" />} label="Estimated Hours" value={`${shift.hours} hours`} />
          <DetailRow icon={<FileText className="w-4 h-4 text-[#0D9488]" />} label="Shift Notes" value={shift.notes || 'No notes for this shift.'} />
        </ul>
      </div>

      {checklist && (
        <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 mb-4">
          <div className="flex items-center justify-between mb-3">
            <div className="text-[11px] font-black uppercase tracking-widest text-[#0D9488] inline-flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" /> {checklist.templateName}
            </div>
            <span className="text-xs font-bold text-slate-500">{checklist.items.filter((i) => i.done).length}/{checklist.items.length}</span>
          </div>
          <div className="space-y-2">
            {checklist.items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center gap-2"><button onClick={() => toggleChecklistItem(checklist.id, item.id)} className="flex-1 flex items-center gap-2.5 text-left">
                <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${item.done ? 'bg-[#0D9488] border-[#0D9488]' : 'border-slate-300'}`}>
                  {item.done && <Check className="w-3.5 h-3.5 text-white" />}
                </span>
                <span className={`text-sm flex-1 ${item.done ? 'text-slate-400 line-through' : 'text-charcoal'}`}>{item.label}</span>
                {item.issue && <Flag className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
              </button>
                <button aria-label={'Report issue for ' + item.label} className="rounded-md p-1 text-slate-500 hover:bg-red-50" onClick={()=>setFlag({id:item.id,text:item.issue || ''})}><Flag size={14}/></button>
                {flag?.id === item.id && <form className="flex w-full gap-2" onSubmit={async e=>{e.preventDefault(); if (await flagChecklistIssue(checklist.id,item.id,flag.text)) setFlag(null);}}>
                  <input aria-label="Checklist issue" required className="min-w-0 flex-1 rounded-lg border px-2 text-sm" value={flag.text} onChange={e=>setFlag({...flag,text:e.target.value})}/>
                  <button className="text-sm font-bold text-teal-700">Save issue</button></form>}
              </div>
            ))}
          </div>
        </div>
      )}

      {ack && (
        <>
          <div className="rounded-2xl bg-amber-50 border border-amber-100 p-3 flex items-start gap-3 mb-4">
            <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center flex-shrink-0">
              <AlertCircle className="w-4 h-4 text-amber-600" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-charcoal">Response required</div>
              <div className="text-xs text-slate-600">Please confirm that you can work the updated shift.</div>
            </div>
          </div>
          <button onClick={() => respondAcknowledgement(ack.id, 'Acknowledged')} className="w-full h-12 rounded-2xl bg-[#0D9488] text-white font-bold text-sm inline-flex items-center justify-center gap-2 mb-2">
            <CheckCircle2 className="w-4 h-4" /> Confirm change
          </button>
          <button onClick={() => respondAcknowledgement(ack.id, 'Cannot work')} className="w-full h-12 rounded-2xl border border-[#0D9488]/40 text-[#0D9488] font-bold text-sm inline-flex items-center justify-center gap-2 mb-2">
            <X className="w-4 h-4" /> I cannot work this change
          </button>
        </>
      )}
      {shift.employeeId === session.staffId && <button onClick={()=>setTrading(true)} className="w-full rounded-2xl border py-3 font-bold text-teal-700">Propose trade</button>}
      {trading && <ProposeTradeModal shift={shift} shifts={tradeCandidates ?? []} onClose={()=>setTrading(false)} onSubmit={async (req)=>{if(await proposeTrade(req)) setTrading(false);}}/>}
      <button onClick={()=>{exportShifts([shift],week,session.timeZone);notify('Shift calendar downloaded.');}} className="w-full h-11 rounded-2xl text-[#0D9488] font-bold text-sm inline-flex items-center justify-center gap-2">
        <CalendarIcon className="w-4 h-4" /> Add to calendar
      </button>
    </div>
  );
};

const OpenShiftsScreen: React.FC<{ me: ReturnType<typeof useStaffHub>['staff'][number]; onBack: () => void }> = ({ me, onBack }) => {
  const { calendar } = useStaffHub();
  const { numbers } = calendar;
  const { shifts, trades, tradeCandidates, decideTrade, staffName, assignStaffToOpenShift } = useStaffHub();
  const [tab, setTab] = React.useState<'available' | 'mine'>(trades.some(t=>t.toEmployeeId===me.id && t.status==='Pending') ? 'mine' : 'available');
  const openShifts = shifts.filter((s) => s.status === 'Open');
  const myTrades = trades.filter(t=>t.fromEmployeeId === me.id || t.toEmployeeId === me.id);

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onBack} className="w-9 h-9 rounded-full flex items-center justify-center text-charcoal"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-display font-black text-lg text-charcoal">Open shifts</h1>
        <div className="w-9"/>
      </div>

      <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 mb-4">
        <button onClick={() => setTab('available')} className={`h-10 rounded-xl text-sm font-bold ${tab === 'available' ? 'bg-[#0D9488] text-white' : 'text-[#0D9488]'}`}>Available</button>
        <button onClick={() => setTab('mine')} className={`h-10 rounded-xl text-sm font-bold ${tab === 'mine' ? 'bg-[#0D9488] text-white' : 'text-[#0D9488]'}`}>My requests</button>
      </div>

      {tab === 'available' && (
        <>
          <div className="flex items-center justify-between text-xs text-slate-600 mb-4 px-1">
            <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-[#0D9488]" /> {CLUB_LOCATION}</div>
            <div className="flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488]" /> {openShifts.length} open</div>
          </div>
          {openShifts.length === 0 && <div className="text-sm text-slate-400 text-center py-10">No open shifts right now.</div>}
          {openShifts.map((s) => (
            <OpenShiftCard key={s.id} shift={s} eligible={s.department === me.department} onClaim={() => assignStaffToOpenShift(s.id, me.id)} />
          ))}
        </>
      )}

      {tab === 'mine' && (
        <div className="space-y-3">
          {myTrades.length === 0 && <div className="text-sm text-slate-400 text-center py-10">No trade requests yet.</div>}
          {myTrades.map((t) => {
            const from = [...shifts,...(tradeCandidates ?? [])].find((s) => s.id === t.fromShiftId);
            return (
              <div key={t.id} className="rounded-2xl bg-white border border-slate-100 shadow-sm p-4">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-black tracking-widest bg-[#0D9488]/10 text-[#0D9488] px-2 py-0.5 rounded-full">{t.status.toUpperCase()}</span>
                  <span className="text-[11px] text-slate-500">{t.proposedAt}</span>
                </div>
                <div className="text-sm text-charcoal">
                  {from ? `${WEEK_DAYS[from.dayIndex]} ${numbers[from.dayIndex]} · ${from.start}-${from.end}` : 'Shift'} → {staffName(t.toEmployeeId)}
                </div>
                {t.status === 'Pending' && t.toEmployeeId === me.id && <div className="my-2 flex gap-2 text-sm">
                  <button className="rounded-full bg-teal-700 px-3 py-1 text-white" onClick={()=>decideTrade(t.id,'Accepted')}>Accept</button>
                  <button className="rounded-full border px-3 py-1" onClick={()=>decideTrade(t.id,'Declined')}>Decline</button></div>}
                {t.message && <div className="text-xs text-slate-500 mt-1">"{t.message}"</div>}
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-3xl bg-[#0D9488]/5 border border-[#0D9488]/20 p-4 flex items-start gap-3 mt-3">
        <div className="w-10 h-10 rounded-full bg-[#0D9488]/10 flex items-center justify-center flex-shrink-0"><ArrowLeftRight className="w-5 h-5 text-[#0D9488]" /></div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-bold text-charcoal">Need to trade a shift?</div>
          <div className="text-xs text-slate-600 mt-0.5">Choose a shift in My Schedule and select “Propose trade”.</div>
        </div>
      </div>
    </div>
  );
};

const TasksScreen: React.FC<{ me: ReturnType<typeof useStaffHub>['staff'][number]; onBack: () => void }> = ({ me, onBack }) => {
  const { tasks, setTaskState } = useStaffHub();
  const myTasks = tasks.filter((t) => t.assigneeId === me.id);
  const open = myTasks.filter((t) => t.state !== 'Done');
  const done = myTasks.filter((t) => t.state === 'Done');

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onBack} className="w-9 h-9 rounded-full flex items-center justify-center text-charcoal"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-display font-black text-lg text-charcoal">My Tasks</h1>
        <div className="w-9 h-9" />
      </div>

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">OPEN ({open.length})</div>
      <div className="space-y-2 mb-6">
        {open.length === 0 && <div className="text-sm text-slate-400 py-4 text-center">Nothing assigned right now.</div>}
        {open.map((t) => (
          <button key={t.id} onClick={() => setTaskState(t.id, 'Done')} className="w-full rounded-2xl bg-white border border-slate-100 shadow-sm p-4 text-left">
            <div className="flex items-start justify-between gap-2">
              <span className="font-bold text-charcoal text-sm">{t.title}</span>
              {t.overdueDays ? (
                <span className="text-[10px] font-bold text-red-500 flex-shrink-0">{t.overdueDays}d overdue</span>
              ) : (
                <span className="text-[10px] text-slate-400 flex-shrink-0">{t.due}</span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-1 line-clamp-2">{t.detail}</p>
            <div className="text-[11px] text-[#0D9488] font-bold mt-2">Tap to mark done</div>
          </button>
        ))}
      </div>

      {done.length > 0 && (
        <>
          <div className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-400 mb-2">DONE ({done.length})</div>
          <div className="space-y-2">
            {done.map((t) => (
              <div key={t.id} className="rounded-2xl bg-slate-50 border border-slate-100 p-3 text-sm text-slate-400 line-through">{t.title}</div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};

const InboxScreen: React.FC<{ onOpenTasks:()=>void; onOpenRequests:()=>void; me: ReturnType<typeof useStaffHub>['staff'][number]; onOpenShift: (id: string) => void; onBack: () => void }> = ({ onOpenTasks, onOpenRequests, me, onOpenShift, onBack }) => {
  const { acknowledgements, tasks, logbook, trades, updateLogbookEntry, addLogbookComment } = useStaffHub();
  const [selected,setSelected] = React.useState('');
  const [comment,setComment] = React.useState('');
  const entry = logbook.find(l=>l.id===selected);
  const acks = acknowledgements.filter((a) => a.staffId === me.id && a.status === 'Pending');
  const overdue = tasks.filter((t) => t.assigneeId === me.id && t.state !== 'Done' && t.overdueDays);
  const followUps = logbook.filter((l) => l.assignedTo === me.id && l.status !== 'Resolved');

  const items = [
    ...trades.filter((t)=>t.toEmployeeId===me.id && t.status==='Pending').map(t=>({id:t.id, icon:<ArrowLeftRight size={16}/>, title:'Shift trade request',body:t.message || 'Review this proposed handoff or swap.',onClick:onOpenRequests})),
    ...acks.map((a) => ({ id: a.id, icon: <Bell className="w-4 h-4 text-amber-600" />, title: 'Shift change needs your response', body: a.changeSummary, onClick: () => onOpenShift(a.shiftId) })),
    ...overdue.map((t) => ({ id: t.id, icon: <ClipboardList className="w-4 h-4 text-red-500" />, title: t.title, body: `${t.overdueDays}d overdue`, onClick: onOpenTasks })),
    ...followUps.map((l) => ({ id: l.id, icon: <FileText className="w-4 h-4 text-[#0D9488]" />, title: l.title, body: `Assigned to you · ${l.category}`, onClick: () => {setSelected(l.id);setComment('');} })),
  ];

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onBack} className="w-9 h-9 rounded-full flex items-center justify-center text-charcoal"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-display font-black text-lg text-charcoal">Inbox</h1>
        <div className="w-9 h-9" />
      </div>
      <div className="space-y-2">
        {entry && <CenterModalShell onClose={()=>setSelected('')} ariaLabel="Logbook follow-up"><div className="flex justify-between"><h2 className="text-xl font-black">{entry.title}</h2><CloseBtn onClick={()=>setSelected('')}/></div>
          <p className="my-3 text-sm">{entry.body}</p><p className="text-xs text-slate-500">{entry.category} · {entry.status}</p>
          {entry.comments.map(c=><p key={c.id} className="my-2 rounded-lg bg-slate-50 p-2 text-sm">{c.body}</p>)}
          <form onSubmit={async e=>{e.preventDefault();if(await addLogbookComment(entry.id,comment,me.id)) setComment('');}} className="my-4 flex gap-2">
            <input aria-label="Add a comment" required value={comment} onChange={e=>setComment(e.target.value)} className="min-w-0 flex-1 rounded-md border p-2"/>
            <button className="font-bold text-teal-700">Comment</button></form>
          <button onClick={async()=>{if(await updateLogbookEntry(entry.id,{status:'Resolved'})) setSelected('');}} className="rounded-full bg-teal-700 px-4 py-2 text-white">Resolve follow-up</button></CenterModalShell>}
        {items.length === 0 && <div className="text-sm text-slate-400 text-center py-10">You're all caught up.</div>}
        {items.map((it) => (
          <button key={it.id} onClick={it.onClick} className="w-full rounded-2xl bg-white border border-slate-100 shadow-sm p-4 flex items-start gap-3 text-left">
            <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center flex-shrink-0">{it.icon}</div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-charcoal">{it.title}</div>
              <div className="text-xs text-slate-500 truncate">{it.body}</div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-300 flex-shrink-0 mt-2" />
          </button>
        ))}
      </div>
    </div>
  );
};

const ProfileScreen: React.FC<{ me: ReturnType<typeof useStaffHub>['staff'][number]; onBack: () => void }> = ({ me, onBack }) => {
  const { timeOff, shifts } = useStaffHub();
  const [timeOffOpen, setTimeOffOpen] = React.useState(false);
  const myTimeOff = timeOff.filter((t) => t.employeeId === me.id);
  const scheduledHours = shifts.filter((s) => s.employeeId === me.id).reduce((a, s) => a + s.hours, 0);
  const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button onClick={onBack} className="w-9 h-9 rounded-full flex items-center justify-center text-charcoal"><ArrowLeft className="w-5 h-5" /></button>
        <h1 className="font-display font-black text-lg text-charcoal">Profile</h1>
        <div className="w-9 h-9" />
      </div>

      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 mb-4 text-center">
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#2DD4BF] to-[#0D9488] text-white font-black text-xl flex items-center justify-center mx-auto mb-2">
          {me.name.split(' ').map((n) => n[0]).join('')}
        </div>
        <div className="font-display font-black text-lg text-charcoal">{me.name}</div>
        <div className="text-xs text-slate-500">{me.jobTitle} · {me.department}</div>
        <div className="text-xs text-[#0D9488] font-bold mt-2">{scheduledHours}h scheduled this week</div>
      </div>

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">AVAILABILITY</div>
      <div className="grid grid-cols-7 gap-1 mb-5">
        {DAY_LABELS.map((d, dow) => {
          const win = me.availability.find((a) => a.dayOfWeek === dow);
          return (
            <div key={d} className={`rounded-lg border p-1.5 text-center ${win ? 'bg-[#0D9488]/5 border-[#0D9488]/20' : 'bg-slate-50 border-slate-100'}`}>
              <div className="text-[9px] font-black text-slate-500">{d}</div>
              <div className="text-[8px] text-slate-400 mt-0.5">{win ? 'on' : 'off'}</div>
            </div>
          );
        })}
      </div>

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">PREFERRED HOURS</div>
      <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3 text-sm text-charcoal mb-5">{me.preferredHours}</div>

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">CERTIFICATIONS</div>
      <div className="flex flex-wrap gap-2 mb-5">
        {me.certifications.length === 0 && <div className="text-xs text-slate-400">None on file.</div>}
        {me.certifications.map((c) => (
          <span key={c.id} className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full border ${c.status === 'Current' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
            <Award className="w-3 h-3" /> {c.name}
          </span>
        ))}
      </div>

      <div className="flex items-center justify-between mb-2">
        <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488]">TIME OFF</div>
        <button onClick={() => setTimeOffOpen(true)} className="text-xs font-bold text-[#0D9488]">Request</button>
      </div>
      <div className="space-y-2">
        {myTimeOff.length === 0 && <div className="text-xs text-slate-400">No requests on file.</div>}
        {myTimeOff.map((t) => (
          <div key={t.id} className="rounded-xl bg-white border border-slate-100 p-3 flex items-center justify-between text-sm">
            <span className="text-charcoal">{t.kind} · {t.dayIndices.map((d) => WEEK_DAYS[d]).join(', ')}</span>
            <span className={`text-[11px] font-bold ${t.status === 'Approved' ? 'text-emerald-600' : t.status === 'Rejected' ? 'text-red-500' : 'text-amber-600'}`}>{t.status}</span>
          </div>
        ))}
      </div>

      {timeOffOpen && <RequestTimeOffModal employeeId={me.id} onClose={() => setTimeOffOpen(false)} />}
    </div>
  );
};

// ============================================================
// Reusable bits
// ============================================================

const RequestTimeOffModal: React.FC<{ employeeId: string; onClose: () => void }> = ({ employeeId, onClose }) => {
  const { addTimeOffRequest, calendar } = useStaffHub();
  const [kind, setKind] = React.useState<'PTO' | 'Unpaid'>('PTO');
  const [days, setDays] = React.useState<number[]>([]);
  const [reason, setReason] = React.useState('');

  const toggleDay = (d: number) => setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-sm" ariaLabel="Request time off">
      <div className="flex items-start justify-between mb-4">
        <h3 className="font-display font-black text-2xl tracking-tight text-charcoal">Request time off</h3>
        <CloseBtn onClick={onClose} />
      </div>
      <div className="space-y-4">
        <Field label="Type">
          <Select value={kind} onChange={(v) => setKind(v as 'PTO' | 'Unpaid')}>
            <option value="PTO">PTO</option>
            <option value="Unpaid">Unpaid</option>
          </Select>
        </Field>
        <Field label={"Days · " + calendar.weekLabel}>
          <div className="flex flex-wrap gap-1.5">
            {WEEK_DAYS.map((d, i) => (
              <button
                key={d}
                onClick={() => toggleDay(i)}
                className={`h-9 px-3 rounded-full text-xs font-bold border ${days.includes(i) ? 'bg-[#0D9488] text-white border-[#0D9488]' : 'bg-white text-slate-500 border-slate-200'}`}
              >
                {d}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Reason">
          <TextArea value={reason} onChange={setReason} rows={3} placeholder="Let your manager know why…" />
        </Field>
      </div>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100">Cancel</button>
        <button
          disabled={days.length === 0}
          onClick={async () => { if (await addTimeOffRequest({ employeeId, dayIndices: days, kind, reason: reason || 'No reason provided.' })) onClose(); }}
          className={`h-11 px-6 rounded-full font-bold text-sm shadow-sm ${days.length ? 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        >
          Submit request
        </button>
      </div>
    </CenterModalShell>
  );
};

const QuickTile: React.FC<{ icon: React.ReactNode; label: string; onClick?: () => void }> = ({ icon, label, onClick }) => (
  <button onClick={onClick} className="rounded-2xl bg-white border border-slate-100 shadow-sm p-3 flex flex-col items-center gap-1.5 hover:border-[#0D9488]/30">
    <div className="w-9 h-9 rounded-xl bg-[#0D9488]/5 flex items-center justify-center">{icon}</div>
    <div className="text-[11px] font-bold text-charcoal text-center leading-tight">{label}</div>
  </button>
);

const DetailRow: React.FC<{ icon: React.ReactNode; label: string; value: string }> = ({ icon, label, value }) => (
  <li className="flex items-start gap-3 py-3 px-2">
    <div className="w-8 h-8 rounded-lg bg-[#0D9488]/5 flex items-center justify-center flex-shrink-0">{icon}</div>
    <div className="flex-1 min-w-0">
      <div className="text-[10px] font-black uppercase tracking-widest text-slate-400">{label}</div>
      <div className="text-sm text-charcoal mt-0.5">{value}</div>
    </div>
  </li>
);

const OpenShiftCard: React.FC<{ shift: Shift; eligible: boolean; onClaim: () => void }> = ({ shift, eligible, onClaim }) => {
  const { calendar } = useStaffHub();
  const { dateLabel } = calendar;
  return (
  <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-4 mb-3">
    <div className="flex items-start justify-between gap-3 mb-3">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-[#0D9488]/10 flex items-center justify-center flex-shrink-0">
          <CalendarDays className="w-5 h-5 text-[#0D9488]" />
        </div>
        <div>
          <div className="text-[10px] font-black uppercase tracking-widest text-[#0D9488]">{dateLabel(shift.dayIndex)}</div>
          <div className="font-display font-black text-xl text-charcoal mt-0.5">{shift.start} – {shift.end}</div>
        </div>
      </div>
      {eligible && (
        <span className="text-[10px] font-bold px-2.5 py-1.5 rounded-full inline-flex items-center gap-1 whitespace-nowrap bg-[#0D9488]/10 text-[#0D9488] border border-[#0D9488]/20">
          <Zap className="w-3 h-3" /> Your department
        </span>
      )}
    </div>
    <div className="font-bold text-charcoal mb-1">{shift.role}</div>
    <div className="space-y-1 text-sm text-slate-600 mb-3">
      <div className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5 text-[#0D9488]" /> {shift.location}</div>
      <div className="flex items-center gap-2"><DoorOpen className="w-3.5 h-3.5 text-[#0D9488]" /> {shift.area}</div>
    </div>
    <div className="flex items-center gap-2 mb-3">
      <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-[#0D9488]/5 text-[#0D9488] inline-flex items-center gap-1 border border-[#0D9488]/20">
        <Clock className="w-3 h-3" /> {shift.hours}h
      </span>
    </div>
    <div className="pt-3 border-t border-slate-100 flex items-center justify-end">
      <button disabled={!eligible} title={!eligible ? 'Claims are limited to your department' : undefined} onClick={onClaim} className="h-9 px-4 rounded-full text-xs font-bold bg-[#0D9488] text-white">Claim shift</button>
    </div>
  </div>
  );
};

const BottomNav: React.FC<{ screen: Screen; setScreen: (s: Screen) => void; notifCount: number }> = ({ screen, setScreen, notifCount }) => {
  const items: Array<{ key: Screen; icon: React.ReactNode; label: string; badge?: number }> = [
    { key: 'my-schedule', icon: <Home className="w-5 h-5" />, label: 'Schedule' },
    { key: 'inbox', icon: <Inbox className="w-5 h-5" />, label: 'Inbox', badge: notifCount },
    { key: 'tasks', icon: <ListChecks className="w-5 h-5" />, label: 'Tasks' },
    { key: 'profile', icon: <User className="w-5 h-5" />, label: 'Profile' },
  ];
  const activeScreen: Screen = screen === 'shift-details' || screen === 'open-shifts' ? 'my-schedule' : screen;
  return (
    <div className="absolute bottom-0 left-0 right-0 h-[72px] bg-white/90 backdrop-blur-xl border-t border-slate-100 grid grid-cols-4">
      {items.map((it, idx) => {
        const active = it.key === activeScreen;
        return (
          <button key={`${it.key}-${idx}`} onClick={() => setScreen(it.key)} className="flex flex-col items-center justify-center gap-1 relative">
            {active && <div className="absolute top-0 h-0.5 w-6 rounded-full bg-[#0D9488]" />}
            {it.badge ? <span className="absolute top-1 right-1/2 translate-x-3 w-2 h-2 rounded-full bg-red-500" /> : null}
            <div className={active ? 'text-[#0D9488]' : 'text-slate-400'}>{it.icon}</div>
            <div className={`text-[10px] font-bold ${active ? 'text-[#0D9488]' : 'text-slate-400'}`}>{it.label}</div>
          </button>
        );
      })}
    </div>
  );
};

export default EmployeePortalPage;
