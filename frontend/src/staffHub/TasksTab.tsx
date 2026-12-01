import React from 'react';
import { AlertCircle, CalendarDays, CheckCircle2, ClipboardList, Clock, Plus, Search, Users } from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import { nextId } from './data/helpers';
import type { StaffMember, Task, TaskPriority, TaskState } from './data/types';
import { CenterModalShell, CloseBtn, Field, Select, TextArea, TextInput } from './shared/ui';

const TASK_VIEWS = [
  {name: 'All Tasks', icon: ClipboardList},
  {name: 'Overdue', icon: AlertCircle},
  {name: 'Today', icon: CalendarDays},
  {name: 'Upcoming', icon: Clock},
  {name: 'Completed', icon: CheckCircle2},
] as const;
type TaskView = typeof TASK_VIEWS[number]['name'];
const PRIORITIES: TaskPriority[] = ['Low', 'Normal', 'High', 'Urgent'];
const STATES: TaskState[] = ['To Do', 'In Progress', 'Blocked', 'Done'];
const PRIORITY_STYLES: Record<TaskPriority, string> = {
  Low: 'bg-slate-100 text-slate-600',
  Normal: 'bg-sky-50 text-sky-700',
  High: 'bg-amber-50 text-amber-700',
  Urgent: 'bg-red-50 text-red-700',
};
const primaryButton = 'inline-flex h-11 items-center justify-center gap-2 rounded-full bg-teal-700 px-5 text-sm font-bold text-white hover:bg-teal-800';
const secondaryButton = 'inline-flex h-11 items-center justify-center rounded-full border border-slate-200 px-5 text-sm font-bold hover:bg-slate-50';

type Props = {
  onOpenStaff?: (id: string) => void;
  focusTaskId?: string | null;
  onFocusHandled?: () => void;
};

function matchesAssignee(task: Task, filter: string, me: string) {
  if (filter === 'all') return true;
  if (filter === 'unassigned') return !task.assigneeIds.length;
  return task.assigneeIds.includes(filter === 'mine' ? me : filter.slice('person:'.length));
}

function dueLabel(task: Task) {
  if (task.overdueDays) return task.overdueDays + (task.overdueDays === 1 ? ' day overdue' : ' days overdue');
  return task.due || task.dueDate || 'No due date';
}

export default function TasksTab({onOpenStaff, focusTaskId, onFocusHandled}: Props) {
  const {tasks, staff, session, notify} = useStaffHub();
  const [filter, setFilter] = React.useState(session.manager ? 'all' : 'mine');
  const [view, setView] = React.useState<TaskView>('All Tasks');
  const [query, setQuery] = React.useState('');
  const [detailId, setDetailId] = React.useState<string | null>(null);
  const [editorId, setEditorId] = React.useState<string | null>(null);
  const [savedId, setSavedId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!session.manager) return;
    function quickAdd(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k' || document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      setEditorId('new');
    }
    window.addEventListener('keydown', quickAdd);
    return () => window.removeEventListener('keydown', quickAdd);
  }, [session.manager]);

  // Keep the full list open. From a narrower view, reveal the task even if its due date changed.
  React.useEffect(() => {
    const id = focusTaskId || savedId;
    if (!id) return;
    const task = tasks.find(t => t.id === id);
    if (task) {
      setQuery('');
      setView(current => current === 'All Tasks' || task.bucket === 'Inbox' ? 'All Tasks' : task.bucket);
      if (!matchesAssignee(task, filter, session.staffId)) setFilter(session.manager ? 'all' : 'mine');
      setDetailId(focusTaskId ? id : null);
      setEditorId(null);
    } else {
      notify('This task is no longer available.');
    }
    if (focusTaskId) onFocusHandled?.();
    if (savedId) setSavedId(null);
  }, [focusTaskId, savedId, tasks, session.staffId, session.manager, filter, onFocusHandled, notify]);

  const assigned = tasks.filter(task => matchesAssignee(task, filter, session.staffId));
  const search = query.trim().toLocaleLowerCase();
  const visible = assigned.filter(task => (view === 'All Tasks' || task.bucket === view) && (!search ||
    [task.title, task.detail, ...task.labels].some(text => text.toLocaleLowerCase().includes(search))));
  const detail = tasks.find(task => task.id === detailId);
  const editing = tasks.find(task => task.id === editorId);
  const canOpenProfile = session.manager ? onOpenStaff : undefined;
  const initialAssignees = filter === 'mine' ? [session.staffId] : filter.startsWith('person:') ? [filter.slice(7)] : [];

  return <>
    <section className="rounded-3xl border border-slate-100 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <h2 className="font-display text-3xl font-black tracking-tight text-charcoal">{session.manager ? 'Tasks' : 'My tasks'}</h2>
        {session.manager && <button className={primaryButton} onClick={() => setEditorId('new')}>
          <Plus size={16}/> New task
        </button>}
      </div>
      <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Task buckets">
        {TASK_VIEWS.map(({name, icon: Icon}) => <button key={name} onClick={() => setView(name)} aria-pressed={name === view}
          className={'inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-bold ' +
            (name === view ? 'bg-charcoal text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200')}>
          <Icon size={16}/>{name} ({name === 'All Tasks' ? assigned.length : assigned.filter(t => t.bucket === name).length})
        </button>)}
      </div>
      <div className="mb-5 flex flex-wrap gap-3">
        <div className="relative min-w-[180px] flex-1">
          <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"/>
          <input value={query} onChange={e => setQuery(e.target.value)} aria-label="Search tasks" placeholder="Search tasks…"
            className="h-11 w-full rounded-full border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm"/>
        </div>
        {session.manager && <select aria-label="Filter by assignee" value={filter} onChange={e => setFilter(e.target.value)}
          className="h-11 max-w-full rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold">
          <option value="mine">My tasks</option><option value="all">All staff</option><option value="unassigned">Unassigned</option>
          <optgroup label="Staff members">
            {staff.filter(person => person.id !== session.staffId).map(person =>
              <option key={person.id} value={'person:' + person.id}>{person.name}</option>)}
          </optgroup>
        </select>}
      </div>
      {visible.length ? <ul className="space-y-3">
        {visible.map(task => <li key={task.id}>
          <TaskRow task={task} onOpen={() => setDetailId(task.id)} onOpenStaff={canOpenProfile}/>
        </li>)}
      </ul> : <p className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-sm text-slate-500">
        {query ? 'No tasks match your search.' : view === 'All Tasks' ? 'No tasks for this assignment filter.' : 'No tasks in ' + view + ' for this assignment filter.'}
      </p>}
    </section>
    {detail && !editorId && <TaskDetails task={detail} onClose={() => setDetailId(null)} onEdit={() => setEditorId(detail.id)}/>}
    {session.manager && (editorId === 'new' || editing) && <TaskEditor key={editorId} task={editing}
      initialAssignees={initialAssignees} onClose={() => setEditorId(null)} onSaved={setSavedId}/>}
  </>;
}

