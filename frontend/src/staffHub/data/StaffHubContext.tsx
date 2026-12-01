import React from 'react';
import { ApiError, employeeView, request, type Session } from '../../api';
import { calendar } from './calendar';
import type { CandidateScore, ShiftChange } from './helpers';
import type { Acknowledgement, AckStatus, ActivityEntry, ChecklistInstance, ChecklistTemplate, Department,
  LogbookEntry, ScheduleTemplate, Shift, StaffMember, Task, TaskState, TimeOffRequest, TimeOffStatus, TradeRequest, TradeStatus } from './types';

export type TradeCandidate = Pick<Shift, 'id' | 'employeeId' | 'dayIndex' | 'start' | 'end' | 'role' | 'department'>;

type HubState = {
  week: string; revision: number; staff: StaffMember[]; shifts: Shift[]; publishedShifts: Shift[];
  scheduleStatus: 'Published' | 'Draft'; tasks: Task[]; timeOff: TimeOffRequest[]; trades: TradeRequest[];
  publishDiff: ShiftChange[]; recommendations: Record<string,CandidateScore[]>;
  tradeCandidates?: TradeCandidate[]; acknowledgements: Acknowledgement[]; logbook: LogbookEntry[];
  checklistTemplates: ChecklistTemplate[]; checklistInstances: ChecklistInstance[];
  scheduleTemplates: ScheduleTemplate[]; activity: ActivityEntry[];
};

type Command = (name: string, payload: Record<string, unknown>) => Promise<boolean>;
function actions(send: Command) {
  return {
    addStaff: (member: Omit<StaffMember,'id'>) => send('addStaff',{member}),
    updateStaff: (id: string, patch: Partial<StaffMember>) => send('updateStaff',{id,patch}),
    addManagerNote: (staffId: string,note: string,author: string) => send('addManagerNote',{staffId,note,author}),
    upsertShift: (s: Shift) => send('upsertShift',{s}),
    deleteShift: (id: string) => send('deleteShift',{id}),
    moveShiftToCell: (shiftId: string, department: Department, targetDayIndex: number) => send('moveShiftToCell',{shiftId,department,targetDayIndex}),
    swapShiftEmployees: (sourceId: string,targetId: string) => send('swapShiftEmployees',{sourceId,targetId}),
    duplicateShift: (s: Shift) => send('duplicateShift',{s}),
    bulkUpdateShifts: (ids: string[],patch: Partial<Shift>) => send('bulkUpdateShifts',{ids,patch}),
    bulkDeleteShifts: (ids: string[]) => send('bulkDeleteShifts',{ids}),
    copyShiftsToDay: (shiftIds: string[], targetDayIndex: number) => send('copyShiftsToDay',{shiftIds,targetDayIndex}),
    copyDepartmentToDepartment: (source: Department,target: Department) => send('copyDepartmentToDepartment',{source,target}),
    assignStaffToOpenShift: (shiftId: string,staffId: string) => send('assignStaffToOpenShift',{shiftId,staffId}),
    publishSchedule: () => send('publishSchedule',{}),
    unpublishSchedule: () => send('unpublishSchedule',{}),
    saveScheduleTemplate: (name: string) => send('saveScheduleTemplate',{name}),
    applyScheduleTemplate: (templateId: string) => send('applyScheduleTemplate',{templateId}),
    addTimeOffRequest: (req: Omit<TimeOffRequest,'id'|'status'|'submittedAt'>) => send('addTimeOffRequest',{req}),
    decideTimeOff: (id: string,next: TimeOffStatus,note?: string) => send('decideTimeOff',{id,next,note}),
    proposeTrade: (req: Omit<TradeRequest,'id'|'status'|'proposedAt'>) => send('proposeTrade',{req}),
    decideTrade: (id: string,next: TradeStatus) => send('decideTrade',{id,next}),
    approveTrade: (t: TradeRequest) => send('approveTrade',{t}),
    respondAcknowledgement: (id: string,next: AckStatus) => send('respondAcknowledgement',{id,next}),
    addLogbookEntry: (entry: Omit<LogbookEntry,'id'|'createdAt'|'comments'>) => send('addLogbookEntry',{entry}),
    updateLogbookEntry: (id: string,patch: Partial<LogbookEntry>) => send('updateLogbookEntry',{id,patch}),
    addLogbookComment: (id: string,body: string,authorId: string) => send('addLogbookComment',{id,body,authorId}),
    convertLogbookToTask: (id: string) => send('convertLogbookToTask',{id}),
    addTask: (task: Omit<Task,'id'|'createdAt'>) => send('addTask',{task}),
    updateTask: (id: string,patch: Partial<Task>) => send('updateTask',{id,patch}),
    setTaskState: (id: string,state: TaskState) => send('setTaskState',{id,state}),
    addChecklistTemplate: (tpl: Omit<ChecklistTemplate,'id'>) => send('addChecklistTemplate',{tpl}),
    updateChecklistTemplate: (id: string,patch: Partial<ChecklistTemplate>) => send('updateChecklistTemplate',{id,patch}),
    deleteChecklistTemplate: (id: string) => send('deleteChecklistTemplate',{id}),
    attachChecklistToShift: (shiftId: string,templateId: string) => send('attachChecklistToShift',{shiftId,templateId}),
    removeChecklistFromShift: (shiftId: string) => send('removeChecklistFromShift',{shiftId}),
    toggleChecklistItem: (instanceId: string,itemId: string) => send('toggleChecklistItem',{instanceId,itemId}),
    flagChecklistIssue: (instanceId: string,itemId: string,issue: string) => send('flagChecklistIssue',{instanceId,itemId,issue}),
    createLogbookFromChecklistIssue: (instanceId: string,itemId: string,category: LogbookEntry['category']) => send('createLogbookFromChecklistIssue',{instanceId,itemId,category}),
    createTaskFromChecklistIssue: (instanceId: string,itemId: string,assigneeId: string|null) => send('createTaskFromChecklistIssue',{instanceId,itemId,assigneeId}),
  };
}

