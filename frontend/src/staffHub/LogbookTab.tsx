import React from 'react';
import {
  Plus, Search, AlertTriangle, Wrench, DollarSign, PackageSearch, HeartHandshake, StickyNote, ShieldAlert,
  MessageSquare, CheckCircle2, ArrowRightCircle, ClipboardList,
} from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import type { LogbookCategory, LogbookEntry, LogbookStatus, TaskPriority } from './data/types';
import { Avatar, CenterModalShell, CloseBtn, Field, Select, TextArea, TextInput } from './shared/ui';

const CATEGORIES: LogbookCategory[] = [
  'Member incident', 'Facility problem', 'POS/cash discrepancy', 'Lost and found', 'Maintenance update', 'VIP/member follow-up', 'Note for next manager',
];

const CATEGORY_ICON: Record<LogbookCategory, React.ReactNode> = {
  'Member incident': <ShieldAlert className="w-4 h-4" />,
  'Facility problem': <AlertTriangle className="w-4 h-4" />,
  'POS/cash discrepancy': <DollarSign className="w-4 h-4" />,
  'Lost and found': <PackageSearch className="w-4 h-4" />,
  'Maintenance update': <Wrench className="w-4 h-4" />,
  'VIP/member follow-up': <HeartHandshake className="w-4 h-4" />,
  'Note for next manager': <StickyNote className="w-4 h-4" />,
};

const STATUS_STYLES: Record<LogbookStatus, string> = {
  Open: 'bg-red-50 text-red-600 border-red-200',
  'In Progress': 'bg-amber-50 text-amber-600 border-amber-200',
  Resolved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  Low: 'bg-slate-100 text-slate-500',
  Normal: 'bg-sky-50 text-sky-600',
  High: 'bg-amber-50 text-amber-600',
  Urgent: 'bg-red-50 text-red-500',
};

