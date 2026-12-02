import React from 'react';
import { ModalPortal } from './ModalPortal';
import { ChevronDown, X } from 'lucide-react';
import type { AvatarTone } from '../data/types';
import { initials } from '../data/helpers';

type OverlayProps = {onClose: () => void; widthClass?: string; ariaLabel?: string; children:React.ReactNode};

function Overlay({onClose,widthClass,ariaLabel,children,drawer}: OverlayProps & {drawer?: boolean}) {
  const panel = React.useRef<HTMLDivElement>(null);
  const close = React.useRef(onClose);
  close.current = onClose;
  React.useEffect(() => {
    const previous = document.activeElement;
    const element = panel.current!;
    const selectables = () => [...element.querySelectorAll<HTMLElement>('button:not(:disabled),[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]')].filter(el=>el.getClientRects().length);
    const onKey = (event: KeyboardEvent) => {
      const dialogs = document.querySelectorAll('[role="dialog"]');
      if (dialogs[dialogs.length-1] !== element) return;
      if (event.key === 'Escape') {event.preventDefault(); close.current(); return;}
      if (event.key !== 'Tab') return;
      const focus = selectables(), first=focus[0], last=focus[focus.length-1];
      if (!first) {event.preventDefault(); element.focus(); return;}
      if (event.shiftKey && (document.activeElement===first || document.activeElement===element)) {event.preventDefault(); last.focus();}
      else if (!event.shiftKey && document.activeElement === last) {event.preventDefault(); first.focus();}
    };
    element.focus();
    document.addEventListener('keydown',onKey);
    return () => {document.removeEventListener('keydown',onKey); if(previous instanceof HTMLElement && previous.isConnected) previous.focus();};
  }, []);
  return <div className={'fixed inset-0 z-[100] flex bg-black/55 backdrop-blur-sm '+ (drawer ? 'justify-end' : 'items-center justify-center p-3 sm:p-6')}
    onMouseDown={e=>{if(e.target===e.currentTarget) close.current();}}>
    <div role="dialog" aria-modal="true" aria-label={ariaLabel || 'Staff Hub dialog'} ref={panel} tabIndex={-1}
      className={'w-full overflow-y-auto border border-slate-100 bg-white shadow-2xl outline-none '+(widthClass || 'max-w-2xl')+
        (drawer ? ' h-full panel-enter' : ' max-h-[92dvh] rounded-3xl p-5 sm:p-8 modal-enter')}>{children}</div>
  </div>;
}

export const SlideoutShell: React.FC<OverlayProps> = props => <ModalPortal><Overlay {...props} drawer/></ModalPortal>;
export const CenterModalShell: React.FC<OverlayProps> = props => <ModalPortal><Overlay {...props}/></ModalPortal>;

export const ModalShell: React.FC<{ onClose: () => void; children: React.ReactNode }> = ({ onClose, children }) => (
  <CenterModalShell onClose={onClose}>{children}</CenterModalShell>
);

// ============================================================
//  Form primitives
// ============================================================

const FieldLabel = React.createContext<string|undefined>(undefined);
export const Field: React.FC<{label: string; children:React.ReactNode}> = ({label,children}) => {
  const id = React.useId();
  return <FieldLabel.Provider value={id}><div><div id={id} className="text-xs font-bold text-slate-600 mb-1.5">{label}</div>{children}</div></FieldLabel.Provider>;
};

export const Select: React.FC<{ value: string; onChange: (v: string) => void; children: React.ReactNode }> = ({ value, onChange, children }) => (
  <div className="relative">
    <select
      aria-labelledby={React.useContext(FieldLabel)}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full h-11 pl-4 pr-10 rounded-2xl bg-white border border-slate-200 text-sm text-charcoal appearance-none focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
    >
      {children}
    </select>
    <ChevronDown className="w-4 h-4 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none" />
  </div>
);

export const TextInput: React.FC<{ value: string; onChange: (v: string) => void; placeholder?: string }> = ({ value, onChange, placeholder }) => (
  <input
    aria-labelledby={React.useContext(FieldLabel)}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    placeholder={placeholder}
    className="w-full h-11 px-4 rounded-2xl bg-white border border-slate-200 text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
  />
);

