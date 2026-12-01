import React from 'react';
import { Calendar, ClipboardList, Users, Smartphone, LayoutGrid, BookText, ListChecks } from 'lucide-react';

import OverviewTab from './staffHub/OverviewTab';
import SchedulingTab from './staffHub/SchedulingTab';
import ManageStaffTab from './staffHub/ManageStaffTab';
import TasksTab from './staffHub/TasksTab';
import LogbookTab from './staffHub/LogbookTab';
import ChecklistsTab from './staffHub/ChecklistsTab';
import StaffProfileDrawer from './staffHub/StaffProfileDrawer';

type Tab = 'overview' | 'staff' | 'scheduling' | 'tasks' | 'logbook' | 'checklists';

type Focus = { shiftId?: string; taskId?: string; logbookId?: string; panel?: 'timeoff' | 'trades' };

const StaffHubPage: React.FC = () => {
  const [tab, setTab] = React.useState<Tab>('overview');
  const [focus, setFocus] = React.useState<Focus>({});
  const [profileStaffId, setProfileStaffId] = React.useState<string | null>(null);

  const goToScheduling = (shiftId?: string) => {
    setFocus({ shiftId });
    setTab('scheduling');
  };
  const goToTasks = (taskId?: string) => {
    setFocus({ taskId });
    setTab('tasks');
  };
  const goToRequests = (panel: 'timeoff' | 'trades') => {
    setFocus({ panel });
    setTab('scheduling');
  };

  return (
    <div className="manager-hub pt-6 pb-16">
      {/* Header */}
      <div className="flex items-start justify-between gap-6 mb-6">
        <div>
          <h1 className="font-display font-black text-4xl tracking-tight text-charcoal">Staff Hub</h1>
          <p className="text-sm text-slate-500 mt-1">
            One home for your team — roster, schedule, logbook, and the tasks that keep the club running.
          </p>
        </div>
        <a
          href="/employee/"
          className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-white border border-[#0D9488]/30 text-[#0D9488] font-bold text-sm shadow-sm hover:bg-[#0D9488]/5 transition-all flex-shrink-0"
        >
          <Smartphone className="w-4 h-4" />
          View Employee Portal
        </a>
      </div>

      {/* Tab pills */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-full bg-slate-100/70 border border-slate-100 mb-8 w-fit">
        <TabPill icon={<LayoutGrid className="w-4 h-4" />} active={tab === 'overview'} onClick={() => setTab('overview')} label="Overview" />
        <TabPill icon={<Calendar className="w-4 h-4" />} active={tab === 'scheduling'} onClick={() => { setFocus({}); setTab('scheduling'); }} label="Scheduling" />
        <TabPill icon={<Users className="w-4 h-4" />} active={tab === 'staff'} onClick={() => setTab('staff')} label="Manage Staff" />
        <TabPill icon={<ClipboardList className="w-4 h-4" />} active={tab === 'tasks'} onClick={() => { setFocus({}); setTab('tasks'); }} label="Tasks" />
        <TabPill icon={<BookText className="w-4 h-4" />} active={tab === 'logbook'} onClick={() => setTab('logbook')} label="Logbook" />
        <TabPill icon={<ListChecks className="w-4 h-4" />} active={tab === 'checklists'} onClick={() => setTab('checklists')} label="Checklists" />
      </div>

      {tab === 'overview' && (
        <OverviewTab
          onOpenStaff={setProfileStaffId}
          onGoToScheduling={goToScheduling}
          onGoToTasks={goToTasks}
          onGoToRequests={goToRequests}
        />
      )}
      {tab === 'scheduling' && (
        <SchedulingTab onOpenStaff={setProfileStaffId} focusShiftId={focus.shiftId ?? null} openPanel={focus.panel ?? null} />
      )}
      {tab === 'staff' && <ManageStaffTab onOpenStaff={setProfileStaffId} />}
      {tab === 'tasks' && <TasksTab onOpenStaff={setProfileStaffId} focusTaskId={focus.taskId ?? null} />}
      {tab === 'logbook' && <LogbookTab onOpenStaff={setProfileStaffId} focusEntryId={focus.logbookId ?? null} />}
      {tab === 'checklists' && <ChecklistsTab />}

      {profileStaffId && <StaffProfileDrawer staffId={profileStaffId} onClose={() => setProfileStaffId(null)} />}
    </div>
  );
};

const TabPill: React.FC<{ label: string; icon: React.ReactNode; active: boolean; onClick: () => void }> = ({ label, icon, active, onClick }) => (
  <button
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
