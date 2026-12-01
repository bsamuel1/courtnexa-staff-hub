import React from 'react';
import {
  Plus, Search, Users, CalendarDays, CheckCircle2, Circle, Inbox, Clock, Send, LayoutGrid, List,
  TrendingUp, Settings2,
} from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import { exportTasks } from './data/calendar';
import type { Task, TaskBucket, TaskCategory, TaskPriority, TaskState } from './data/types';
import { CenterModalShell, CloseBtn, Field, Select, TextArea, TextInput } from './shared/ui';

const CATEGORIES = ['All Tasks', 'Sales', 'Operations'] as const;
const BUCKETS: TaskBucket[] = ['Inbox', 'Today', 'Upcoming', 'Completed', 'Outbox'];

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  Low: 'bg-slate-100 text-slate-500',
  Normal: 'bg-sky-50 text-sky-600',
  High: 'bg-amber-50 text-amber-600',
  Urgent: 'bg-red-50 text-red-500',
};

const TasksTab: React.FC<{ onOpenStaff: (id: string) => void; focusTaskId?: string | null }> = ({ onOpenStaff, focusTaskId }) => {
  const { tasks, staffName } = useStaffHub();
  const {notify} = useStaffHub();
  const [cat, setCat] = React.useState<(typeof CATEGORIES)[number]>('All Tasks');
  const [bucket, setBucket] = React.useState<TaskBucket>('Outbox');
  const [layout, setLayout] = React.useState<'list' | 'grid'>('list');
  const [query, setQuery] = React.useState('');
  const [newOpen, setNewOpen] = React.useState(false);
  const [detailId, setDetailId] = React.useState<string | null>(null);

  React.useEffect(() => {
    function quickAdd(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      setNewOpen(true);
    }
    window.addEventListener('keydown', quickAdd);
    return () => window.removeEventListener('keydown', quickAdd);
  }, []);

  React.useEffect(() => {
    if (!focusTaskId) return;
    const t = tasks.find((x) => x.id === focusTaskId);
    if (t) {
      setBucket(t.bucket);
      setDetailId(t.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusTaskId]);

  const bucketCounts = React.useMemo(() => {
    return BUCKETS.reduce<Record<string, number>>((acc, b) => {
      acc[b] = tasks.filter((t) => t.bucket === b).filter((t) => cat === 'All Tasks' || t.category === cat).length;
      return acc;
    }, {});
  }, [cat, tasks]);

  const filtered = tasks.filter((t) => {
    if (cat !== 'All Tasks' && t.category !== cat) return false;
    if (t.bucket !== bucket) return false;
    if (!query) return true;
    return t.title.toLowerCase().includes(query.toLowerCase());
  });

  const outboxCount = tasks.filter((t) => t.bucket === 'Outbox').length;
  const detailTask = tasks.find((t) => t.id === detailId) ?? null;

  return (
    <>
      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display font-black text-3xl tracking-tight text-charcoal">Tasks</h2>
            <div className="text-sm text-slate-500 mt-1">
              {outboxCount} tasks in outbox <span className="ml-3">Press <kbd className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-mono">Ctrl</kbd> <kbd className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-[11px] font-mono">K</kbd> to quick add</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => {exportTasks(tasks); notify('Task calendar downloaded.');}} disabled={!tasks.some(t => t.dueDate)}
              title="Download dated tasks as a calendar file" className="inline-flex items-center gap-2 h-11 px-4 rounded-full bg-white border border-slate-200 text-charcoal font-bold text-sm hover:bg-slate-50 disabled:opacity-50">
              <CalendarDays className="w-4 h-4" />
              Export calendar
            </button>
            <button
              onClick={() => setNewOpen(true)}
              className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95"
            >
              <Plus className="w-4 h-4" />
              New Task
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1 mb-5 border-b border-slate-100">
          {CATEGORIES.map((c) => {
            const active = cat === c;
            return (
              <button
                key={c}
                onClick={() => setCat(c)}
                aria-pressed={active}
                className={`inline-flex items-center gap-2 px-2 sm:px-5 h-11 -mb-px border-b-2 text-sm font-bold transition-colors ${
                  active ? 'border-charcoal text-charcoal' : 'border-transparent text-slate-500 hover:text-charcoal'
                }`}
              >
                {c === 'All Tasks' && <CheckCircle2 className="w-4 h-4" />}
                {c === 'Sales' && <TrendingUp className="w-4 h-4" />}
                {c === 'Operations' && <Settings2 className="w-4 h-4" />}
                {c}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 mb-5">
          {BUCKETS.map((b) => {
            const active = bucket === b;
            const count = bucketCounts[b] ?? 0;
            const icon = {
              Inbox: <Inbox className="w-4 h-4" />,
              Today: <CalendarDays className="w-4 h-4" />,
              Upcoming: <Clock className="w-4 h-4" />,
              Completed: <CheckCircle2 className="w-4 h-4" />,
              Outbox: <Send className="w-4 h-4" />,
            }[b];
            return (
              <button
                key={b}
                onClick={() => setBucket(b)} aria-pressed={active}
                className={`inline-flex items-center gap-2 h-10 px-4 rounded-full text-sm font-bold transition-all ${
                  active ? 'bg-charcoal text-white shadow-sm' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {icon}
                {b} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-3 mb-5">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks…" aria-label="Search tasks"
              className="w-full h-12 pl-11 pr-4 rounded-full bg-slate-50 border border-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
            />
          </div>
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-slate-100 border border-slate-100">
            <button aria-label="List view" aria-pressed={layout === 'list'} onClick={() => setLayout('list')} className={`w-9 h-9 rounded-full flex items-center justify-center ${layout === 'list' ? 'bg-charcoal text-white' : 'text-slate-500'}`}>
              <List className="w-4 h-4" />
            </button>
            <button aria-label="Grid view" aria-pressed={layout === 'grid'} onClick={() => setLayout('grid')} className={`w-9 h-9 rounded-full flex items-center justify-center ${layout === 'grid' ? 'bg-charcoal text-white' : 'text-slate-500'}`}>
              <LayoutGrid className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className={layout === 'grid' ? 'grid grid-cols-1 lg:grid-cols-2 gap-4' : 'space-y-3'}>
          {filtered.map((t) => (
            <TaskRow key={t.id} t={t} assignee={staffName(t.assigneeId)} onOpen={() => setDetailId(t.id)} onOpenStaff={onOpenStaff} />
          ))}
          {filtered.length === 0 && <div className="text-sm text-slate-500 text-center py-10">No tasks match these filters.</div>}
        </div>

      </div>

      {newOpen && <NewTaskModal onClose={() => setNewOpen(false)} onCreated={(destination) => {
        setCat('All Tasks'); setBucket(destination); setQuery(''); setNewOpen(false);
      }} />}
      {detailTask && (
        <TaskDetailModal task={detailTask} onClose={() => setDetailId(null)} onOpenStaff={onOpenStaff} />
      )}
    </>
  );
};

const TaskRow: React.FC<{ t: Task; assignee: string; onOpen: () => void; onOpenStaff: (id: string) => void }> = ({ t, assignee, onOpen, onOpenStaff }) => {
  const { setTaskState } = useStaffHub();
  return (
    <div className="rounded-2xl border border-slate-100 bg-white hover:shadow-sm transition-shadow p-5 flex items-start gap-4">
      <button
        aria-label={`${t.state === 'Done' ? 'Reopen' : 'Complete'} ${t.title}`}
        onClick={(e) => { e.stopPropagation(); setTaskState(t.id, t.state === 'Done' ? 'To Do' : 'Done'); }}
        className="mt-1 w-6 h-6 rounded-full border-2 border-slate-300 hover:border-[#0D9488] flex items-center justify-center flex-shrink-0"
      >
        {t.state === 'Done' ? <CheckCircle2 className="w-5 h-5 text-[#0D9488]" /> : <Circle className="w-5 h-5 text-transparent" />}
      </button>

      <div className="flex-1 min-w-0">
        <button className="w-full text-left" onClick={onOpen}>
          <span className="flex flex-wrap items-center gap-2 mb-1.5">
            <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">{t.state}</span>
            <span className="text-slate-300">—</span>
            <span className="font-bold text-charcoal">{t.title}</span>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${PRIORITY_STYLES[t.priority]}`}>{t.priority}</span>
          </span>
          <span className="text-sm text-slate-500 line-clamp-2">{t.detail}</span>
        </button>

        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1 text-slate-500"><Clock className="w-3.5 h-3.5" /> {t.duration}</span>
          {t.labels.map((l) => (
            <span key={l} className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-semibold">{l}</span>
          ))}
          {t.overdueDays ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-red-50 border border-red-100 text-red-500 font-bold">
              <CalendarDays className="w-3.5 h-3.5" />
              {t.overdueDays}d overdue
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 text-slate-500"><CalendarDays className="w-3.5 h-3.5" /> {t.due || 'No due date'}</span>
          )}
          <button
            disabled={!t.assigneeId} onClick={() => t.assigneeId && onOpenStaff(t.assigneeId)}
            className="inline-flex items-center gap-1 text-slate-500 ml-auto hover:text-[#0D9488]"
          >
            <Users className="w-3.5 h-3.5" /> Assigned: <span className="font-bold text-charcoal">{assignee}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

const NewTaskModal: React.FC<{ onClose: () => void; onCreated: (bucket: TaskBucket) => void }> = ({ onClose, onCreated }) => {
  const { addTask, staff, calendar } = useStaffHub();
  const [title, setTitle] = React.useState('');
  const [detail, setDetail] = React.useState('');
  const [priority, setPriority] = React.useState<TaskPriority>('Normal');
  const [category, setCategory] = React.useState<TaskCategory>('Operations');
  const [assigneeId, setAssigneeId] = React.useState<string>('');
  const [due, setDue] = React.useState(calendar.today);

  async function createTask() {
    const bucket = due ? (due <= calendar.today ? 'Today' : 'Upcoming') : 'Inbox';
    const saved = await addTask({
      title, detail, state: 'To Do', priority, bucket, labels: [], duration: '30m',
      due, dueDate: due || undefined, assigneeId: assigneeId || null, category,
    });
    if (saved) onCreated(bucket);
  }

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-lg" ariaLabel="New task">
      <div className="flex items-start justify-between mb-6">
        <h3 className="font-display font-black text-3xl tracking-tight text-charcoal">New task</h3>
        <CloseBtn onClick={onClose} />
      </div>
      <div className="space-y-4">
        <Field label="Title">
          <TextInput value={title} onChange={setTitle} placeholder="What needs to happen?" />
        </Field>
        <Field label="Details">
          <TextArea value={detail} onChange={setDetail} rows={3} placeholder="Add context…" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Priority">
            <Select value={priority} onChange={(v) => setPriority(v as TaskPriority)}>
              {(['Low', 'Normal', 'High', 'Urgent'] as TaskPriority[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Field>
          <Field label="Category">
            <Select value={category} onChange={(v) => setCategory(v as TaskCategory)}>
              <option value="Operations">Operations</option>
              <option value="Sales">Sales</option>
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Assignee">
            <Select value={assigneeId} onChange={setAssigneeId}>
              <option value="">Unassigned</option>
              {staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label="Due">
            <input aria-label="Due date" type="date" value={due} onChange={e => setDue(e.target.value)}
              className="w-full min-w-0 h-11 px-3 rounded-2xl bg-white border border-slate-200 text-sm text-charcoal" />
          </Field>
        </div>
      </div>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100">Cancel</button>
        <button
          disabled={!title.trim()}
          onClick={createTask}
          className={`h-11 px-6 rounded-full font-bold text-sm shadow-sm ${title.trim() ? 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        >
          Create task
        </button>
      </div>
    </CenterModalShell>
  );
};

const TaskDetailModal: React.FC<{ task: Task; onClose: () => void; onOpenStaff: (id: string) => void }> = ({ task, onClose, onOpenStaff }) => {
  const { updateTask, setTaskState, staff, staffName } = useStaffHub();
  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-lg" ariaLabel="Task detail">
      <div className="flex items-start justify-between mb-4">
        <div>
          <span className={`inline-block text-[11px] font-bold px-2.5 py-1 rounded-full mb-2 ${PRIORITY_STYLES[task.priority]}`}>{task.priority}</span>
          <h3 className="font-display font-black text-2xl tracking-tight text-charcoal">{task.title}</h3>
        </div>
        <CloseBtn onClick={onClose} />
      </div>
      <p className="text-sm text-slate-600 mb-4">{task.detail}</p>
      <div className="rounded-2xl border border-slate-200 divide-y divide-slate-100 mb-4">
        <div className="grid grid-cols-2 divide-x divide-slate-100">
          <div className="p-4">
            <div className="text-[10px] font-black tracking-widest text-slate-400 mb-1">STATE</div>
            <Select value={task.state} onChange={(v) => setTaskState(task.id, v as TaskState)}>
              {(['To Do', 'In Progress', 'Blocked', 'Done'] as const).map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </div>
          <div className="p-4">
            <div className="text-[10px] font-black tracking-widest text-slate-400 mb-1">ASSIGNEE</div>
            <Select value={task.assigneeId ?? ''} onChange={(v) => updateTask(task.id, { assigneeId: v || null })}>
              <option value="">Unassigned</option>
              {staff.filter(s => s.active || s.id === task.assigneeId).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </div>
        </div>
        <div className="p-4 flex items-center justify-between">
          <div>
            <div className="text-[10px] font-black tracking-widest text-slate-400 mb-1">DUE</div>
            <div className="text-sm font-bold text-charcoal">{task.due || 'No due date'}{task.overdueDays ? ` · ${task.overdueDays}d overdue` : ''}</div>
          </div>
          {task.assigneeId && (
            <button onClick={() => { onClose(); onOpenStaff(task.assigneeId as string); }} className="text-xs font-bold text-[#0D9488]">
              View {staffName(task.assigneeId)}'s profile →
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center justify-end gap-3">
        <button onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100">Close</button>
      </div>
    </CenterModalShell>
  );
};

export default TasksTab;
