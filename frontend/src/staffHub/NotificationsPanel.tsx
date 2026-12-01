import React from 'react';
import { useStaffHub } from './data/StaffHubContext';
import { CloseBtn, SlideoutShell } from './shared/ui';

const NotificationsPanel: React.FC<{ onClose: () => void; onOpenStaff: (id: string) => void; onOpenShift: (id: string) => void }> = ({ onClose, onOpenStaff, onOpenShift }) => {
  const { acknowledgements, staffName, calendar, shifts } = useStaffHub();
  const pending = acknowledgements.filter((a) => a.status === 'Pending');
  const resolved = acknowledgements.filter((a) => a.status === 'Acknowledged' || a.status === 'Cannot work');

  return (
    <SlideoutShell onClose={onClose} widthClass="max-w-[500px]" ariaLabel="Notifications">
      <div className="p-6">
        <div className="flex items-start justify-between mb-1">
          <div>
            <h3 className="font-display font-black text-2xl tracking-tight text-charcoal mt-1">Notifications</h3>
            <p className="text-sm text-slate-500 mt-1">Schedule confirmations · {calendar.weekLabel}</p>
          </div>
          <CloseBtn onClick={onClose} />
        </div>

        <div className="text-[11px] font-black tracking-widest text-slate-500 mt-6 mb-2">PENDING ({pending.length})</div>
        <div className="space-y-2 mb-6">
          {pending.length === 0 && <div className="text-sm text-slate-400">No pending shift confirmations this week.</div>}
          {pending.map((a) => (
            <div key={a.id} className="rounded-xl border border-amber-100 bg-amber-50/60 p-3">
              <button onClick={() => onOpenStaff(a.staffId)} className="text-sm font-bold text-charcoal hover:text-[#0D9488]">{staffName(a.staffId)}</button>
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
                  <span className="text-charcoal font-bold">{staffName(a.staffId)}</span>
                  <span className={`text-[11px] font-black tracking-widest px-2 py-0.5 rounded-full ${a.status === 'Acknowledged' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                    {a.status.toUpperCase()}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </SlideoutShell>
  );
};

export default NotificationsPanel;
