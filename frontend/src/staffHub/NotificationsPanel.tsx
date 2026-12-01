import React from 'react';
import { useStaffHub } from './data/StaffHubContext';
import { CloseBtn, SlideoutShell } from './shared/ui';

type Props = {
  onClose: () => void;
  onOpenStaff?: (id: string) => void;
  onOpenShift: (id: string) => void;
  onOpenTask: (id: string) => void;
};

const NotificationsPanel: React.FC<Props> = ({ onClose, onOpenStaff, onOpenShift, onOpenTask }) => {
  const { session, tasks, taskNotifications, markTaskNotificationRead, acknowledgements, getStaff, staffName, calendar, shifts } = useStaffHub();
  const pending = acknowledgements.filter((a) => a.status === 'Pending');
  const resolved = acknowledgements.filter((a) => a.status === 'Acknowledged' || a.status === 'Cannot work');
  const visibleTaskIds = new Set(tasks.map(task => task.id));
  const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short', timeZone: session.timeZone });

  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-[500px]" ariaLabel="Notifications">
      <div className="p-6">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h3 className="font-display font-black text-2xl tracking-tight text-charcoal mt-1">Notifications</h3>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <section className="mt-6" aria-label="Task assignments">
          <h4 className="mb-2 text-sm font-bold text-charcoal">Task assignments</h4>
          {taskNotifications.length === 0 && <p className="text-sm text-slate-500">No task assignment notifications yet.</p>}
          <ul className="space-y-2">
            {taskNotifications.map(notice => {
              const canOpen = visibleTaskIds.has(notice.taskId);
              return (
                <li key={notice.id} className={`rounded-xl border p-3 ${notice.read ? 'border-slate-200' : 'border-teal-200 bg-teal-50/60'}`}>
                  <div className="flex items-start gap-2">
                    <strong className="flex-1 break-words text-sm text-charcoal">{notice.title}</strong>
                    {!notice.read && <span className="text-xs font-bold text-teal-700">New</span>}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{getStaff(notice.actorId)?.name ?? 'A staff member'} {notice.kind === 'reassigned' ? 'reassigned' : 'assigned'} this task to you.</p>
                  <time className="text-xs text-slate-500" dateTime={notice.createdAt}>{dateFormat.format(new Date(notice.createdAt))}</time>
                  <div className="mt-2 flex gap-4 text-xs font-bold text-teal-700">
                    {canOpen && <button onClick={async () => {
                      if (notice.read || await markTaskNotificationRead(notice.id)) onOpenTask(notice.taskId);
                    }}>Open task</button>}
                    {!notice.read && <button onClick={() => markTaskNotificationRead(notice.id)}>Mark as read</button>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="mt-6 border-t border-slate-200 pt-4" aria-label="Schedule confirmations">
          <h4 className="text-sm font-bold text-charcoal">Schedule confirmations</h4>
          <p className="text-xs text-slate-500">{calendar.weekLabel}</p>
          <div className="text-[11px] font-black tracking-widest text-slate-500 mt-4 mb-2">PENDING ({pending.length})</div>
          <div className="space-y-2 mb-6">
            {pending.length === 0 && <div className="text-sm text-slate-400">No pending shift confirmations this week.</div>}
            {pending.map((a) => (
              <div key={a.id} className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
                {onOpenStaff
                  ? <button onClick={() => onOpenStaff(a.staffId)} className="text-sm font-bold text-charcoal hover:text-[#0D9488]">{staffName(a.staffId)}</button>
                  : <strong className="text-sm text-charcoal">Your shift changed</strong>}
                <div className="text-xs text-slate-600 mt-0.5">{a.changeSummary}</div>
                {shifts.some(shift => shift.id === a.shiftId) && <button onClick={() => onOpenShift(a.shiftId)} className="text-[11px] font-bold text-[#0D9488] mt-1">View shift →</button>}
              </div>
            ))}
          </div>

          {resolved.length > 0 && (
            <>
              <div className="text-[11px] font-black tracking-widest text-slate-500 mb-2">RESOLVED</div>
              <div className="space-y-2">
                {resolved.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-100 p-3 flex items-center justify-between text-sm">
                    <span className="min-w-0 pr-2 text-charcoal font-bold">{session.manager ? staffName(a.staffId) : a.changeSummary}</span>
                    <span className={`text-[11px] font-black tracking-widest px-2 py-0.5 rounded-full ${a.status === 'Acknowledged' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                      {a.status.toUpperCase()}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </SlideoutShell>
  );
};

export default NotificationsPanel;
