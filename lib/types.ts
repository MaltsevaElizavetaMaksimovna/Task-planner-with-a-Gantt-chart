export type Role = "director" | "creator" | "executor";

export type TaskStatus = "planned" | "in_progress" | "pending_review" | "done";

export type CalendarExceptionType =
  | "holiday"
  | "vacation"
  | "exam_session"
  | "extra_workday";

export interface CalendarException {
  id: string;
  date: string; // YYYY-MM-DD
  type: CalendarExceptionType;
  label: string;
  /** Для кого действует окно (например, "students", "all", "backend") */
  audience?: string;
}

export interface ProjectCalendar {
  id: string;
  name: string;
  skipWeekends: boolean;
  exceptions: CalendarException[];
}

export interface TaskDependency {
  predecessorId: string;
  lagWorkdays?: number; // опциональный буфер в рабочих днях
}

export interface TaskItem {
  id: string;
  projectId: string;
  title: string;
  description?: string;
  track?: string; // например: "analytics" | "backend" | "frontend" | "pr"
  durationWorkdays: number;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (вычисляется по рабочим дням)
  /** Жёстко критическая задача: не сжимается автоматически при каскаде и подсвечивает конфликт */
  isCritical: boolean;
  /** Жёсткий дедлайн (например, выход сборника к открытию конференции) */
  hardDeadline?: string; // YYYY-MM-DD
  dependencies: TaskDependency[];
  creatorId: string;
  assigneeId: string;
  status: TaskStatus;
  /** Исполнитель сообщил, что работа закончена; закрыть в "done" могут creatorId или руководитель */
  readyForReview?: boolean;
  updatedAt: string;
}

export interface WarningItem {
  taskId: string;
  taskTitle: string;
  level: "info" | "warning" | "critical";
  code:
    | "CASCADE_SHIFT"
    | "DEADLINE_APPROACHING"
    | "CRITICAL_CONFLICT"
    | "CALENDAR_BLACKOUT";
  message: string;
  daysLeft?: number;
}

export interface AuditLogEntry {
  id: string;
  projectId: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  action: string;
  details: string;
}

export interface ProjectTemplate {
  id: string;
  name: string;
  description: string;
  calendarId: string;
  tasks: Array<{
    refKey: string;
    title: string;
    track?: string;
    durationWorkdays: number;
    offsetWorkdaysFromStart: number;
    isCritical: boolean;
    hardDeadlineOffsetWorkdays?: number;
    dependsOnRefKeys: string[];
    defaultAssigneeId: string;
  }>;
}

export interface ProjectState {
  id: string;
  name: string;
  calendarId: string;
  directorId: string;
  tasks: TaskItem[];
  auditLog: AuditLogEntry[];
}
