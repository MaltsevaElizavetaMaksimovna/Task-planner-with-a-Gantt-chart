import { addWorkingDays, calculateEndDate, recalculateSchedule, toDateStr } from "./scheduler";
import {
  AuditLogEntry,
  ProjectCalendar,
  ProjectState,
  ProjectTemplate,
  Role,
  TaskItem,
  TaskStatus,
} from "./types";

export interface UserProfile {
  id: string;
  name: string;
  role: Role;
}

export const USERS: Record<string, UserProfile> = {
  fadeev: { id: "fadeev", name: "Фадеев А.С. (Руководитель)", role: "director" },
  ivanov: { id: "ivanov", name: "Иванов И.И.", role: "creator" },
  petrov: { id: "petrov", name: "Петров П.П.", role: "executor" },
  sidorova: { id: "sidorova", name: "Сидорова А.В.", role: "executor" },
};

export const CALENDARS: Record<string, ProjectCalendar> = {
  conference_cal: {
    id: "conference_cal",
    name: "Вуз и конференция (праздники, каникулы, сессии)",
    skipWeekends: true,
    exceptions: [
      { id: "ex-1", date: "2027-01-01", type: "holiday", label: "Новогодние каникулы", audience: "all" },
      { id: "ex-2", date: "2027-01-04", type: "holiday", label: "Новогодние каникулы", audience: "all" },
      { id: "ex-3", date: "2027-01-05", type: "holiday", label: "Новогодние каникулы", audience: "all" },
      { id: "ex-4", date: "2027-01-06", type: "holiday", label: "Новогодние каникулы", audience: "all" },
      { id: "ex-5", date: "2027-01-07", type: "holiday", label: "Рождество", audience: "all" },
      { id: "ex-6", date: "2027-01-08", type: "holiday", label: "Новогодние каникулы", audience: "all" },
      {
        id: "ex-7",
        date: "2027-01-11",
        type: "vacation",
        label: "Студенческие каникулы",
        audience: "students",
      },
      {
        id: "ex-8",
        date: "2027-01-12",
        type: "vacation",
        label: "Студенческие каникулы",
        audience: "students",
      },
      {
        id: "ex-9",
        date: "2027-01-13",
        type: "vacation",
        label: "Студенческие каникулы",
        audience: "students",
      },
      {
        id: "ex-10",
        date: "2027-01-14",
        type: "vacation",
        label: "Студенческие каникулы",
        audience: "students",
      },
      {
        id: "ex-11",
        date: "2027-01-15",
        type: "vacation",
        label: "Студенческие каникулы",
        audience: "students",
      },
      {
        id: "ex-12",
        date: "2027-01-25",
        type: "exam_session",
        label: "Зимняя сессия",
        audience: "students",
      },
    ],
  },
};

export const TEMPLATES: ProjectTemplate[] = [
  {
    id: "tpl-conference",
    name: "Ежегодная конференция (паттерн)",
    description: "Запуск сайта → реклама/информирование + приём статей → вёрстка сборника (критическая) → открытие",
    calendarId: "conference_cal",
    tasks: [
      {
        refKey: "site",
        title: "Запуск сайта конференции",
        track: "web",
        durationWorkdays: 10,
        offsetWorkdaysFromStart: 0,
        isCritical: false,
        dependsOnRefKeys: [],
        defaultAssigneeId: "ivanov",
      },
      {
        refKey: "ads",
        title: "Запуск рекламы и информирование участников",
        track: "pr",
        durationWorkdays: 12,
        offsetWorkdaysFromStart: 0,
        isCritical: false,
        dependsOnRefKeys: ["site"],
        defaultAssigneeId: "petrov",
      },
      {
        refKey: "papers",
        title: "Приём и рецензирование статей",
        track: "program",
        durationWorkdays: 15,
        offsetWorkdaysFromStart: 0,
        isCritical: false,
        dependsOnRefKeys: ["site"],
        defaultAssigneeId: "sidorova",
      },
      {
        refKey: "layout",
        title: "Вёрстка сборника трудов (не сжимается)",
        track: "editorial",
        durationWorkdays: 22,
        offsetWorkdaysFromStart: 0,
        isCritical: true,
        dependsOnRefKeys: ["papers"],
        defaultAssigneeId: "ivanov",
      },
      {
        refKey: "opening",
        title: "Открытие конференции",
        track: "event",
        durationWorkdays: 2,
        offsetWorkdaysFromStart: 0,
        isCritical: true,
        dependsOnRefKeys: ["ads", "layout"],
        defaultAssigneeId: "fadeev",
      },
    ],
  },
];

function createAudit(
  projectId: string,
  actorId: string,
  action: string,
  details: string
): AuditLogEntry {
  const actor = USERS[actorId] ?? { id: actorId, name: actorId, role: "executor" as Role };
  return {
    id: crypto.randomUUID(),
    projectId,
    timestamp: new Date().toISOString(),
    actorId: actor.id,
    actorName: actor.name,
    action,
    details,
  };
}

