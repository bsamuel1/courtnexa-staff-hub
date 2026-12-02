import React from 'react';
import { Calendar, ChevronRight, ClipboardList, UserPlus, Bell, ListChecks } from 'lucide-react';

import NotificationsPanel from './staffHub/NotificationsPanel';
import { useStaffHub } from './staffHub/data/StaffHubContext';
import { Avatar, CenterModalShell, CloseBtn, HeaderChipBtn } from './staffHub/shared/ui';
import SchedulingTab from './staffHub/SchedulingTab';
import InviteStaffModal from './staffHub/InviteStaffModal';
import TasksTab from './staffHub/TasksTab';
import ChecklistsTab from './staffHub/ChecklistsTab';
import StaffProfileDrawer from './staffHub/StaffProfileDrawer';

type Tab = 'scheduling' | 'tasks' | 'checklists';

const StaffHubPage: React.FC = () => {
  const { acknowledgements, taskNotifications, staff } = useStaffHub();
  const [tab, setTab] = React.useState<Tab>('scheduling');
  const [staffListOpen, setStaffListOpen] = React.useState(false);
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [detailShiftId, setDetailShiftId] = React.useState<string | null>(null);
  const [profileStaffId, setProfileStaffId] = React.useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = React.useState<string | null>(null);
  const pendingConfirmations = acknowledgements.filter(item => item.status === 'Pending').length;
  const pendingCount = pendingConfirmations + taskNotifications.filter(item => !item.read).length;

  function openTask(id: string) {
    setNotificationsOpen(false);
    setStaffListOpen(false);
    setProfileStaffId(null);
    setTab('tasks');
    setFocusTaskId(id);
  }

  return (
    <div className="manager-hub pt-6 pb-16">
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display font-black text-4xl tracking-tight text-charcoal">Staff Hub</h1>
          <p className="text-sm text-slate-500 mt-1">Team schedules, tasks, and shift checklists.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <HeaderChipBtn onClick={() => setNotificationsOpen(true)} icon={<Bell aria-hidden="true" size={16} />} count={pendingCount} tone="amber">
            Notifications
          </HeaderChipBtn>
          <HeaderChipBtn onClick={() => setStaffListOpen(true)} icon={<UserPlus aria-hidden="true" size={16} />} tone="teal">
            Manage &amp; Invite Staff
          </HeaderChipBtn>
        </div>
      </div>

      {/* Tab pills */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-full bg-slate-100/70 border border-slate-100 mb-8 w-fit">
        <TabPill icon={<Calendar className="w-4 h-4" />} active={tab === 'scheduling'} onClick={() => setTab('scheduling')} label="Scheduling" />
        <TabPill icon={<ClipboardList className="w-4 h-4" />} active={tab === 'tasks'} onClick={() => setTab('tasks')} label="Tasks" />
        <TabPill icon={<ListChecks className="w-4 h-4" />} active={tab === 'checklists'} onClick={() => setTab('checklists')} label="Checklists" />
      </div>

      {tab === 'scheduling' && (
        <SchedulingTab onOpenStaff={setProfileStaffId} detailShiftId={detailShiftId} setDetailShiftId={setDetailShiftId} />
      )}
      {tab === 'tasks' && <TasksTab
        onOpenStaff={setProfileStaffId}
        focusTaskId={focusTaskId}
        onFocusHandled={() => setFocusTaskId(null)}
      />}
      {tab === 'checklists' && <ChecklistsTab />}

      {notificationsOpen && (
        <NotificationsPanel
          onClose={() => setNotificationsOpen(false)}
          onOpenTask={openTask}
          onOpenStaff={id => { setNotificationsOpen(false); setProfileStaffId(id); }}
          onOpenShift={id => { setNotificationsOpen(false); setDetailShiftId(id); setTab('scheduling'); }}
        />
      )}
      {staffListOpen && !inviteOpen && !profileStaffId && (
        <CenterModalShell ariaLabel="Staff members" widthClass="max-w-md" onClose={() => setStaffListOpen(false)}>
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-black text-charcoal">Staff members</h2>
            <CloseBtn onClick={() => setStaffListOpen(false)} />
          </div>
          <button type="button" aria-haspopup="dialog" onClick={() => setInviteOpen(true)}
            className="mb-3 inline-flex h-10 items-center gap-2 rounded-full bg-teal-700 px-4 text-sm font-bold text-white hover:bg-teal-800">
            <UserPlus size={16} aria-hidden="true" /> Invite staff
          </button>
          <ul className="max-h-[55dvh] divide-y divide-slate-100 overflow-y-auto">
            {staff.map(member => <li key={member.id}>
              <button type="button" aria-haspopup="dialog" onClick={() => setProfileStaffId(member.id)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-teal-50 focus-visible:-outline-offset-2">
                <span aria-hidden="true"><Avatar name={member.name} tone={member.avatarTone} size="sm" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-sm font-semibold text-charcoal">{member.name}</span>
                  <span className="block text-xs text-slate-600">{member.jobTitle}{!member.active && ' · Inactive'}</span>
                </span>
                <ChevronRight size={16} aria-hidden="true" className="shrink-0 text-slate-400" />
              </button>
            </li>)}
          </ul>
        </CenterModalShell>
      )}
      {inviteOpen && <InviteStaffModal onClose={() => setInviteOpen(false)} onInvite={id => { setInviteOpen(false); setProfileStaffId(id); }} />}
      {profileStaffId && <StaffProfileDrawer staffId={profileStaffId} onOpenTask={openTask} onClose={() => setProfileStaffId(null)} />}
    </div>
  );
};

const TabPill: React.FC<{ label: string; icon: React.ReactNode; active: boolean; onClick: () => void }> = ({ label, icon, active, onClick }) => (
  <button
    aria-pressed={active}
    onClick={onClick}
    className={`inline-flex items-center gap-2 h-10 px-5 rounded-full text-sm font-bold transition-all whitespace-nowrap ${
      active ? 'bg-gradient-to-r from-[#2DD4BF] to-[#0D9488] text-white shadow-sm' : 'text-slate-500 hover:text-charcoal'
    }`}
  >
    {icon}
    {label}
  </button>
);

export default StaffHubPage;