const LogbookTab: React.FC<{ onOpenStaff: (id: string) => void; focusEntryId?: string | null }> = ({ onOpenStaff, focusEntryId }) => {
  const { logbook } = useStaffHub();
  const [category, setCategory] = React.useState<LogbookCategory | 'All'>('All');
  const [status, setStatus] = React.useState<LogbookStatus | 'All'>('All');
  const [query, setQuery] = React.useState('');
  const [newOpen, setNewOpen] = React.useState(false);
  const [detailId, setDetailId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (focusEntryId) setDetailId(focusEntryId);
  }, [focusEntryId]);

  const filtered = logbook.filter((e) => {
    if (category !== 'All' && e.category !== category) return false;
    if (status !== 'All' && e.status !== status) return false;
    if (query && !(`${e.title} ${e.body}`.toLowerCase().includes(query.toLowerCase()))) return false;
    return true;
  });

  const openCount = logbook.filter((e) => e.status !== 'Resolved').length;
  const detailEntry = logbook.find((e) => e.id === detailId) ?? null;

  return (
    <>
      <div className="flex items-start justify-between gap-6 mb-6">
        <div>
          <h2 className="font-display font-black text-2xl tracking-tight text-charcoal">Operations Logbook</h2>
          <p className="text-sm text-slate-500 mt-1">{openCount} open item{openCount === 1 ? '' : 's'} — incidents, facility notes, and handoffs for the next shift.</p>
        </div>
        <button
          onClick={() => setNewOpen(true)}
          className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95"
        >
          <Plus className="w-4 h-4" />
          New entry
        </button>
      </div>

      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-4 mb-4">
        <div className="relative mb-3">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the logbook…"
            className="w-full h-11 pl-11 pr-4 rounded-full bg-slate-50 border border-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['All', 'Open', 'In Progress', 'Resolved'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatus(s)}
              className={`h-9 px-4 rounded-full text-xs font-bold border transition ${
                status === s ? 'bg-charcoal text-white border-charcoal' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {s}
            </button>
          ))}
          <span className="w-px h-5 bg-slate-200 mx-1" />
          <button
            onClick={() => setCategory('All')}
            className={`h-9 px-4 rounded-full text-xs font-bold border transition ${
              category === 'All' ? 'bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/30' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
            }`}
          >
            All categories
          </button>
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-xs font-bold border transition ${
                category === c ? 'bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/30' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {CATEGORY_ICON[c]} {c}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((e) => (
          <LogbookRow key={e.id} entry={e} onOpen={() => setDetailId(e.id)} onOpenStaff={onOpenStaff} />
        ))}
        {filtered.length === 0 && <div className="text-sm text-slate-400 text-center py-10">No entries match your filters.</div>}
      </div>

      {newOpen && <NewLogbookModal onClose={() => setNewOpen(false)} />}
      {detailEntry && <LogbookDetailModal entry={detailEntry} onClose={() => setDetailId(null)} onOpenStaff={onOpenStaff} />}
    </>
  );
};

const LogbookRow: React.FC<{ entry: LogbookEntry; onOpen: () => void; onOpenStaff: (id: string) => void }> = ({ entry, onOpen, onOpenStaff }) => {
  const { staffName } = useStaffHub();
  return (
    <button onClick={onOpen} className="w-full text-left rounded-2xl border border-slate-100 bg-white hover:shadow-sm transition-shadow p-5">
      <div className="flex items-start gap-4">
        <div className="w-10 h-10 rounded-xl bg-[#0D9488]/10 text-[#0D9488] flex items-center justify-center flex-shrink-0">
          {CATEGORY_ICON[entry.category]}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="font-bold text-charcoal">{entry.title}</span>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${STATUS_STYLES[entry.status]}`}>{entry.status}</span>
            <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${PRIORITY_STYLES[entry.priority]}`}>{entry.priority}</span>
            {entry.linkedTaskId && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                <ClipboardList className="w-3 h-3" /> Task created
              </span>
            )}
          </div>
          <p className="text-sm text-slate-500 line-clamp-2">{entry.body}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{entry.category}</span>
            <span>·</span>
            <span>{entry.createdAt}</span>
            <span>·</span>
            <span
              role="button"
              onClick={(e) => { e.stopPropagation(); onOpenStaff(entry.authorId); }}
              className="hover:text-[#0D9488] font-semibold"
            >
              Logged by {staffName(entry.authorId)}
            </span>
            {entry.assignedTo && (
              <>
                <span>·</span>
                <span
                  role="button"
                  onClick={(e) => { e.stopPropagation(); onOpenStaff(entry.assignedTo as string); }}
                  className="hover:text-[#0D9488] font-semibold"
                >
                  Assigned to {staffName(entry.assignedTo)}
                </span>
              </>
            )}
            {entry.comments.length > 0 && (
              <span className="inline-flex items-center gap-1"><MessageSquare className="w-3.5 h-3.5" /> {entry.comments.length}</span>
            )}
          </div>
        </div>
      </div>
    </button>
  );
};

const NewLogbookModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { addLogbookEntry, staff, session } = useStaffHub();
  const [category, setCategory] = React.useState<LogbookCategory>('Member incident');
  const [title, setTitle] = React.useState('');
  const [body, setBody] = React.useState('');
  const [priority, setPriority] = React.useState<TaskPriority>('Normal');
  const authorId = session.staffId;
  const [assignedTo, setAssignedTo] = React.useState('');

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-lg" ariaLabel="New logbook entry">
      <div className="flex items-start justify-between mb-6">
        <h3 className="font-display font-black text-3xl tracking-tight text-charcoal">Log an entry</h3>
        <CloseBtn onClick={onClose} />
      </div>
      <div className="space-y-4">
        <Field label="Category">
          <Select value={category} onChange={(v) => setCategory(v as LogbookCategory)}>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Title">
          <TextInput value={title} onChange={setTitle} placeholder="Short summary" />
        </Field>
        <Field label="Details">
          <TextArea value={body} onChange={setBody} rows={4} placeholder="What happened, and what's needed next?" />
        </Field>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Priority">
            <Select value={priority} onChange={(v) => setPriority(v as TaskPriority)}>
              {(['Low', 'Normal', 'High', 'Urgent'] as TaskPriority[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </Select>
          </Field>
          <Field label="Logged by">
            <span className="text-sm font-bold">{session.name}</span>
          </Field>
          <Field label="Assign to">
            <Select value={assignedTo} onChange={setAssignedTo}>
              <option value="">Unassigned</option>
              {staff.filter((s) => s.active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
        </div>
      </div>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100">Cancel</button>
        <button
          disabled={!title.trim()}
          onClick={async () => {
            const saved = await addLogbookEntry({ category, title, body, authorId, assignedTo: assignedTo || null, status: 'Open', priority });
            if (saved) onClose();
          }}
          className={`h-11 px-6 rounded-full font-bold text-sm shadow-sm ${title.trim() ? 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        >
          Save entry
        </button>
      </div>
    </CenterModalShell>
  );
};

