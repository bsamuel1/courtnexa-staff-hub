import React from 'react';
import { Calendar, ClipboardList, Users, Bell, ListChecks } from 'lucide-react';

import NotificationsPanel from './staffHub/NotificationsPanel';
import { useStaffHub } from './staffHub/data/StaffHubContext';
import { HeaderChipBtn } from './staffHub/shared/ui';
import SchedulingTab from './staffHub/SchedulingTab';
import ManageStaffTab from './staffHub/ManageStaffTab';
import TasksTab from './staffHub/TasksTab';
import ChecklistsTab from './staffHub/ChecklistsTab';
import StaffProfileDrawer from './staffHub/StaffProfileDrawer';

type Tab = 'staff' | 'scheduling' | 'tasks' | 'checklists';

const StaffHubPage: React.FC = () => {
  const { session, acknowledgements, taskNotifications } = useStaffHub();
  const [tab, setTab] = React.useState<Tab>(session.manager ? 'scheduling' : 'tasks');
  const [notificationsOpen, setNotificationsOpen] = React.useState(false);
  const [detailShiftId, setDetailShiftId] = React.useState<string | null>(null);
  const [profileStaffId, setProfileStaffId] = React.useState<string | null>(null);
  const [focusTaskId, setFocusTaskId] = React.useState<string | null>(null);
  const pendingConfirmations = session.manager ? acknowledgements.filter(item => item.status === 'Pending').length : 0;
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
      <div className="flex items-start justify-between gap-6 mb-6">
        <div>
          <h1 className="font-display font-black text-4xl tracking-tight text-charcoal">Staff Hub</h1>
          {session.manager && <p className="text-sm text-slate-500 mt-1">Team schedules, staff, tasks, and shift checklists.</p>}
        </div>
        <HeaderChipBtn
          onClick={() => setNotificationsOpen(true)}
          icon={<Bell aria-hidden="true" className="w-4 h-4" />}
          count={pendingCount}
          tone="amber"
        >
          Notifications
        </HeaderChipBtn>
      </div>

      {/* Tab pills */}
      {session.manager && <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-full bg-slate-100/70 border border-slate-100 mb-8 w-fit">
        <TabPill icon={<Calendar className="w-4 h-4" />} active={tab === 'scheduling'} onClick={() => setTab('scheduling')} label="Scheduling" />
        <TabPill icon={<Users className="w-4 h-4" />} active={tab === 'staff'} onClick={() => setTab('staff')} label="Manage Staff" />
        <TabPill icon={<ClipboardList className="w-4 h-4" />} active={tab === 'tasks'} onClick={() => setTab('tasks')} label="Tasks" />
        <TabPill icon={<ListChecks className="w-4 h-4" />} active={tab === 'checklists'} onClick={() => setTab('checklists')} label="Checklists" />
      </div>}

      {tab === 'scheduling' && (
        <SchedulingTab onOpenStaff={setProfileStaffId} detailShiftId={detailShiftId} setDetailShiftId={setDetailShiftId} />
      )}
      {tab === 'staff' && <ManageStaffTab onOpenStaff={setProfileStaffId} />}
      {tab === 'tasks' && <TasksTab
        onOpenStaff={session.manager ? setProfileStaffId : undefined}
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
      {session.manager && profileStaffId && <StaffProfileDrawer staffId={profileStaffId} onOpenTask={openTask} onClose={() => setProfileStaffId(null)} />}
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
