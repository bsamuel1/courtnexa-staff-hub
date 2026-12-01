import type { Shift, StaffMember } from './types';

export function nextId(prefix: string): string {
  const id = typeof crypto.randomUUID === 'function' ? crypto.randomUUID()
    : Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
  return prefix + '-' + id;
}

export function initials(name: string): string {
  return name
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

// '7:30 AM' -> 7.5
export function timeToHour(t: string): number {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) {
    const clock = t.trim().match(/^(\d{1,2}):(\d{2})$/);
    return clock && Number(clock[1]) < 24 && Number(clock[2]) < 60 ? Number(clock[1]) + Number(clock[2]) / 60 : 0;
  }
  let h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  const pm = m[3].toUpperCase() === 'PM';
  if (pm && h !== 12) h += 12;
  if (!pm && h === 12) h = 0;
  return h + min / 60;
}

// Map visible week index (0=Mon..6=Sun) to JS day-of-week (0=Sun..6=Sat)
export function toDow(dayIndex: number): number {
  return (dayIndex + 1) % 7;
}

export type CandidateScore = {
  staff: StaffMember;
  score: number;
  reasons: string[];
  warnings: string[];
};


export type ShiftChange = {
  shift: Shift;
  previous?: Shift;
  kind: 'added' | 'removed' | 'reassigned' | 'time-changed' | 'other-changed';
  summary: string;
};