export const TextArea: React.FC<{ value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }> = ({ value, onChange, rows = 3, placeholder }) => (
  <textarea
    aria-labelledby={React.useContext(FieldLabel)}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    rows={rows}
    placeholder={placeholder}
    className="w-full px-4 py-3 rounded-2xl bg-white border border-slate-200 text-sm text-charcoal focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30"
  />
);

// ============================================================
//  Small display primitives
// ============================================================

export const StatCell: React.FC<{ label: string; value: string; sub?: string; tone?: 'ok' | 'amber' | 'red'; inline?: boolean }> = ({
  label,
  value,
  sub,
  tone,
  inline,
}) => {
  const valueColor = tone === 'amber' ? 'text-amber-600' : tone === 'red' ? 'text-red-600' : 'text-charcoal';
  return (
    <div className={inline ? 'inline-block' : ''}>
      <div className="text-[11px] font-black tracking-widest text-slate-500 mb-0.5">{label}</div>
      <div className={`font-display font-black text-2xl ${valueColor}`}>{value}</div>
      {sub && <div className={`text-xs mt-0.5 ${tone ? valueColor + '/80 opacity-80' : 'text-slate-400'}`}>{sub}</div>}
    </div>
  );
};

export const IconBtn: React.FC<{ children: React.ReactNode; onClick?: () => void; title?: string }> = ({ children, onClick, title }) => (
  <button title={title} onClick={onClick} className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center hover:bg-slate-50 text-slate-600">
    {children}
  </button>
);

export const FilterChip: React.FC<{ children: React.ReactNode; active: boolean; onClick: () => void; tone?: 'amber' | 'red' }> = ({
  children,
  active,
  onClick,
  tone,
}) => {
  const activeStyles =
    tone === 'amber'
      ? 'bg-amber-50 text-amber-600 border-amber-200'
      : tone === 'red'
      ? 'bg-red-50 text-red-600 border-red-200'
      : 'bg-[#0D9488]/10 text-[#0D9488] border-[#0D9488]/25';
  return (
    <button
      onClick={onClick}
      className={`h-9 px-4 rounded-full text-xs font-bold border transition ${
        active ? activeStyles : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
      }`}
    >
      {children}
    </button>
  );
};

const TONE_BG: Record<AvatarTone, string> = {
  teal: 'from-[#2DD4BF] to-[#0D9488]',
  sky: 'from-sky-300 to-sky-500',
  violet: 'from-violet-300 to-violet-500',
  amber: 'from-amber-300 to-amber-500',
  slate: 'from-slate-300 to-slate-400',
};

export const Avatar: React.FC<{ name: string; tone?: AvatarTone; size?: 'sm' | 'md' | 'lg' }> = ({ name, tone = 'teal', size = 'md' }) => {
  const dim = size === 'sm' ? 'w-8 h-8 text-[11px]' : size === 'lg' ? 'w-14 h-14 text-lg' : 'w-9 h-9 text-xs';
  return (
    <div className={`rounded-full bg-gradient-to-br ${TONE_BG[tone]} text-white font-black flex items-center justify-center flex-shrink-0 ${dim}`}>
      {initials(name)}
    </div>
  );
};

export const CloseBtn: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button type="button" aria-label="Close dialog" onClick={onClick} className="w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center flex-shrink-0">
    <X className="w-4 h-4 text-slate-500" />
  </button>
);

export const EmptyState: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="rounded-2xl border border-dashed border-slate-200 p-5 text-sm text-slate-500 text-center">{children}</div>
);

export const HeaderChipBtn: React.FC<{
  onClick?: () => void;
  disabled?: boolean;
  icon: React.ReactNode;
  count?: number;
  tone: 'amber' | 'teal';
  children: React.ReactNode;
}> = ({ onClick, disabled, icon, count = 0, tone, children }) => {
  const badge = tone === 'amber' ? 'bg-amber-500' : 'bg-[#0D9488]';
  return (
    <button type="button" disabled={disabled} aria-haspopup={disabled ? undefined : 'dialog'} onClick={onClick} className="relative inline-flex items-center gap-2 h-11 px-5 rounded-full bg-white border border-slate-200 text-charcoal font-bold text-sm enabled:hover:bg-slate-50">
      {icon}
      {children}
      {count > 0 && (
        <span className={`ml-1 min-w-[20px] h-5 px-1.5 rounded-full text-white text-[11px] font-black flex items-center justify-center ${badge}`}>{count}</span>
      )}
    </button>
  );
};
