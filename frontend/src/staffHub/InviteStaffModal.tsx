import React from 'react';
import { useStaffHub } from './data/StaffHubContext';
import { DEPARTMENTS } from './data/calendar';
import { nextId } from './data/helpers';
import { allowedRoles } from './StaffProfileFields';
import type { Department, Role, StaffMember } from './data/types';
import { CenterModalShell, CloseBtn, Field, Select, TextInput } from './shared/ui';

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

export default InviteStaffModal;