function buildInitialProjects(): Record<string, ProjectState> {
  const cal = CALENDARS.conference_cal;
  const p1Id = "proj-conf-2027";
  const p2Id = "proj-soft-release";

  const t1: TaskItem = {
    id: "t-site",
    projectId: p1Id,
    title: "Запуск сайта конференции",
    track: "web",
    durationWorkdays: 8,
    startDate: "2026-12-14",
    endDate: calculateEndDate("2026-12-14", 8, cal),
    isCritical: false,
    dependencies: [],
    creatorId: "fadeev",
    assigneeId: "ivanov",
    status: "in_progress",
    updatedAt: new Date().toISOString(),
  };

  const t2: TaskItem = {
    id: "t-ads",
    projectId: p1Id,
    title: "Запуск рекламы и информирование",
    track: "pr",
    durationWorkdays: 10,
    startDate: "2026-12-24",
    endDate: calculateEndDate("2026-12-24", 10, cal),
    isCritical: false,
    dependencies: [{ predecessorId: "t-site" }],
    creatorId: "fadeev",
    assigneeId: "petrov",
    status: "planned",
    updatedAt: new Date().toISOString(),
  };

  const t3: TaskItem = {
    id: "t-papers",
    projectId: p1Id,
    title: "Приём статей и отбор докладов",
    track: "program",
    durationWorkdays: 12,
    startDate: "2026-12-24",
    endDate: calculateEndDate("2026-12-24", 12, cal),
    isCritical: false,
    dependencies: [{ predecessorId: "t-site" }],
    creatorId: "ivanov",
    assigneeId: "sidorova",
    status: "planned",
    updatedAt: new Date().toISOString(),
  };

  const t4: TaskItem = {
    id: "t-digest",
    projectId: p1Id,
    title: "Вёрстка сборника (критический срок)",
    track: "editorial",
    durationWorkdays: 22,
    startDate: "2027-01-18",
    endDate: calculateEndDate("2027-01-18", 22, cal),
    isCritical: true,
    hardDeadline: "2027-02-26",
    dependencies: [{ predecessorId: "t-papers" }],
    creatorId: "fadeev",
    assigneeId: "ivanov",
    status: "planned",
    updatedAt: new Date().toISOString(),
  };

  // Второй проект — пример из ТЗ с разработкой ПО и подготовительными задачами бэкендера
  const s1: TaskItem = {
    id: "s-infra",
    projectId: p2Id,
    title: "Выделить мощности, развернуть тестовый сервер и настроить безопасность",
    track: "backend",
    durationWorkdays: 5,
    startDate: "2026-12-14",
    endDate: calculateEndDate("2026-12-14", 5, cal),
    isCritical: true,
    dependencies: [],
    creatorId: "fadeev",
    assigneeId: "petrov",
    status: "in_progress",
    updatedAt: new Date().toISOString(),
  };

  const s2: TaskItem = {
    id: "s-analytics",
    projectId: p2Id,
    title: "Сформировать аналитику и спецификацию API",
    track: "analytics",
    durationWorkdays: 6,
    startDate: "2026-12-14",
    endDate: calculateEndDate("2026-12-14", 6, cal),
    isCritical: false,
    dependencies: [],
    creatorId: "fadeev",
    assigneeId: "sidorova",
    status: "in_progress",
    updatedAt: new Date().toISOString(),
  };

  const s3: TaskItem = {
    id: "s-api",
    projectId: p2Id,
    title: "Реализовать бэкенд-сервисы и выкатить на тест",
    track: "backend",
    durationWorkdays: 7,
    startDate: "2026-12-23",
    endDate: calculateEndDate("2026-12-23", 7, cal),
    isCritical: false,
    // Зависит одновременно от готовности инфраструктуры И аналитики (N -> 1)
    dependencies: [{ predecessorId: "s-infra" }, { predecessorId: "s-analytics" }],
    creatorId: "fadeev",
    assigneeId: "petrov",
    status: "planned",
    updatedAt: new Date().toISOString(),
  };

  return {
    [p1Id]: {
      id: p1Id,
      name: "Организация ежегодной конференции",
      calendarId: cal.id,
      directorId: "fadeev",
      tasks: [t1, t2, t3, t4],
      auditLog: [
        createAudit(p1Id, "fadeev", "INIT_PROJECT", "Создан проект конференции с производственным календарем."),
      ],
    },
    [p2Id]: {
      id: p2Id,
      name: "Разработка ПО (треки аналитики, бэкенда, фронтенда)",
      calendarId: cal.id,
      directorId: "fadeev",
      tasks: [s1, s2, s3],
      auditLog: [
        createAudit(p2Id, "fadeev", "INIT_PROJECT", "Создан проект разработки ПО с зависимостями N→1."),
      ],
    },
  };
}

