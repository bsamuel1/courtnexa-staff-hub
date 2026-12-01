export type Department = 'Member Services' | 'Racquet Sports' | 'Facility Operations';
export type Role = 'Admin' | 'Manager' | 'Trainer' | 'Staff';
export type AvatarTone = 'teal' | 'sky' | 'violet' | 'amber' | 'slate';

export type AvailabilityWindow = {
  dayOfWeek: number; // 0=Sun..6=Sat
  start: string; // '8:00 AM'
  end: string; // '6:00 PM'
};

export type UnavailableWindow = {
  dayOfWeek: number; // 0=Sun..6=Sat
  afterHour?: number;
  beforeHour?: number;
  reason: string;
};

export type Certification = {
  id: string;
  name: string;
  status: 'Current' | 'Expiring soon' | 'Expired';
  expires?: string;
};

export type ManagerNote = {
  id: string;
  author: string;
  date: string;
  note: string;
};

export type StaffMember = {
  id: string;
  name: string;
  role: Role;
  jobTitle: string;
  department: Department;
  email: string;
  phone: string;
  joined: string;
  active: boolean;
  avatarTone: AvatarTone;
  availability: AvailabilityWindow[];
  unavailable: UnavailableWindow[];
  certifications: Certification[];
  preferredHours: string;
  managerNotes: ManagerNote[];
  inviteUrl?: string;
};

export type ShiftStatus = 'Scheduled' | 'Conflict' | 'Open';

export type Shift = {
  id: string;
  employeeId: string | null;
  department: Department;
  role: string;
  dayIndex: number; // 0..6 Mon..Sun within the visible week
  start: string;
  end: string;
  hours: number;
  cost: number;
  location: string;
  area: string;
  break: string;
  notes?: string;
  status: ShiftStatus;
  conflictReason?: string;
  checklistInstanceId?: string;
  recurring?: { frequency: 'Weekly'; weeks: number };
  groupId?: string; // ties shifts created together (recurring / copy actions)
};

export type TaskState = 'To Do' | 'In Progress' | 'Blocked' | 'Done';
export type TaskPriority = 'Low' | 'Normal' | 'High' | 'Urgent';
export type TaskBucket = 'Inbox' | 'Overdue' | 'Today' | 'Upcoming' | 'Completed';

export type Task = {
  id: string;
  title: string;
  detail: string;
  state: TaskState;
  priority: TaskPriority;
  bucket: TaskBucket;
  labels: string[];
  duration: string;
  due: string;
  dueDate?: string | null;
  overdueDays?: number;
  assigneeIds: string[];
  createdAt: string;
  linkedShiftId?: string;
};

export type TaskWrite = Pick<Task, 'title' | 'detail' | 'priority' | 'state' | 'assigneeIds' | 'dueDate'> & {
  id?: string;
};

export type TaskNotification = {
  id: string;
  taskId: string;
  title: string;
  recipientId: string;
  actorId: string;
  createdAt: string;
  read: boolean;
  kind: 'assigned' | 'reassigned';
};

export type TimeOffStatus = 'Pending' | 'Approved' | 'Rejected';
export type TimeOffKind = 'PTO' | 'Unpaid';

export type TimeOffRequest = {
  id: string;
  employeeId: string;
  dayIndices: number[];
  kind: TimeOffKind;
  reason: string;
  submittedAt: string;
  status: TimeOffStatus;
  reviewNote?: string;
};

export type TradeStatus = 'Pending' | 'Accepted' | 'Declined' | 'Approved';

export type TradeRequest = {
  id: string;
  fromShiftId: string;
  fromEmployeeId?: string;
  toShiftId: string | null;
  toEmployeeId: string;
  proposedAt: string;
  status: TradeStatus;
  message?: string;
  conflictReason?: string;
};

export type AckStatus = 'Superseded' | 'Pending' | 'Acknowledged' | 'Cannot work';

export type Acknowledgement = {
  id: string;
  staffId: string;
  shiftId: string;
  changeSummary: string;
  status: AckStatus;
  createdAt: string;
  respondedAt?: string;
};

export type ChecklistTemplateItem = { id: string; label: string };

export type ChecklistTemplate = {
  id: string;
  name: string;
  description: string;
  department: Department | 'All departments';
  items: ChecklistTemplateItem[];
};

export type ChecklistItemState = { id: string; label: string; done: boolean; issue?: string };

export type ChecklistInstance = {
  id: string;
  templateId: string;
  templateName: string;
  shiftId: string;
  staffId: string | null;
  items: ChecklistItemState[];
  createdAt: string;
  completedAt?: string;
};

export type ScheduleTemplate = {
  id: string;
  name: string;
  savedAt: string;
  shifts: Array<Omit<Shift, 'id' | 'status' | 'conflictReason' | 'checklistInstanceId'>>;
};

export type ActivityEntity =
  | { type: 'task'; id: string }
  | { type: 'shift'; id: string }
  | { type: 'trade'; id: string }
  | { type: 'timeoff'; id: string }
  | { type: 'checklist'; id: string }
  | { type: 'staff'; id: string };

export type ActivityEntry = {
  id: string;
  staffId?: string;
  who: string;
  what: string;
  when: string;
  entity?: ActivityEntity;
};