const LogbookDetailModal: React.FC<{ entry: LogbookEntry; onClose: () => void; onOpenStaff: (id: string) => void }> = ({ entry, onClose, onOpenStaff }) => {
  const { staff, staffName, updateLogbookEntry, addLogbookComment, convertLogbookToTask } = useStaffHub();
  const [comment, setComment] = React.useState('');
  const currentUser = useStaffHub().session;

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-xl" ariaLabel="Logbook entry">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black tracking-widest text-[#0D9488] mb-2">
            {CATEGORY_ICON[entry.category]} {entry.category.toUpperCase()}
          </div>
          <h3 className="font-display font-black text-2xl tracking-tight text-charcoal">{entry.title}</h3>
        </div>
        <CloseBtn onClick={onClose} />
      </div>

      <p className="text-sm text-slate-600 mb-4 leading-relaxed">{entry.body}</p>

      <div className="rounded-2xl border border-slate-200 p-4 grid grid-cols-2 gap-4 mb-4">
        <div>
          <div className="text-[10px] font-black tracking-widest text-slate-400 mb-1">STATUS</div>
          <Select value={entry.status} onChange={(v) => updateLogbookEntry(entry.id, { status: v as LogbookStatus })}>
            {(['Open', 'In Progress', 'Resolved'] as LogbookStatus[]).map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </div>
        <div>
          <div className="text-[10px] font-black tracking-widest text-slate-400 mb-1">ASSIGNED TO</div>
          <Select value={entry.assignedTo ?? ''} onChange={(v) => updateLogbookEntry(entry.id, { assignedTo: v || null })}>
            <option value="">Unassigned</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </div>
        <div className="col-span-2 flex items-center justify-between text-xs text-slate-500">
          <span>
            Logged by{' '}
            <button onClick={() => { onClose(); onOpenStaff(entry.authorId); }} className="font-bold text-[#0D9488]">{staffName(entry.authorId)}</button>
            {' '}· {entry.createdAt}
          </span>
          {!entry.linkedTaskId ? (
            <button
              onClick={() => convertLogbookToTask(entry.id)}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D9488] hover:underline"
            >
              <ArrowRightCircle className="w-3.5 h-3.5" /> Convert to task
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Task created
            </span>
          )}
        </div>
      </div>

      <div className="text-[11px] font-black tracking-widest text-slate-500 mb-2">COMMENTS ({entry.comments.length})</div>
      <div className="space-y-3 mb-4 max-h-48 overflow-y-auto">
        {entry.comments.map((c) => (
          <div key={c.id} className="flex items-start gap-3">
            <Avatar name={staffName(c.authorId)} size="sm" />
            <div className="flex-1 min-w-0">
              <div className="text-sm text-charcoal"><span className="font-bold">{staffName(c.authorId)}</span> {c.body}</div>
              <div className="text-[11px] text-slate-400">{c.at}</div>
            </div>
          </div>
        ))}
        {entry.comments.length === 0 && <div className="text-xs text-slate-400">No comments yet.</div>}
      </div>
      <div className="flex items-center gap-2">
        <TextInput value={comment} onChange={setComment} placeholder="Add a comment…" />
        <button
          disabled={!comment.trim()}
          onClick={() => { addLogbookComment(entry.id, comment, currentUser?.staffId ?? ''); setComment(''); }}
          className={`h-11 px-4 rounded-full font-bold text-sm flex-shrink-0 ${comment.trim() ? 'bg-charcoal text-white' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        >
          Post
        </button>
      </div>
    </CenterModalShell>
  );
};

export default LogbookTab;
