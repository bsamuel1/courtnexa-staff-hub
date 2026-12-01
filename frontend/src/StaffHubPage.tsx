import React from 'react';
import { Calendar, ClipboardList, UserPlus, Bell, ListChecks } from 'lucide-react';

import NotificationsPanel from './staffHub/NotificationsPanel';
import { useStaffHub } from './staffHub/data/StaffHubContext';
import { HeaderChipBtn } from './staffHub/shared/ui';
import SchedulingTab from './staffHub/SchedulingTab';
import InviteStaffModal from './staffHub/InviteStaffModal';
import TasksTab from './staffHub/TasksTab';
import ChecklistsTab from './staffHub/ChecklistsTab';
import StaffProfileDrawer from './staffHub/StaffProfileDrawer';

type Tab = 'scheduling' | 'tasks' | 'checklists';

const StaffHubPage: React.FC = () => {
  const { acknowledgements, taskNotifications } = useStaffHub();
  const [tab, setTab] = React.useState<Tab>('scheduling');
  const [inviteOpen, setInviteOpen] = React.useState(false);
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [detailShiftId, setDetailShiftId] = React.useState<string | null>(null);
  const [profileStaffId, setProfileStaffId] = React.useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = React.useState<string | null>(null);
  const pendingConfirmations = acknowledgements.filter(item => item.status === 'Pending').length;
  const pendingCount = pendingConfirmations + taskNotifications.filter(item => !item.read).length;

  function openTask(id: string) {
    setNotificationsOpen(false);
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
          <HeaderChipBtn onClick={() => setInviteOpen(true)} icon={<UserPlus aria-hidden="true" size={16} />} tone="teal">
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