// Глобальный синглтон в памяти процесса Next.js (сохраняется между запросами в рамках сессии сервера)
const globalForStore = globalThis as typeof globalThis & {
  __ganttProjectsStore?: Record<string, ProjectState>;
};

if (!globalForStore.__ganttProjectsStore) {
  globalForStore.__ganttProjectsStore = buildInitialProjects();
}

export function getStore(): Record<string, ProjectState> {
  return globalForStore.__ganttProjectsStore!;
}

export function getProjectOrThrow(projectId: string): ProjectState {
  const proj = getStore()[projectId];
  if (!proj) {
    throw new Error(`Проект не найден: ${projectId}`);
  }
  return proj;
}

export function getCalendarForProject(project: ProjectState): ProjectCalendar {
  return CALENDARS[project.calendarId] ?? CALENDARS.conference_cal;
}

export function canMarkTaskDone(task: TaskItem, project: ProjectState, actorId: string): boolean {
  const user = USERS[actorId];
  if (!user) return false;
  return user.role === "director" || project.directorId === actorId || task.creatorId === actorId;
}

export function updateTaskStatusWithPermissions(params: {
  projectId: string;
  taskId: string;
  nextStatus: TaskStatus;
  actorId: string;
}): { project: ProjectState; warning?: string } {
  const project = getProjectOrThrow(params.projectId);
  const task = project.tasks.find((t) => t.id === params.taskId);
  if (!task) {
    throw new Error("Задача не найдена.");
  }

  // Исполнитель может пометить работу как готовую к проверке
  if (params.nextStatus === "pending_review") {
    task.status = "pending_review";
    task.readyForReview = true;
    task.updatedAt = new Date().toISOString();
    project.auditLog.unshift(
      createAudit(
        project.id,
        params.actorId,
        "REQUEST_REVIEW",
        `Исполнитель отметил задачу «${task.title}» как готовую к проверке.`
      )
    );
    return { project };
  }

  // Закрыть в "done" может только создатель задачи или руководитель
  if (params.nextStatus === "done" && !canMarkTaskDone(task, project, params.actorId)) {
    const err = new Error(
      "Отметить задачу как «Выполнено» может только создатель задачи или руководитель."
    ) as Error & { statusCode?: number };
    err.statusCode = 403;
    throw err;
  }

  task.status = params.nextStatus;
  if (params.nextStatus === "done") {
    task.readyForReview = false;
  }
  task.updatedAt = new Date().toISOString();

  project.auditLog.unshift(
    createAudit(
      project.id,
      params.actorId,
      "STATUS_CHANGE",
      `Статус задачи «${task.title}» изменён на «${params.nextStatus}».`
    )
  );

  return { project };
}

export function instantiateTemplateIntoProject(params: {
  templateId: string;
  projectName: string;
  startDate: string;
  actorId: string;
}): ProjectState {
  const tpl = TEMPLATES.find((t) => t.id === params.templateId);
  if (!tpl) {
    throw new Error("Шаблон не найден.");
  }

  const cal = CALENDARS[tpl.calendarId] ?? CALENDARS.conference_cal;
  const projectId = `proj-${crypto.randomUUID().slice(0, 8)}`;
  const refKeyToId = new Map<string, string>();

  for (const item of tpl.tasks) {
    refKeyToId.set(item.refKey, `t-${crypto.randomUUID().slice(0, 8)}`);
  }

  const tasks: TaskItem[] = tpl.tasks.map((item) => {
    const id = refKeyToId.get(item.refKey)!;
    const taskStart = addWorkingDays(params.startDate, item.offsetWorkdaysFromStart, cal);
    const taskEnd = calculateEndDate(taskStart, item.durationWorkdays, cal);
    const hardDeadline =
      typeof item.hardDeadlineOffsetWorkdays === "number"
        ? addWorkingDays(params.startDate, item.hardDeadlineOffsetWorkdays, cal)
        : undefined;

    return {
      id,
      projectId,
      title: item.title,
      track: item.track,
      durationWorkdays: item.durationWorkdays,
      startDate: taskStart,
      endDate: taskEnd,
      isCritical: item.isCritical,
      hardDeadline,
      dependencies: item.dependsOnRefKeys
        .map((rk) => refKeyToId.get(rk))
        .filter((depId): depId is string => Boolean(depId))
        .map((predecessorId) => ({ predecessorId })),
      creatorId: params.actorId,
      assigneeId: item.defaultAssigneeId,
      status: "planned",
      updatedAt: new Date().toISOString(),
    };
  });

  const recalc = recalculateSchedule(tasks, cal);
  const newProject: ProjectState = {
    id: projectId,
    name: params.projectName,
    calendarId: cal.id,
    directorId: "fadeev",
    tasks: recalc.tasks,
    auditLog: [
      createAudit(
        projectId,
        params.actorId,
        "FROM_TEMPLATE",
        `Проект развёрнут из паттерна «${tpl.name}» с даты ${params.startDate}.`
      ),
    ],
  };

  getStore()[projectId] = newProject;
  return newProject;
}
