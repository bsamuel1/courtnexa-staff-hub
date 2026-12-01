import React from 'react';
import { Plus, Search, Mail, Phone, MoreVertical, ListChecks } from 'lucide-react';
import { useStaffHub } from './data/StaffHubContext';
import { nextId } from './data/helpers';
import { allowedRoles } from './StaffProfileFields';
import type { Department, Role, StaffMember } from './data/types';
import { Avatar, CenterModalShell, CloseBtn, Field, Select, TextInput } from './shared/ui';

const ROLE_STYLES: Record<Role, string> = {
  Admin: 'bg-red-50 text-red-500 border-red-100',
  Manager: 'bg-sky-50 text-sky-600 border-sky-100',
  Trainer: 'bg-violet-50 text-violet-600 border-violet-100',
  Staff: 'bg-slate-100 text-slate-600 border-slate-200',
};

const ROLE_FILTERS: Array<Role | 'All Roles'> = ['All Roles', 'Admin', 'Manager', 'Trainer', 'Staff'];
const DEPARTMENTS: Department[] = ['Member Services', 'Racquet Sports', 'Facility Operations'];

const ManageStaffTab: React.FC<{ onOpenStaff: (id: string) => void }> = ({ onOpenStaff }) => {
  const { staff, shifts, checklistInstances } = useStaffHub();
  const [query, setQuery] = React.useState('');
  const [role, setRole] = React.useState<(typeof ROLE_FILTERS)[number]>('All Roles');
  const [inviteOpen, setInviteOpen] = React.useState(false);

  const filtered = staff.filter((s) => {
    if (role !== 'All Roles' && s.role !== role) return false;
    if (!query) return true;
    const q = query.toLowerCase();
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  return (
    <>
      <div className="flex items-start justify-between gap-6 mb-6">
        <div>
          <h2 className="font-display font-black text-2xl tracking-tight text-charcoal">Manage Staff</h2>
          <p className="text-sm text-slate-500 mt-1">Manage staff members, roles, and permissions</p>
        </div>
        <button
          onClick={() => setInviteOpen(true)}
          className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white font-bold text-sm shadow-sm hover:opacity-95"
        >
          <Plus className="w-4 h-4" />
          Invite Staff
        </button>
      </div>

      <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-3 mb-4">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            aria-label="Search staff by name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search staff by name or email…"
            className="w-full h-12 pl-11 pr-4 rounded-full bg-slate-50 border border-slate-100 text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-6">
        {ROLE_FILTERS.map((r) => {
          const selected = role === r;
          return (
            <button
              key={r}
              onClick={() => setRole(r)}
              className={`h-10 px-5 rounded-full text-sm font-bold border transition-all ${
                selected ? 'bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/30' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {r}
            </button>
          );
        })}
      </div>

      <p className="text-sm text-slate-500 mb-4">
        Showing <span className="font-bold text-charcoal">{filtered.length}</span> staff members
      </p>

      <div className="space-y-4">
        {filtered.map((s) => {
          const scheduled = shifts.filter((sh) => sh.employeeId === s.id).reduce((a, sh) => a + sh.hours, 0);
          const checklistsToday = checklistInstances.filter((c) => c.staffId === s.id);
          return (
            <StaffCard key={s.id} s={s} scheduled={scheduled} checklists={checklistsToday} onOpen={() => onOpenStaff(s.id)} />
          );
        })}
        {filtered.length === 0 && <div className="text-sm text-slate-400 text-center py-10">No staff match your filters.</div>}
      </div>

      {inviteOpen && <InviteStaffModal onClose={() => setInviteOpen(false)} onInvite={id => {
        setInviteOpen(false);
        onOpenStaff(id);
      }} />}
    </>
  );
};

const StaffCard: React.FC<{
  s: StaffMember;
  scheduled: number;
  checklists: { items: { done: boolean }[] }[];
  onOpen: () => void;
}> = ({ s, scheduled, checklists, onOpen }) => {
  const checklistTotal = checklists.reduce((a, c) => a + c.items.length, 0);
  const checklistDone = checklists.reduce((a, c) => a + c.items.filter((i) => i.done).length, 0);

  return (
    <div className="rounded-3xl bg-white border border-slate-100 shadow-sm p-5 flex items-start gap-5">
      <button aria-label={'Open ' + s.name + ' profile'} onClick={onOpen} className="flex-shrink-0">
        <Avatar name={s.name} tone={s.avatarTone} size="lg" />
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <button onClick={onOpen} className="font-display font-black text-lg text-charcoal hover:text-[#0D9488] transition-colors text-left">
              {s.name}
            </button>
            <div className="text-xs text-slate-500 mt-0.5">{s.jobTitle} · {s.department}</div>
            <span className={`inline-block mt-1 text-xs font-bold px-2.5 py-1 rounded-full border ${ROLE_STYLES[s.role]}`}>{s.role}</span>
          </div>
          <button aria-label={"Manage " + s.name} onClick={onOpen} className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center">
            <MoreVertical className="w-4 h-4 text-slate-400" />
          </button>
        </div>
        <div className="mt-3 space-y-1.5 text-sm text-slate-600">
          <div className="inline-flex items-center gap-2"><Mail className="w-4 h-4 text-slate-400" /> {s.email}</div>
          <br />
          <div className="inline-flex items-center gap-2"><Phone className="w-4 h-4 text-slate-400" /> {s.phone}</div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 font-semibold">{scheduled}h scheduled this week</span>
          {checklistTotal > 0 && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0D9488]/10 text-[#0D9488] font-semibold">
              <ListChecks className="w-3.5 h-3.5" /> {checklistDone}/{checklistTotal} checklist items
            </span>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <div className="text-xs text-slate-500">
            Joined {s.joined} · <span className={s.active ? 'text-emerald-600 font-bold' : 'text-slate-400 font-bold'}>{s.active ? 'Active' : 'Inactive'}</span>
          </div>
          <div className="flex items-center gap-2">
            <a aria-label={'Email ' + s.name} href={`mailto:${s.email}`} className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center">
              <Mail className="w-4 h-4 text-slate-600" />
            </a>
            {s.phone && <a aria-label={'Call ' + s.name} href={`tel:${s.phone}`} className="w-9 h-9 rounded-full bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white flex items-center justify-center hover:opacity-95">
              <Phone className="w-4 h-4" />
            </a>}
          </div>
        </div>
      </div>
    </div>
  );
};

const InviteStaffModal: React.FC<{ onClose: () => void; onInvite: (id: string) => void }> = ({ onClose, onInvite }) => {
  const { addStaff, getStaff, session } = useStaffHub();
  const [id] = React.useState(() => nextId('staff'));
  const roles = allowedRoles(getStaff(session.staffId)?.role);
  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [role, setRole] = React.useState<Role>('Staff');
  const [department, setDepartment] = React.useState<Department>('Member Services');
  const [jobTitle, setJobTitle] = React.useState('Member Services');

  const canSave = Boolean(name.trim()) && Boolean(email.trim());

  async function invite(event: React.FormEvent) {
    event.preventDefault();
    const member: StaffMember = {
      id, name, email, phone, role, department, jobTitle,
      joined: '', active: true, avatarTone: 'teal',
      availability: [], unavailable: [], certifications: [], preferredHours: '', managerNotes: [],
    };
    if (await addStaff(member)) onInvite(id);
  }

  return (
    <CenterModalShell onClose={onClose} widthClass="max-w-lg" ariaLabel="Invite staff">
      <div className="flex items-start justify-between mb-6">
        <h3 className="font-display font-black text-3xl tracking-tight text-charcoal">Invite staff</h3>
        <CloseBtn onClick={onClose} />
      </div>
      <form onSubmit={invite}>
      <div className="space-y-4">
        <Field label="Full name">
          <TextInput value={name} onChange={setName} placeholder="Jamie Fox" />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Email">
            <TextInput value={email} onChange={setEmail} placeholder="jamie.fox@courtnexa.com" />
          </Field>
          <Field label="Phone">
            <TextInput value={phone} onChange={setPhone} placeholder="(555) 000-0000" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Role">
            <Select value={role} onChange={(v) => setRole(v as Role)}>
              {roles.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </Select>
          </Field>
          <Field label="Department">
            <Select value={department} onChange={(v) => setDepartment(v as Department)}>
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </Select>
          </Field>
        </div>
        <Field label="Job title">
          <TextInput value={jobTitle} onChange={setJobTitle} placeholder="Front Desk Lead" />
        </Field>
      </div>
      <div className="mt-6 flex items-center justify-end gap-3">
        <button type="button" onClick={onClose} className="h-11 px-5 rounded-full text-charcoal font-bold text-sm hover:bg-slate-100">Cancel</button>
        <button
          disabled={!canSave}
          type="submit"
          className={`h-11 px-6 rounded-full font-bold text-sm shadow-sm ${canSave ? 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white hover:opacity-95' : 'bg-slate-200 text-slate-400 cursor-not-allowed'}`}
        >
          Create invitation
        </button>
      </div>
      </form>
    </CenterModalShell>
  );
};

export default ManageStaffTab;