type Context = HubState & ReturnType<typeof actions> & {
  notify: (message:string) => void; session: Session; calendar: ReturnType<typeof calendar>; setWeek: (week:string) => void;
  getStaff: (id: string|null|undefined) => StaffMember|undefined;
  staffName: (id: string|null|undefined) => string;
  getPublishDiff: () => ShiftChange[];
};
const Hub = React.createContext<Context|null>(null);
export function useStaffHub() {
  const hub = React.useContext(Hub);
  if (!hub) throw new Error('Staff Hub requires a signed-in session.');
  return hub;
}

export function StaffHubProvider({session,children}: {session: Session; children: React.ReactNode}) {
  const [snapshot, setSnapshot] = React.useState<HubState|null>(null);
  const [error,setError] = React.useState('');
  const [busy,setBusy] = React.useState(false);
  const [notice,setNotice] = React.useState('');
  React.useEffect(() => {
    if (!notice) return;
    const timeout = setTimeout(()=>setNotice(''),4500);
    return () => clearTimeout(timeout);
  }, [notice]);
  const [formGeneration, resetForms] = React.useReducer(n=>n+1,0);
  const [now,setNow] = React.useState(() => new Date());
  const current = React.useRef<HubState|null>(null);
  const queue = React.useRef(Promise.resolve());
  const outstanding = React.useRef(0);
  const generation = React.useRef(0);
  const view = employeeView || !session.manager ? 'employee' : 'manager';

  function accept(state: HubState) { current.current = state; setSnapshot(state); }
  async function load(week?: string) {
    return request<HubState>('hub/?' + new URLSearchParams(week ? {week,view} : {view}));
  }
  const isEditing = () => Boolean(document.querySelector('[role="dialog"]') || document.activeElement?.matches('input,textarea,select'));
  async function refresh(manual = false) {
    if (outstanding.current || document.hidden || (!manual && isEditing())) return;
    const before = current.current;
    try {
      const updated = await load(before?.week);
      if (current.current === before && !outstanding.current && (manual || !isEditing())) accept(updated);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the staff hub.'); }
  }
  React.useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => { setNow(new Date()); void refresh(); }, 60000);
    const refocus = () => void refresh();
    window.addEventListener('focus',refocus);
    document.addEventListener('visibilitychange',refocus);
    return () => { clearInterval(timer); window.removeEventListener('focus',refocus); document.removeEventListener('visibilitychange',refocus); };
  }, [view]);

  function enqueue(run: () => Promise<void>): Promise<boolean> {
    const ticket = generation.current;
    outstanding.current++; setBusy(true);
    const operation = queue.current.then(async () => {
      if (generation.current !== ticket) return false;
      try { await run(); setError(''); return true; }
      catch (e) {
        generation.current++;
        if (e instanceof ApiError && e.status === 409 && e.state) {accept(e.state as HubState); resetForms();}
        setError(e instanceof Error ? e.message : 'Could not save your change.');
        return false;
      }
    }).finally(() => { if (--outstanding.current === 0) setBusy(false); });
    queue.current = operation.then(() => {});
    return operation;
  }
  const send: Command = (name,payload) => {
    const week = current.current!.week;
    return enqueue(async () => {
      if (current.current?.week !== week) throw new Error('The selected week changed. Please retry on the intended week.');
      const result = await request<{state: HubState}>('commands/',{ name,payload,week,view,revision:current.current.revision });
      accept(result.state);
    });
  };
  const setWeek = (week: string) => { if (week !== current.current?.week) void enqueue(async () => accept(await load(week))); };

  return <>
    {notice && !error && !busy && <div role="status" className="fixed bottom-4 right-4 z-[140] rounded-xl bg-teal-900 px-4 py-2 text-sm text-white shadow-lg">{notice}</div>}
    {error && <div role="alert" className="fixed top-3 left-1/2 z-[160] flex w-[min(94vw,42rem)] -translate-x-1/2 items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 shadow-lg">
      <span className="flex-1">{error}</span><button className="font-bold" onClick={() => {setError(''); void refresh(true);}}>Refresh</button>
      <button aria-label="Dismiss error" onClick={() => setError('')}>×</button></div>}
    {busy && <div role="status" aria-live="polite" className="fixed inset-0 z-[150] cursor-progress">
      <span className="absolute bottom-4 right-4 rounded-full bg-charcoal px-4 py-2 text-sm text-white">Updating…</span></div>}
    {snapshot ? <Hub.Provider key={formGeneration} value={{ ...snapshot,...actions(send),session,setWeek,notify:setNotice,calendar:calendar(snapshot.week,session.timeZone,now),
      getStaff:id=>snapshot.staff.find(s=>s.id===id),staffName:id=>snapshot.staff.find(s=>s.id===id)?.name ?? 'Unassigned',
      getPublishDiff:()=>snapshot.publishDiff }}>{children}</Hub.Provider> :
      <p role="status" className="px-8 py-12 text-slate-600">{error ? 'Staff Hub could not load.' : 'Loading staff hub…'}</p>}
  </>;
}