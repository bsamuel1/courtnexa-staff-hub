import React from 'react';
import NotificationsPanel from './staffHub/NotificationsPanel';
import TasksTab from './staffHub/TasksTab';
import {
  ArrowLeft, AlertCircle, CalendarDays, MapPin, DoorOpen, CheckCircle2, Users, Briefcase, Clock, Coffee,
  FileText, Zap, ChevronRight, User,
  ListChecks, Bell, X, Award, Check, Flag,
} from 'lucide-react';
import { useStaffHub } from './staffHub/data/StaffHubContext';
import { WEEK_DAYS, dayAt } from './staffHub/data/calendar';
import { initials, timeToHour, toDow } from './staffHub/data/helpers';
import type { Shift, StaffMember } from './staffHub/data/types';
import { CenterModalShell, CloseBtn, Field, Select, TextArea } from './staffHub/shared/ui';

type Screen = 'my-schedule' | 'shift-details' | 'open-shifts' | 'tasks' | 'profile';

const EmployeePortalPage: React.FC = () => {
  const [screen, setScreen] = React.useState<Screen>('my-schedule');
  const [activeShiftId, setActiveShiftId] = React.useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [focusTaskId, setFocusTaskId] = React.useState<string | null>(null);
  const { session, staff, publishedShifts, tasks, acknowledgements, taskNotifications, week, setWeek, calendar } = useStaffHub();
  React.useEffect(() => {
    setScreen(current => current === 'shift-details' ? 'my-schedule' : current);
    setActiveShiftId(null);
  }, [week]);
  const meId = session.staffId;
  const me = staff.find((s) => s.id === meId);
  if (!me) return <p role="alert" className="p-6">Your staff profile is unavailable.</p>;

  const openShiftDetails = (shiftId: string) => {
    setNotificationsOpen(false);
    setActiveShiftId(shiftId);
    setScreen('shift-details');
  };

  const myPendingAcks = acknowledgements.filter((a) => a.staffId === meId && a.status === 'Pending');
  const myTasks = tasks.filter(task => task.assigneeIds.includes(me.id) && task.state !== 'Done');
  const notifCount = myPendingAcks.length + taskNotifications.filter(notice => notice.recipientId === me.id && !notice.read).length;
  const myShifts = publishedShifts.filter(shift => shift.employeeId === me.id)
    .sort((a,b) => a.dayIndex - b.dayIndex || timeToHour(a.start) - timeToHour(b.start));

  return (
    <div className="flex h-[calc(100dvh-65px)] max-w-7xl flex-col pb-[env(safe-area-inset-bottom)] pt-3 sm:block sm:h-auto sm:pb-16 sm:pt-6">
      <div className="mb-3 flex shrink-0 flex-wrap items-end sm:mb-5 justify-between gap-4">
        <div>
          <h1 className="font-display font-black text-3xl tracking-tight sm:text-4xl">Staff app</h1>
          <p className="mt-1 text-sm text-slate-600">{me.name} · {me.jobTitle} · {me.department}</p>
        </div>
        <div className="flex items-center gap-2 rounded-full border bg-white p-1 text-sm">
          <button aria-label="Previous week" className="rounded-full px-3 py-1.5 hover:bg-slate-100" onClick={()=>setWeek(dayAt(week,-7))}>‹</button>
          <button title="Go to current week" onClick={()=>setWeek(calendar.currentWeek)} className="font-semibold">{calendar.weekLabel}</button>
          <button aria-label="Next week" className="rounded-full px-3 py-1.5 hover:bg-slate-100" onClick={()=>setWeek(dayAt(week,7))}>›</button>
        </div>
      </div>
      {notificationsOpen && <NotificationsPanel onClose={() => setNotificationsOpen(false)} onOpenShift={openShiftDetails}
        onOpenTask={id => { setNotificationsOpen(false); setFocusTaskId(id); setScreen('tasks'); }} />}
      <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[minmax(0,600px)_minmax(260px,1fr)]">
        <section className="relative flex min-h-0 min-w-0 flex-col sm:h-[min(820px,80dvh)] sm:min-h-[440px] overflow-hidden rounded-3xl border border-slate-200 bg-slate-50 pt-4 shadow-sm">
              {screen === 'my-schedule' && (
                <MyScheduleScreen me={me} onOpenShift={openShiftDetails} onOpenOpenShifts={() => setScreen('open-shifts')} />
              )}
              {screen === 'shift-details' && activeShiftId && (
                <ShiftDetailsScreen shiftId={activeShiftId} onBack={() => setScreen('my-schedule')} />
              )}
              {screen === 'open-shifts' && <OpenShiftsScreen me={me} onBack={() => setScreen('my-schedule')} onOpenShift={openShiftDetails} />}
              {screen === 'tasks' && <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-24">
                <TasksTab focusTaskId={focusTaskId} onFocusHandled={() => setFocusTaskId(null)} />
              </div>}
              {screen === 'profile' && <ProfileScreen me={me} onBack={() => setScreen('my-schedule')} />}

              <BottomNav screen={screen} setScreen={setScreen} notifCount={notifCount} onNotifications={() => setNotificationsOpen(true)} />
        </section>
        <aside className="hidden self-start rounded-3xl border border-slate-100 bg-white p-6 shadow-sm lg:block">
          <h2 className="font-display text-xl font-black">Your week</h2>
          <p className="mt-1 text-sm text-slate-500">{calendar.weekLabel}</p>
          <div className="my-4 grid grid-cols-2 gap-3">
            <button onClick={()=>setScreen('tasks')} className="rounded-xl bg-teal-50 p-4 text-left"><strong className="block text-2xl">{myTasks.length}</strong><span className="text-sm">Open tasks</span></button>
            <button onClick={()=>setNotificationsOpen(true)} className="rounded-xl bg-amber-50 p-4 text-left"><strong className="block text-2xl">{notifCount}</strong><span className="text-sm">Notifications</span></button>
          </div>
          {myShifts.map((s) => <button key={s.id} onClick={() => openShiftDetails(s.id)} className="block w-full border-t py-3 text-left hover:text-teal-700">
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

const MyScheduleScreen: React.FC<{ me: StaffMember; onOpenShift: (id: string) => void; onOpenOpenShifts: () => void }> = ({
  me,
  onOpenShift,
  onOpenOpenShifts,
}) => {
  const { calendar, publishedShifts: shifts, acknowledgements, checklistInstances } = useStaffHub();
  const { numbers, now: clock } = calendar;
  const [timeOffOpen, setTimeOffOpen] = React.useState(false);
  const myShifts = shifts.filter((s) => s.employeeId === me.id).sort((a, b) => a.dayIndex - b.dayIndex || timeToHour(a.start) - timeToHour(b.start));
  const pendingAck = acknowledgements.find((a) => a.staffId === me.id && a.status === 'Pending');

  const upNext = (() => {
    const inProgress = myShifts.find((s) => s.dayIndex === clock.dayIndex && timeToHour(s.start) <= clock.hour && timeToHour(s.end) > clock.hour);
    if (inProgress) return { shift: inProgress, status: 'in-progress' as const };
    const upcoming = myShifts.find((s) => s.dayIndex > clock.dayIndex || (s.dayIndex === clock.dayIndex && timeToHour(s.start) > clock.hour));
    return upcoming ? { shift: upcoming, status: 'upcoming' as const } : null;
  })();

  const nextChecklist = checklistInstances.find(c => c.id === upNext?.shift.checklistInstanceId);
  const scheduledHours = myShifts.reduce((a, s) => a + s.hours, 0);

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <div className="w-9 h-9 rounded-xl bg-[#0D9488]/10 flex items-center justify-center font-display font-black text-[#0D9488] text-lg"><CalendarDays size={18}/></div>
        <h2 className="font-display font-black text-lg text-charcoal">My Schedule</h2>
        <div className="w-9 h-9 rounded-full bg-white border border-slate-200 flex items-center justify-center text-[11px] font-bold text-[#0D9488]">
          {initials(me.name)}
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
                {upNext.shift.dayIndex === clock.dayIndex ? 'Today' : calendar.dateLabel(upNext.shift.dayIndex)}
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
            <CheckCircle2 className="w-3.5 h-3.5" /> {acknowledgements.some(a => a.shiftId === upNext.shift.id && a.status === 'Pending') ? 'Change pending' : 'Scheduled'}
          </span>
          {nextChecklist && (
            <div className="mt-3 text-xs font-bold text-[#0D9488] inline-flex items-center gap-1.5">
              <ListChecks className="w-3.5 h-3.5" />
              {nextChecklist.items.filter(i => i.done).length}/{nextChecklist.items.length} checklist items done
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
      <div className="grid grid-cols-2 gap-2">
        <QuickTile icon={<Users className="w-5 h-5 text-[#0D9488]" />} label="Open shifts" onClick={onOpenOpenShifts} />
        <QuickTile icon={<Briefcase className="w-5 h-5 text-[#0D9488]" />} label="Request time off" onClick={() => setTimeOffOpen(true)} />
      </div>

      {timeOffOpen && <RequestTimeOffModal employeeId={me.id} onClose={() => setTimeOffOpen(false)} />}
    </div>
  );
};

const ShiftDetailsScreen: React.FC<{ shiftId: string; onBack: () => void }> = ({ shiftId, onBack }) => {
  const { calendar, publishedShifts, session, notify, acknowledgements, respondAcknowledgement, checklistInstances, toggleChecklistItem, flagChecklistIssue } = useStaffHub();
  const { dateLabel } = calendar;
  const [flag,setFlag] = React.useState<{id:string; text:string}|null>(null);
  const shift = publishedShifts.find((s) => s.id === shiftId && s.employeeId === session.staffId);
  const ack = acknowledgements.find((a) => a.shiftId === shiftId && a.staffId === session.staffId && a.status === 'Pending');
  const checklist = checklistInstances.find((c) => c.id === shift?.checklistInstanceId);

  if (!shift) return <div className="space-y-3 p-5"><button onClick={onBack} className="font-bold text-teal-700">← My schedule</button>
    <p>This shift is no longer assigned to you.</p></div>;

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button aria-label="Back to schedule" onClick={onBack} className="w-9 h-9 rounded-full flex items-center justify-center text-charcoal">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h2 className="font-display font-black text-lg text-charcoal">Shift details</h2>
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
              <div key={item.id} className="flex flex-wrap items-center gap-2"><button role="checkbox" aria-label={item.label} aria-checked={item.done} onClick={() => toggleChecklistItem(checklist.id, item.id, !item.done)} className="flex-1 flex items-center gap-2.5 text-left">
                <span className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 ${item.done ? 'bg-[#0D9488] border-[#0D9488]' : 'border-slate-300'}`}>
                  {item.done && <Check className="w-3.5 h-3.5 text-white" />}
                </span>
                <span className={`text-sm flex-1 ${item.done ? 'text-slate-400 line-through' : 'text-charcoal'}`}>{item.label}</span>
                {item.issue && <Flag className="w-3.5 h-3.5 text-red-400 flex-shrink-0" />}
              </button>
                <button aria-label={'Report issue for ' + item.label} className="rounded-md p-1 text-slate-500 hover:bg-red-50" onClick={()=>setFlag({id:item.id,text:item.issue || ''})}><Flag size={14}/></button>
                {item.issue && <p className="ml-7 w-full text-xs text-red-700">{item.issue}</p>}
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
          <button onClick={async () => { if (await respondAcknowledgement(ack.id, 'Acknowledged')) notify('Shift confirmed.'); }} className="w-full h-12 rounded-2xl bg-[#0D9488] text-white font-bold text-sm inline-flex items-center justify-center gap-2 mb-2">
            <CheckCircle2 className="w-4 h-4" /> Confirm change
          </button>
          <button onClick={async () => { if (await respondAcknowledgement(ack.id, 'Cannot work')) { notify('Your manager has received your response.'); onBack(); } }} className="w-full h-12 rounded-2xl border border-[#0D9488]/40 text-[#0D9488] font-bold text-sm inline-flex items-center justify-center gap-2 mb-2">
            <X className="w-4 h-4" /> I cannot work this change
          </button>
        </>
      )}
      {flag && checklist && <CenterModalShell ariaLabel="Report checklist issue" onClose={() => setFlag(null)} widthClass="max-w-sm">
        <div className="mb-3 flex items-center justify-between"><h3 className="font-display text-xl font-black">Report checklist issue</h3><CloseBtn onClick={() => setFlag(null)} /></div>
        <form onSubmit={async event => {
          event.preventDefault();
          if (await flagChecklistIssue(checklist.id, flag.id, flag.text.trim())) { setFlag(null); notify('Checklist issue saved.'); }
        }}>
          <Field label="Checklist issue"><TextArea value={flag.text} onChange={text => setFlag({...flag,text})} rows={3}/></Field>
          <button type="submit" className="mt-4 rounded-full bg-teal-700 px-5 py-2 text-sm font-bold text-white">Save issue</button>
        </form>
      </CenterModalShell>}
    </div>
  );
};

const OpenShiftsScreen: React.FC<{
  me: StaffMember; onBack: () => void; onOpenShift: (id: string) => void;
}> = ({ me, onBack, onOpenShift }) => {
  const { publishedShifts, assignStaffToOpenShift, notify } = useStaffHub();
  const open = publishedShifts.filter(s => s.status === 'Open' && !s.employeeId)
    .sort((a,b) => a.dayIndex - b.dayIndex || timeToHour(a.start) - timeToHour(b.start));
  return <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-24 pt-2">
    <div className="mb-4 flex items-center justify-between"><button aria-label="Back to schedule" onClick={onBack} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-slate-100"><ArrowLeft size={18}/></button>
      <h2 className="font-display text-lg font-black">Open shifts</h2><span className="w-9"/></div>
    {open.length === 0 && <p className="rounded-2xl bg-white p-5 text-sm text-slate-600">No published open shifts this week.</p>}
    {open.map(shift => <OpenShiftCard key={shift.id} shift={shift} eligible={shift.department === me.department} onClaim={async () => {
      if (await assignStaffToOpenShift(shift.id, me.id)) { notify('Shift added to your schedule.'); onOpenShift(shift.id); }
    }} />)}
  </div>;
};

function displayHour(hour: number) {
  const minutes = Math.round(hour * 60);
  return new Date(Date.UTC(2000,0,1,0,minutes)).toLocaleTimeString('en-US', {hour:'numeric', minute:'2-digit', timeZone:'UTC'});
}

const ProfileScreen: React.FC<{ me: StaffMember; onBack: () => void }> = ({ me, onBack }) => {
  const { timeOff, publishedShifts: shifts, calendar } = useStaffHub();
  const [timeOffOpen, setTimeOffOpen] = React.useState(false);
  const myTimeOff = timeOff.filter((t) => t.employeeId === me.id);
  const scheduledHours = shifts.filter((s) => s.employeeId === me.id).reduce((a, s) => a + s.hours, 0);
  const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar px-5 pt-2 pb-24">
      <div className="flex items-center justify-between mb-4">
        <button aria-label="Back to schedule" onClick={onBack} className="w-9 h-9 rounded-full flex items-center justify-center text-charcoal"><ArrowLeft className="w-5 h-5" /></button>
        <h2 className="font-display font-black text-lg text-charcoal">Profile</h2>
        <div className="w-9 h-9" />
      </div>

      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 mb-4 text-center">
        <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#2DD4BF] to-[#0D9488] text-white font-black text-xl flex items-center justify-center mx-auto mb-2">
          {initials(me.name)}
        </div>
        <div className="font-display font-black text-lg text-charcoal">{me.name}</div>
        <div className="text-xs text-slate-500">{me.jobTitle} · {me.department}</div>
        <div className="text-xs text-[#0D9488] font-bold mt-2">{scheduledHours}h scheduled this week</div>
      </div>

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">AVAILABILITY</div>
      <dl className="mb-5 divide-y rounded-2xl border bg-white px-3">
        {dayLabels.map((day,index) => {
          const dow = toDow(index);
          const windows = me.availability.filter(a => a.dayOfWeek === dow);
          const blocked = me.unavailable.filter(a => a.dayOfWeek === dow);
          return <div key={day} className="flex items-start justify-between gap-2 py-2 text-xs">
            <dt className="font-bold">{day}</dt><dd className="text-right">
              {windows.length ? windows.map(w => w.start + ' – ' + w.end).join(', ') : 'No hours on file'}
              {blocked.map((w,index) => <div key={index} className="mt-1 text-amber-700">{['Unavailable', w.beforeHour != null && ('before ' + displayHour(w.beforeHour)), w.afterHour != null && ('after ' + displayHour(w.afterHour))].filter(Boolean).join(' ')}{w.reason && (' · ' + w.reason)}</div>)}
            </dd>
          </div>;
        })}
      </dl>

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">PREFERRED HOURS</div>
      <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3 text-sm text-charcoal mb-5">{me.preferredHours || 'No preference on file.'}</div>

      <div className="text-[11px] font-black uppercase tracking-[0.2em] text-[#0D9488] mb-2">CERTIFICATIONS</div>
      <div className="flex flex-wrap gap-2 mb-5">
        {me.certifications.length === 0 && <div className="text-xs text-slate-400">None on file.</div>}
        {me.certifications.map((c) => (
          <span key={c.id} className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full border ${c.status === 'Current' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
            <Award className="w-3 h-3" /> {c.name} · {c.status}{c.expires && (' · ' + c.expires)}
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
            <span className="text-charcoal">{t.kind} · {t.dayIndices.map(calendar.dateLabel).join(', ')}{t.reason && <small className="block text-slate-600">{t.reason}</small>}{t.reviewNote && <small className="block text-slate-600">Manager note · {t.reviewNote}</small>}</span>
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
  const { addTimeOffRequest, calendar, notify } = useStaffHub();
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
                key={d} aria-pressed={days.includes(i)} aria-label={calendar.dateLabel(i)}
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
          onClick={async () => { if (await addTimeOffRequest({ employeeId, dayIndices: days, kind, reason: reason.trim() })) { notify('Time-off request submitted.'); onClose(); } }}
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
  <article aria-label={dateLabel(shift.dayIndex) + " · " + shift.role} className="rounded-3xl bg-white border border-slate-100 shadow-sm p-4 mb-3">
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
      <button disabled={!eligible} title={!eligible ? 'Claims are limited to your department' : undefined} onClick={onClaim} className="h-9 px-4 rounded-full text-xs font-bold bg-[#0D9488] text-white disabled:bg-slate-200 disabled:text-slate-500">Claim shift</button>
    </div>
  </article>
  );
};

const BottomNav: React.FC<{ screen: Screen; setScreen: (s: Screen) => void; notifCount: number; onNotifications: () => void }> = ({ screen, setScreen, notifCount, onNotifications }) => {
  const items: Array<{ key: Screen | 'notifications'; icon: React.ReactNode; label: string; badge?: number }> = [
    { key: 'my-schedule', icon: <CalendarDays className="w-5 h-5" />, label: 'Schedule' },
    { key: 'notifications', icon: <Bell className="w-5 h-5" />, label: 'Notifications', badge: notifCount },
    { key: 'tasks', icon: <ListChecks className="w-5 h-5" />, label: 'Tasks' },
    { key: 'profile', icon: <User className="w-5 h-5" />, label: 'Profile' },
  ];
  const activeScreen: Screen = screen === 'shift-details' || screen === 'open-shifts' ? 'my-schedule' : screen;
  return (
    <nav aria-label="Staff app navigation" className="absolute bottom-0 left-0 right-0 h-[72px] bg-white/90 backdrop-blur-xl border-t border-slate-100 grid grid-cols-4">
      {items.map((it, idx) => {
        const active = it.key === activeScreen;
        return (
          <button key={`${it.key}-${idx}`} aria-label={it.label} title={it.badge ? it.badge + " pending or unread" : undefined} aria-current={active ? "page" : undefined} onClick={() => it.key === "notifications" ? onNotifications() : setScreen(it.key)} className="flex flex-col items-center justify-center gap-1 relative">
            {active && <div className="absolute top-0 h-0.5 w-6 rounded-full bg-[#0D9488]" />}
            {it.badge ? <span aria-hidden="true" className="absolute top-1 right-1/2 translate-x-3 w-2 h-2 rounded-full bg-red-500" /> : null}
            <div className={active ? 'text-[#0D9488]' : 'text-slate-400'}>{it.icon}</div>
            <div className={`text-[10px] font-bold ${active ? 'text-[#0D9488]' : 'text-slate-400'}`}>{it.label}</div>
          </button>
        );
      })}
    </nav>
  );
};

export default EmployeePortalPage;
