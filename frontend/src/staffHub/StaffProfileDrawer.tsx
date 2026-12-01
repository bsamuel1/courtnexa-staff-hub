import React from 'react';
import {
  Mail, Phone, Pencil, Check, X, Award, CalendarDays, ListChecks, MessageSquarePlus, Copy,
} from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import { Avatar, CloseBtn, Field, Select, SlideoutShell, TextInput } from './shared/ui';
import { DEPARTMENTS, WEEK_DAYS } from './data/calendar';
import type { Department, Role } from './data/types';
import { allowedRoles, AvailabilityFields, BlockedFields, CertificationFields, blockedLabel, DAY_LABELS } from './StaffProfileFields';

const StaffProfileDrawer: React.FC<{ staffId: string; onClose: () => void; onOpenTask?: (id: string) => void }> = ({ staffId, onClose, onOpenTask }) => {
  const { calendar } = useStaffHub();
  const { numbers } = calendar;
  const { getStaff, staffName, shifts, tasks, setTaskState, timeOff, checklistInstances, activity, addManagerNote, session } = useStaffHub();
  const member = getStaff(staffId);
  const [editing, setEditing] = React.useState(false);
  const [noteDraft, setNoteDraft] = React.useState('');
  const [copied, setCopied] = React.useState('');
  const linkInput = React.useRef<HTMLInputElement>(null);

  if (!member) return null;
  const actor = getStaff(session.staffId);
  const canEdit = actor?.role === 'Admin' || (actor?.role === 'Manager' && member.role !== 'Admin');

  const upcomingShifts = shifts
    .filter((s) => s.employeeId === staffId)
    .sort((a, b) => a.dayIndex - b.dayIndex);
  const assignedTasks = tasks.filter(task => task.assigneeIds.includes(staffId));
  const completedTasks = assignedTasks.filter(task => task.state === 'Done');
  const timeOffHistory = timeOff.filter((t) => t.employeeId === staffId);
  const myChecklists = checklistInstances.filter((c) => c.staffId === staffId);
  const myActivity = activity.filter((a) => a.staffId === staffId).slice(0, 8);
  const scheduledHours = upcomingShifts.reduce((a, s) => a + s.hours, 0);

  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-[560px]" ariaLabel={`${member.name} profile`}>
      <div className="p-6">
        <div className="flex items-start justify-between mb-5">
          <div className="flex items-center gap-4">
            <Avatar name={member.name} tone={member.avatarTone} size="lg" />
            <div>
              <h3 className="font-display font-black text-2xl tracking-tight text-charcoal">{member.name}</h3>
              <div className="text-sm text-slate-500">{member.jobTitle} · {member.department}</div>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">{member.role}</span>
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${member.active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                  {member.active ? 'Active' : 'Inactive'}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {canEdit && !editing && <button aria-label="Edit profile" onClick={() => setEditing(true)} className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center">
              <Pencil className="w-4 h-4 text-slate-500" />
            </button>}
            <CloseBtn onClick={onClose} />
          </div>
        </div>

        {editing && canEdit ? (
          <EditProfileForm
            memberId={member.id}
            onDone={() => setEditing(false)}
          />
        ) : (
          <>
            <div className="rounded-2xl border border-slate-200 p-4 mb-4 space-y-2 text-sm">
              <div className="flex items-center gap-2 text-charcoal"><Mail className="w-4 h-4 text-slate-400" /> {member.email}</div>
              <div className="flex items-center gap-2 text-charcoal"><Phone className="w-4 h-4 text-slate-400" /> {member.phone}</div>
              <div className="flex items-center gap-2 text-charcoal"><CalendarDays className="w-4 h-4 text-slate-400" /> Joined {member.joined}</div>
            </div>

            {member.inviteUrl && <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 text-sm">
              <strong>Invitation link</strong>
              <p className="my-1 text-slate-600">Share this link privately with {member.name} so they can set their password.</p>
              <div className="flex items-center gap-2">
                <input ref={linkInput} aria-label="Invitation link" readOnly value={new URL(member.inviteUrl, location.origin).href} onFocus={(event) => event.target.select()} className="min-w-0 flex-1 rounded-lg border p-2" />
                <button type="button" className="inline-flex items-center gap-1 rounded-lg border border-teal-300 px-2.5 py-2 font-bold text-teal-800" onClick={async () => {
                  if (!linkInput.current) return;
                  try {
                    await navigator.clipboard.writeText(linkInput.current.value);
                    setCopied('Link copied.');
                  } catch {
                    linkInput.current.focus();
                    linkInput.current.select();
                    setCopied('Link selected. Copy it using your keyboard.');
                  }
                }}><Copy size={14} />Copy link</button>
              </div>
              <p role="status" className="mt-1 text-xs text-teal-800">{copied}</p>
            </div>}
            <SectionLabel>PREFERRED HOURS</SectionLabel>
            <div className="rounded-2xl bg-slate-50 border border-slate-100 p-4 mb-4 text-sm text-charcoal">
              {member.preferredHours && member.preferredHours + ' · '}<span className="font-bold">{scheduledHours}h</span> scheduled this week
            </div>

            <SectionLabel>WEEKLY AVAILABILITY</SectionLabel>
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 mb-4">
              {DAY_LABELS.map((d, dow) => {
                const windows = member.availability.filter(a => a.dayOfWeek === dow);
                return (
                  <div key={d} className={`rounded-xl border p-2 text-center ${windows.length ? 'bg-[#0D9488]/5 border-[#0D9488]/20' : 'bg-slate-50 border-slate-100'}`}>
                    <div className="text-[10px] font-black text-slate-500">{d}</div>
                    {windows.map((win, i) => <div key={i} className="text-[10px] text-teal-700 font-bold mt-1 leading-tight">{win.start}<br />{win.end}</div>)}
                    {!windows.length && <div className="text-xs text-slate-400 mt-1">—</div>}
                  </div>
                );
              })}
            </div>
            {member.unavailable.length > 0 && <>
              <SectionLabel>BLOCKED AVAILABILITY</SectionLabel>
              <ul className="space-y-1.5">{member.unavailable.map((entry,i) => <li key={i} className="rounded-xl border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-800">
                <strong>{DAY_LABELS[entry.dayOfWeek]} · {blockedLabel(entry)}</strong>{entry.reason && ' · ' + entry.reason}
              </li>)}</ul>
            </>}

            <SectionLabel>UPCOMING SHIFTS ({upcomingShifts.length})</SectionLabel>
            <div className="space-y-2 mb-4">
              {upcomingShifts.length === 0 && <div className="text-xs text-slate-400">No shifts scheduled this week.</div>}
              {upcomingShifts.map((s) => {
                const cl = myChecklists.find((c) => c.id === s.checklistInstanceId);
                return (
                  <div key={s.id} className="rounded-xl border border-slate-100 p-3 flex items-center justify-between text-sm">
                    <div>
                      <span className="font-bold text-charcoal">{WEEK_DAYS[s.dayIndex]} {numbers[s.dayIndex]}</span>
                      <span className="text-slate-500"> · {s.start}–{s.end} · {s.role}</span>
                    </div>
                    {cl && (
                      <span className="text-[11px] font-bold text-[#0D9488] inline-flex items-center gap-1">
                        <ListChecks className="w-3.5 h-3.5" /> {cl.items.filter((i) => i.done).length}/{cl.items.length}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <SectionLabel>ASSIGNED TASKS ({assignedTasks.length})</SectionLabel>
            <div className="space-y-2 mb-4">
              {assignedTasks.length === 0 && <div className="text-xs text-slate-400">No assigned tasks.</div>}
              {assignedTasks.length > 0 && <p className="text-xs text-slate-500">{completedTasks.length} of {assignedTasks.length} completed</p>}
              {[...assignedTasks.filter(task => task.state !== 'Done'), ...completedTasks].map(task => {
                const done = task.state === 'Done';
                return <div key={task.id} className="flex items-start gap-3 rounded-xl border border-slate-100 p-3">
                  <input type="checkbox" className="mt-1 h-4 w-4 flex-shrink-0 accent-teal-700" checked={done}
                    disabled={!session.manager}
                    aria-label={(done ? 'Reopen ' : 'Complete ') + task.title}
                    onChange={event => void setTaskState(task.id, event.target.checked ? 'Done' : 'To Do')} />
                  <div className="min-w-0 flex-1">
                    {onOpenTask ? <button type="button" onClick={() => onOpenTask(task.id)}
                      className="text-left text-sm font-bold text-teal-700 hover:underline">{task.title}</button>
                      : <strong className="text-sm text-charcoal">{task.title}</strong>}
                    {task.assigneeIds.length > 1 && <div className="mt-1 text-xs text-slate-600">
                      Shared with {task.assigneeIds.filter(id => id !== staffId).map(staffName).join(', ')}
                    </div>}
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className={done ? 'font-bold text-emerald-700' : 'text-slate-600'}>{done ? 'Completed' : task.state}</span>
                      {!done && (task.overdueDays ? <span className="font-bold text-red-600">{task.overdueDays}d overdue</span>
                        : <span className="text-slate-500">{task.due}</span>)}
                    </div>
                  </div>
                </div>;
              })}
            </div>

            <SectionLabel>TIME-OFF HISTORY</SectionLabel>
            <div className="space-y-2 mb-4">
              {timeOffHistory.length === 0 && <div className="text-xs text-slate-400">No requests on file.</div>}
              {timeOffHistory.map((t) => (
                <div key={t.id} className="rounded-xl border border-slate-100 p-3 text-sm flex items-center justify-between">
                  <span className="text-charcoal">{t.kind} · {t.dayIndices.map((d) => WEEK_DAYS[d]).join(', ')}</span>
                  <span className={`text-[11px] font-bold ${t.status === 'Approved' ? 'text-emerald-600' : t.status === 'Rejected' ? 'text-red-500' : 'text-amber-600'}`}>{t.status}</span>
                </div>
              ))}
            </div>

            <SectionLabel>CERTIFICATIONS</SectionLabel>
            <div className="flex flex-wrap gap-2 mb-4">
              {member.certifications.length === 0 && <div className="text-xs text-slate-400">None on file.</div>}
              {member.certifications.map((c) => (
                <span
                  key={c.id}
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1.5 rounded-full border ${
                    c.status === 'Current' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : c.status === 'Expiring soon' ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-red-50 text-red-600 border-red-200'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" /> {c.name}{c.expires ? ` · ${c.expires}` : ''}
                </span>
              ))}
            </div>

            <SectionLabel>MANAGER NOTES</SectionLabel>
            <div className="space-y-2 mb-2">
              {member.managerNotes.length === 0 && <div className="text-xs text-slate-400">No notes yet.</div>}
              {member.managerNotes.map((n) => (
                <div key={n.id} className="rounded-xl bg-amber-50/60 border border-amber-100 p-3 text-sm text-charcoal">
                  {n.note}
                  <div className="text-[11px] text-slate-400 mt-1">{n.author} · {n.date}</div>
                </div>
              ))}
            </div>
            {canEdit && <div className="flex items-end gap-2 mb-4">
              <div className="flex-1"><Field label="New manager note"><TextInput value={noteDraft} onChange={setNoteDraft} placeholder="Add a manager note…" /></Field></div>
              <button
                disabled={!noteDraft.trim()}
                aria-label="Save manager note"
                onClick={async () => { if (await addManagerNote(member.id, noteDraft, session.name)) setNoteDraft(''); }}
                className={`w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${noteDraft.trim() ? 'bg-charcoal text-white' : 'bg-slate-200 text-slate-400'}`}
              >
                <MessageSquarePlus className="w-4 h-4" />
              </button>
            </div>}

            <SectionLabel>RECENT ACTIVITY</SectionLabel>
            <ul className="space-y-2">
              {myActivity.length === 0 && <div className="text-xs text-slate-400">No recent activity.</div>}
              {myActivity.map((a) => (
                <li key={a.id} className="text-sm text-slate-600">
                  <span className="font-bold text-charcoal">{a.who}</span> {a.what} <span className="text-xs text-slate-400">· {a.when}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </SlideoutShell>
  );
};

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="text-[11px] font-black tracking-widest text-slate-500 mb-2 mt-5 first:mt-0">{children}</div>
);

const EditProfileForm: React.FC<{ memberId: string; onDone: () => void }> = ({ memberId, onDone }) => {
  const { getStaff, updateStaff, session } = useStaffHub();
  const member = getStaff(memberId)!;
  const [original] = React.useState(member);
  const allowed = allowedRoles(getStaff(session.staffId)?.role);
  const self = member.id === session.staffId;
  const [name, setName] = React.useState(member.name);
  const [jobTitle, setJobTitle] = React.useState(member.jobTitle);
  const [role, setRole] = React.useState<Role>(member.role);
  const [department, setDepartment] = React.useState<Department>(member.department);
  const [email, setEmail] = React.useState(member.email);
  const [phone, setPhone] = React.useState(member.phone);
  const [preferredHours, setPreferredHours] = React.useState(member.preferredHours);
  const [active, setActive] = React.useState(member.active);
  const [availability, setAvailability] = React.useState(member.availability);
  const [unavailable, setUnavailable] = React.useState(member.unavailable);
  const [certifications, setCertifications] = React.useState(member.certifications);
  const [localError, setLocalError] = React.useState('');

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const values = { name, jobTitle, role, department, email, phone, preferredHours, active, availability, unavailable, certifications };
    const keys = Object.keys(values) as (keyof typeof values)[];
    const changed = keys.filter(key => JSON.stringify(original[key]) !== JSON.stringify(values[key]));
    if (changed.some(key => JSON.stringify(original[key]) !== JSON.stringify(member[key]) &&
        JSON.stringify(values[key]) !== JSON.stringify(member[key]))) {
      setLocalError('Someone changed the same profile field. Cancel and reopen the editor to review the latest version.');
      return;
    }
    if (unavailable.some(row => row.beforeHour != null && row.afterHour != null && row.beforeHour >= row.afterHour)) {
      setLocalError('Choose an earlier “before” time than the “after” time, or leave both limits empty to block the full day.');
      return;
    }
    setLocalError('');
    if (!changed.length || await updateStaff(memberId, Object.fromEntries(changed.map(key => [key, values[key]])))) onDone();
  };

  return (
    <form className="space-y-4" onSubmit={save}>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Full name"><TextInput value={name} onChange={setName} /></Field>
        <Field label="Job title"><TextInput value={jobTitle} onChange={setJobTitle} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Role">
          {self ? <div className="flex items-center h-11 text-sm font-bold text-slate-600">{member.role}</div> :
            <Select value={role} onChange={(v) => setRole(v as Role)}>
              {allowed.map((r) => <option key={r} value={r}>{r}</option>)}
            </Select>}
        </Field>
        <Field label="Department">
          <Select value={department} onChange={(v) => setDepartment(v as Department)}>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Email"><TextInput value={email} onChange={setEmail} /></Field>
        <Field label="Phone"><TextInput value={phone} onChange={setPhone} /></Field>
      </div>
      <Field label="Preferred hours"><TextInput value={preferredHours} onChange={setPreferredHours} /></Field>
      <label className="flex items-center gap-2 text-sm font-bold text-charcoal">
        <input type="checkbox" disabled={self} checked={active} onChange={(e) => setActive(e.target.checked)} className="w-4 h-4 accent-[#0D9488]" />
        Active
      </label>
      <AvailabilityFields rows={availability} onChange={setAvailability} />
      <BlockedFields rows={unavailable} onChange={setUnavailable} />
      <CertificationFields rows={certifications} onChange={setCertifications} />
      {localError && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{localError}</p>}
      <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
        <button type="button" onClick={onDone} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100 inline-flex items-center gap-1.5">
          <X className="w-4 h-4" /> Cancel
        </button>
        <button type="submit" className="h-11 px-6 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95 inline-flex items-center gap-1.5">
          <Check className="w-4 h-4" /> Save changes
        </button>
      </div>
    </form>
  );
};

export default StaffProfileDrawer;