function CompletionCheckbox({task, label}: {task: Task; label: string}) {
  const {setTaskState} = useStaffHub();
  const [pending, setPending] = React.useState<boolean | null>(null);
  async function change(checked: boolean) {
    setPending(checked);
    try { await setTaskState(task.id, checked ? 'Done' : 'To Do'); }
    finally { setPending(null); }
  }
  return <input type="checkbox" checked={pending ?? (task.state === 'Done')} disabled={pending !== null}
    aria-label={label} onChange={event => void change(event.target.checked)}
    className="h-5 w-5 shrink-0 cursor-pointer accent-teal-700"/>;
}

function TaskRow({task, onOpen, onOpenStaff}: {task: Task; onOpen: () => void; onOpenStaff?: Props['onOpenStaff']}) {
  const {staffName} = useStaffHub();
  const done = task.state === 'Done';
  return <article className="flex items-start gap-3 rounded-2xl border border-slate-200 p-4 sm:gap-4 sm:p-5">
    <div className="mt-1"><CompletionCheckbox task={task} label={(done ? 'Reopen ' : 'Complete ') + task.title}/></div>
    <div className="min-w-0 flex-1">
      <button onClick={onOpen} className="mb-1 text-left font-bold text-charcoal hover:text-teal-700">{task.title}</button>
      {task.detail && <p className="line-clamp-2 text-sm text-slate-600">{task.detail}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-slate-100 px-2 py-1 font-semibold text-slate-600">{task.state}</span>
        <span className={'rounded-full px-2 py-1 font-bold ' + PRIORITY_STYLES[task.priority]}>{task.priority}</span>
        <span className={'inline-flex items-center gap-1 ' + (task.bucket === 'Overdue' ? 'font-bold text-red-700' : 'text-slate-500')}>
          <CalendarDays size={14}/>{dueLabel(task)}
        </span>
        {task.duration && <span className="inline-flex items-center gap-1 text-slate-500"><Clock size={14}/>{task.duration}</span>}
        {task.labels.map(label => <span key={label} className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">{label}</span>)}
      </div>
      <div aria-label="Assignees" className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
        <Users size={14}/>{!task.assigneeIds.length && 'Unassigned'}
        {task.assigneeIds.map(id => onOpenStaff
          ? <button key={id} onClick={() => onOpenStaff(id)} className="rounded-full border border-slate-200 px-2 py-1 hover:border-teal-400">{staffName(id)}</button>
          : <span key={id} className="rounded-full border border-slate-200 px-2 py-1">{staffName(id)}</span>)}
      </div>
    </div>
  </article>;
}

function TaskDetails({task, onClose, onEdit}: {task: Task; onClose: () => void; onEdit: () => void}) {
  const {session, staffName} = useStaffHub();
  return <CenterModalShell onClose={onClose} widthClass="max-w-lg" ariaLabel="Task details">
    <div className="mb-4 flex items-start justify-between gap-3">
      <h3 className="font-display text-2xl font-black tracking-tight">{task.title}</h3>
      <CloseBtn onClick={onClose}/>
    </div>
    {task.detail && <p className="mb-5 whitespace-pre-wrap text-sm text-slate-600">{task.detail}</p>}
    <dl className="mb-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-3 text-sm">
      <dt className="text-slate-500">Assignees</dt><dd>{task.assigneeIds.length ? task.assigneeIds.map(staffName).join(', ') : 'Unassigned'}</dd>
      <dt className="text-slate-500">Due</dt><dd>{task.dueDate || task.due || 'No due date'}</dd>
      <dt className="text-slate-500">Priority</dt><dd>{task.priority}</dd>
      <dt className="text-slate-500">State</dt><dd>{task.state}</dd>
    </dl>
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
      <label className="inline-flex items-center gap-2 text-sm font-semibold">
        <CompletionCheckbox task={task} label={'Completed: ' + task.title}/>
        {task.assigneeIds.length > 1 ? 'Completed for all assignees' : 'Completed'}
      </label>
      {session.manager && <button className={secondaryButton} onClick={onEdit}>Edit task</button>}
    </div>
  </CenterModalShell>;
}

function Assignees({staff, selected, onChange}: {staff: StaffMember[]; selected: string[]; onChange: (ids: string[]) => void}) {
  const [search, setSearch] = React.useState('');
  const eligible = staff.filter(person => person.active || selected.includes(person.id));
  const options = eligible.filter(person => person.name.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim()));
  return <fieldset className="min-w-0 rounded-2xl border border-slate-200 p-3">
    <legend className="px-1 text-sm font-bold">Assignees ({selected.length})</legend>
    {eligible.length > 6 && <input type="search" value={search} onChange={e => setSearch(e.target.value)} aria-label="Find assignee"
      placeholder="Find a staff member…" className="mb-2 h-9 w-full rounded-lg border border-slate-200 px-3 text-sm"/>}
    <div className="max-h-44 overflow-y-auto">
      {options.map(person => <label key={person.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-slate-50">
        <input type="checkbox" checked={selected.includes(person.id)} className="h-4 w-4 accent-teal-700"
          onChange={e => onChange(e.target.checked ? [...selected, person.id] : selected.filter(id => id !== person.id))}/>
        {person.name}{!person.active && ' (inactive)'}
      </label>)}
      {!options.length && <p className="px-2 py-1 text-sm text-slate-500">No staff members match.</p>}
    </div>
  </fieldset>;
}

function TaskEditor({task, initialAssignees, onClose, onSaved}: {
  task?: Task; initialAssignees: string[]; onClose: () => void; onSaved: (id: string) => void;
}) {
  const {staff, calendar, addTask, updateTask} = useStaffHub();
  // Keep the new id across retries if a response is lost after the server commits.
  const [id] = React.useState(() => task?.id ?? nextId('task'));
  const [title, setTitle] = React.useState(task?.title ?? '');
  const [detail, setDetail] = React.useState(task?.detail ?? '');
  const [priority, setPriority] = React.useState<TaskPriority>(task?.priority ?? 'Normal');
  const [state, setState] = React.useState<TaskState>(task?.state ?? 'To Do');
  const [dueDate, setDueDate] = React.useState(task ? task.dueDate ?? '' : calendar.today);
  const [assigneeIds, setAssigneeIds] = React.useState(task?.assigneeIds ?? initialAssignees);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    const fields = {title: title.trim(), detail, priority, state, dueDate: dueDate || null, assigneeIds};
    const saved = task ? await updateTask(id, fields) : await addTask({id, ...fields});
    if (saved) onSaved(id);
  }

  return <CenterModalShell onClose={onClose} widthClass="max-w-lg" ariaLabel={task ? 'Edit task' : 'New task'}>
    <div className="mb-5 flex items-start justify-between gap-3">
      <h3 className="font-display text-2xl font-black">{task ? 'Edit task' : 'New task'}</h3><CloseBtn onClick={onClose}/>
    </div>
    <form onSubmit={save} className="space-y-4">
      <Field label="Title"><TextInput value={title} onChange={setTitle} placeholder="What needs to happen?"/></Field>
      <Field label="Details"><TextArea value={detail} onChange={setDetail} rows={3}/></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Priority"><Select value={priority} onChange={value => setPriority(value as TaskPriority)}>
          {PRIORITIES.map(value => <option key={value}>{value}</option>)}
        </Select></Field>
        <Field label="State"><Select value={state} onChange={value => setState(value as TaskState)}>
          {STATES.map(value => <option key={value}>{value}</option>)}
        </Select></Field>
      </div>
      <Field label="Due date">
        <input type="date" aria-label="Due date" value={dueDate} onChange={e => setDueDate(e.target.value)}
          className="h-11 w-full min-w-0 rounded-2xl border border-slate-200 px-3 text-sm"/>
      </Field>
      <Assignees staff={staff} selected={assigneeIds} onChange={setAssigneeIds}/>
      <div className="flex justify-end gap-2">
        <button type="button" className={secondaryButton} onClick={onClose}>Cancel</button>
        <button type="submit" className={primaryButton} disabled={!title.trim()}>{task ? 'Save changes' : 'Create task'}</button>
      </div>
    </form>
  </CenterModalShell>;
}
