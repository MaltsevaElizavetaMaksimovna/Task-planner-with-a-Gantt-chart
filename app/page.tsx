"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Gantt, Task, ViewMode } from "gantt-task-react";
import "gantt-task-react/dist/index.css";
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  CopyPlus,
  History,
  ListTodo,
  Lock,
  Plus,
  RefreshCw,
  ShieldAlert,
  UserCheck,
} from "lucide-react";
import { parseISO } from "date-fns";
import type {
  AuditLogEntry,
  ProjectCalendar,
  ProjectTemplate,
  Role,
  TaskItem,
  TaskStatus,
  WarningItem,
} from "@/lib/types";

interface UserDto {
  id: string;
  name: string;
  role: Role;
}

interface ProjectDto {
  id: string;
  name: string;
  calendarId: string;
  directorId: string;
  tasks: TaskItem[];
  auditLog: AuditLogEntry[];
  warnings?: WarningItem[];
}

interface MyTaskDto extends TaskItem {
  projectName: string;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  planned: "Запланирована",
  in_progress: "В работе",
  pending_review: "На проверке",
  done: "Выполнено",
};

const ROLE_LABELS: Record<Role, string> = {
  director: "Руководитель",
  creator: "Создатель задач",
  executor: "Исполнитель",
};

export default function HomePage() {
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [users, setUsers] = useState<UserDto[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("fadeev");
  const [calendars, setCalendars] = useState<ProjectCalendar[]>([]);
  const [templates, setTemplates] = useState<ProjectTemplate[]>([]);
  const [myTasks, setMyTasks] = useState<MyTaskDto[]>([]);

  const [activeTab, setActiveTab] = useState<"gantt" | "my_tasks" | "calendar" | "audit">("gantt");
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.Day);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerInfo, setBannerInfo] = useState<string | null>(null);

  // Форма создания задачи
  const [title, setTitle] = useState("");
  const [track, setTrack] = useState("backend");
  const [durationWorkdays, setDurationWorkdays] = useState<number>(5);
  const [startDate, setStartDate] = useState("2026-12-14");
  const [assigneeId, setAssigneeId] = useState("petrov");
  const [isCritical, setIsCritical] = useState(false);
  const [hardDeadline, setHardDeadline] = useState("");
  const [selectedDeps, setSelectedDeps] = useState<string[]>([]);

  // Форма разворачивания шаблона
  const [tplId, setTplId] = useState("tpl-conference");
  const [tplProjectName, setTplProjectName] = useState("Конференция Осень 2027");
  const [tplStartDate, setTplStartDate] = useState("2027-09-01");

  const loadData = useCallback(
    async (keepProjectId?: string) => {
      try {
        setLoading(true);
        const res = await fetch(`/api/projects?assigneeId=${encodeURIComponent(currentUserId)}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Не удалось загрузить проекты");
        }

        const loadedProjects: ProjectDto[] = data.projects ?? [];
        setProjects(loadedProjects);
        setUsers(data.users ?? []);
        setCalendars(data.calendars ?? []);
        setTemplates(data.templates ?? []);
        setMyTasks(data.myTasks ?? []);

        const targetId = keepProjectId || selectedProjectId;
        if (loadedProjects.length > 0) {
          const exists = loadedProjects.some((p) => p.id === targetId);
          setSelectedProjectId(exists ? targetId : loadedProjects[0].id);
        }
      } catch (e) {
        setBannerError(e instanceof Error ? e.message : "Ошибка загрузки");
      } finally {
        setLoading(false);
      }
    },
    [currentUserId, selectedProjectId]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? projects[0],
    [projects, selectedProjectId]
  );

  const currentUser = useMemo(
    () => users.find((u) => u.id === currentUserId),
    [users, currentUserId]
  );

  const activeCalendar = useMemo(
    () => calendars.find((c) => c.id === currentProject?.calendarId) ?? calendars[0],
    [calendars, currentProject]
  );

  const userNameById = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => map.set(u.id, u.name));
    return map;
  }, [users]);

  const ganttTasks: Task[] = useMemo(() => {
    if (!currentProject || currentProject.tasks.length === 0) return [];
    return currentProject.tasks.map((t) => {
      const start = parseISO(t.startDate);
      const end = parseISO(t.endDate);
      // gantt-task-react требует end >= start
      const safeEnd = end <= start ? new Date(start.getTime() + 24 * 60 * 60 * 1000) : end;

      const progress =
        t.status === "done"
          ? 100
          : t.status === "pending_review"
            ? 85
            : t.status === "in_progress"
              ? 45
              : 0;

      const barColor =
        t.status === "done"
          ? "#16a34a"
          : t.isCritical
            ? "#dc2626"
            : t.status === "pending_review"
              ? "#d97706"
              : "#2563eb";

      return {
        id: t.id,
        name: `${t.isCritical ? "★ " : ""}${t.title}`,
        start,
        end: safeEnd,
        progress,
        type: "task",
        dependencies: t.dependencies.map((d) => d.predecessorId),
        styles: {
          backgroundColor: barColor,
          backgroundSelectedColor: barColor,
          progressColor: "#0f172a",
          progressSelectedColor: "#0f172a",
        },
      };
    });
  }, [currentProject]);

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!currentProject || !title.trim()) return;

    setBusy(true);
    setBannerError(null);
    setBannerInfo(null);
    try {
      const res = await fetch(`/api/projects/${currentProject.id}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          track,
          durationWorkdays: Number(durationWorkdays),
          startDate,
          assigneeId,
          isCritical,
          hardDeadline: hardDeadline || undefined,
          dependencyIds: selectedDeps,
          actorId: currentUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ошибка при добавлении задачи");

      setTitle("");
      setHardDeadline("");
      setSelectedDeps([]);
      setBannerInfo("Задача добавлена, график и зависимости пересчитаны.");
      await loadData(currentProject.id);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Ошибка создания задачи");
    } finally {
      setBusy(false);
    }
  }

  async function handleShiftTaskStart(taskId: string, newStartDate: string) {
    if (!currentProject || !newStartDate) return;
    setBusy(true);
    setBannerError(null);
    setBannerInfo(null);
    try {
      const res = await fetch(`/api/projects/${currentProject.id}/tasks`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId,
          startDate: newStartDate,
          actorId: currentUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ошибка пересчёта");

      setBannerInfo(
        `Каскадный пересчёт выполнен. Сдвинуто задач: ${data.shiftedCount ?? 0}.`
      );
      await loadData(currentProject.id);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Ошибка сдвига");
    } finally {
      setBusy(false);
    }
  }

  async function handleStatusChange(projectId: string, taskId: string, nextStatus: TaskStatus) {
    setBusy(true);
    setBannerError(null);
    setBannerInfo(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/tasks/${taskId}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: nextStatus,
          actorId: currentUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Недостаточно прав для смены статуса");

      setBannerInfo(`Статус обновлён: ${STATUS_LABELS[nextStatus]}.`);
      await loadData(projectId);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Ошибка смены статуса");
    } finally {
      setBusy(false);
    }
  }

  async function handleInstantiateTemplate(e: React.FormEvent) {
    e.preventDefault();
    if (!tplProjectName.trim() || !tplStartDate) return;

    setBusy(true);
    setBannerError(null);
    setBannerInfo(null);
    try {
      const res = await fetch("/api/templates/instantiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: tplId,
          projectName: tplProjectName,
          startDate: tplStartDate,
          actorId: currentUserId,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Ошибка разворачивания шаблона");

      setBannerInfo(`Создан новый проект «${data.project.name}» по шаблону.`);
      await loadData(data.project.id);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Ошибка шаблона");
    } finally {
      setBusy(false);
    }
  }

  function toggleDependency(depId: string) {
    setSelectedDeps((prev) =>
      prev.includes(depId) ? prev.filter((id) => id !== depId) : [...prev, depId]
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Верхняя панель управления */}
      <header className="border-b border-slate-200 bg-white px-6 py-4 shadow-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900">
              Планировщик проектов и диаграмма Ганта
            </h1>
            <p className="text-xs text-slate-500">
              Каскадные зависимости N→1, производственный календарь, критические сроки и контроль ролей
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Выбор проекта */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Проект:</span>
              <select
                value={currentProject?.id ?? ""}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Выбор текущего пользователя (проверка прав) */}
            <div className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5">
              <UserCheck className="h-4 w-4 text-indigo-600" />
              <span className="text-xs font-medium text-indigo-900">Вы вошли как:</span>
              <select
                value={currentUserId}
                onChange={(e) => setCurrentUserId(e.target.value)}
                className="bg-transparent text-sm font-semibold text-indigo-950 focus:outline-none"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} [{ROLE_LABELS[u.role]}]
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => loadData(currentProject?.id)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Обновить
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {/* Уведомления об ошибках / успехе */}
        {bannerError && (
          <div className="flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
            <ShieldAlert className="h-5 w-5 shrink-0 text-red-600" />
            <span>{bannerError}</span>
          </div>
        )}
        {bannerInfo && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{bannerInfo}</span>
          </div>
        )}

        {/* Упреждающие предупреждения по срокам и критическим задачам */}
        {currentProject?.warnings && currentProject.warnings.length > 0 && (
          <section className="rounded-xl border border-amber-300 bg-amber-50/80 p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-950">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Упреждающие сигналы и контроль критических сроков ({currentProject.warnings.length})
            </div>
            <ul className="space-y-1.5 text-xs">
              {currentProject.warnings.map((w, idx) => (
                <li
                  key={`${w.taskId}-${w.code}-${idx}`}
                  className={`rounded-md px-3 py-1.5 ${
                    w.level === "critical"
                      ? "bg-red-100 font-medium text-red-900"
                      : "bg-amber-100/80 text-amber-950"
                  }`}
                >
                  {w.message}
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Навигация по вкладкам */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setActiveTab("gantt")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
                activeTab === "gantt"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <Clock className="h-4 w-4" />
              Диаграмма и задачи проекта
            </button>

            <button
              onClick={() => setActiveTab("my_tasks")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
                activeTab === "my_tasks"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <ListTodo className="h-4 w-4" />
              Что назначено мне ({myTasks.length})
            </button>

            <button
              onClick={() => setActiveTab("calendar")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
                activeTab === "calendar"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <CalendarIcon className="h-4 w-4" />
              Производственный календарь
            </button>

            <button
              onClick={() => setActiveTab("audit")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium ${
                activeTab === "audit"
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              <History className="h-4 w-4" />
              История изменений ({currentProject?.auditLog.length ?? 0})
            </button>
          </div>

          {activeTab === "gantt" && (
            <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1 text-xs">
              {[
                { label: "Дни", mode: ViewMode.Day },
                { label: "Недели", mode: ViewMode.Week },
                { label: "Месяцы", mode: ViewMode.Month },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={() => setViewMode(item.mode)}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    viewMode === item.mode
                      ? "bg-slate-900 text-white"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* ВКЛАДКА 1: ГАНТ + СПИСОК ЗАДАЧ + ФОРМЫ */}
        {activeTab === "gantt" && currentProject && (
          <div className="space-y-6">
            {/* Диаграмма Ганта */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">{currentProject.name}</h2>
                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-blue-600" /> Обычная
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Критическая (не сжимается)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-600" /> На проверке
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Выполнено
                  </span>
                </div>
              </div>

              {ganttTasks.length > 0 ? (
                <div className="overflow-x-auto">
                  <Gantt
                    tasks={ganttTasks}
                    viewMode={viewMode}
                    locale="ru"
                    listCellWidth="220px"
                    columnWidth={viewMode === ViewMode.Day ? 44 : 90}
                  />
                </div>
              ) : (
                <p className="py-8 text-center text-sm text-slate-500">В проекте пока нет задач.</p>
              )}
            </div>

            {/* Таблица задач с проверкой прав на закрытие и сдвигом сроков */}
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-200 px-4 py-3">
                <h3 className="text-sm font-semibold">
                  Задачи проекта (сдвиг старта автоматически пересчитывает цепочку)
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5 font-semibold">Задача</th>
                      <th className="px-3 py-2.5 font-semibold">Исполнитель / Автор</th>
                      <th className="px-3 py-2.5 font-semibold">Старт (сдвинуть)</th>
                      <th className="px-3 py-2.5 font-semibold">Раб. дн.</th>
                      <th className="px-3 py-2.5 font-semibold">Окончание</th>
                      <th className="px-3 py-2.5 font-semibold">Зависит от</th>
                      <th className="px-3 py-2.5 font-semibold">Статус и приёмка</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {currentProject.tasks.map((t) => {
                      const canClose =
                        currentUser?.role === "director" ||
                        currentProject.directorId === currentUserId ||
                        t.creatorId === currentUserId;

                      const depNames = t.dependencies
                        .map(
                          (d) =>
                            currentProject.tasks.find((item) => item.id === d.predecessorId)?.title ??
                            d.predecessorId
                        )
                        .join(", ");

                      return (
                        <tr key={t.id} className="hover:bg-slate-50/80">
                          <td className="px-4 py-3 font-medium">
                            <div className="flex items-center gap-1.5">
                              {t.isCritical && (
                                <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                                  КРИТ.
                                </span>
                              )}
                              <span>{t.title}</span>
                            </div>
                            {t.hardDeadline && (
                              <div className="mt-0.5 text-[11px] text-red-600">
                                Жёсткий дедлайн: {t.hardDeadline}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            <div>Исп.: {userNameById.get(t.assigneeId) ?? t.assigneeId}</div>
                            <div className="text-[11px] text-slate-400">
                              Автор: {userNameById.get(t.creatorId) ?? t.creatorId}
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <input
                              type="date"
                              value={t.startDate}
                              disabled={busy}
                              onChange={(e) => handleShiftTaskStart(t.id, e.target.value)}
                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                            />
                          </td>
                          <td className="px-3 py-3 font-semibold">{t.durationWorkdays}</td>
                          <td className="px-3 py-3 font-medium">{t.endDate}</td>
                          <td className="px-3 py-3 text-slate-500">{depNames || "—"}</td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                  t.status === "done"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : t.status === "pending_review"
                                      ? "bg-amber-100 text-amber-800"
                                      : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {STATUS_LABELS[t.status]}
                              </span>

                              {t.status !== "done" && (
                                <button
                                  onClick={() =>
                                    handleStatusChange(currentProject.id, t.id, "pending_review")
                                  }
                                  disabled={busy || t.status === "pending_review"}
                                  className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-40"
                                >
                                  На проверку
                                </button>
                              )}

                              {t.status !== "done" && (
                                <button
                                  onClick={() =>
                                    handleStatusChange(currentProject.id, t.id, "done")
                                  }
                                  disabled={busy}
                                  title={
                                    canClose
                                      ? "Закрыть задачу как выполненную"
                                      : "Сервер отклонит: закрывать может только автор или руководитель"
                                  }
                                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                                    canClose
                                      ? "bg-emerald-600 text-white hover:bg-emerald-700"
                                      : "border border-slate-300 bg-slate-100 text-slate-500"
                                  }`}
                                >
                                  {!canClose && <Lock className="h-3 w-3" />}
                                  Выполнено
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Нижний блок: Добавление задачи + Копирование шаблона */}
            <div className="grid gap-6 lg:grid-cols-3">
              <form
                onSubmit={handleCreateTask}
                className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-2"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Plus className="h-4 w-4 text-indigo-600" />
                  Добавить задачу в текущий проект
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Название задачи
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Например: Сверстать программу конференции"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Исполнитель
                    </label>
                    <select
                      value={assigneeId}
                      onChange={(e) => setAssigneeId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {users.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Дата начала
                    </label>
                    <input
                      type="date"
                      required
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Длительность (рабочих дней)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={365}
                      required
                      value={durationWorkdays}
                      onChange={(e) => setDurationWorkdays(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Жёсткий дедлайн (опционально)
                    </label>
                    <input
                      type="date"
                      value={hardDeadline}
                      onChange={(e) => setHardDeadline(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Трек / направление
                    </label>
                    <input
                      type="text"
                      value={track}
                      onChange={(e) => setTrack(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* Выбор нескольких предшественников (N -> 1) */}
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-slate-600">
                    Зависит от задач (можно выбрать несколько — связь N → 1):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {currentProject.tasks.map((t) => {
                      const active = selectedDeps.includes(t.id);
                      return (
                        <button
                          type="button"
                          key={t.id}
                          onClick={() => toggleDependency(t.id)}
                          className={`rounded-full border px-3 py-1 text-xs transition ${
                            active
                              ? "border-indigo-600 bg-indigo-600 text-white"
                              : "border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {t.title}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={isCritical}
                      onChange={(e) => setIsCritical(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-red-600"
                    />
                    Критическая задача (длительность не сжимается автоматически)
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    Добавить и пересчитать
                  </button>
                </div>
              </form>

              {/* Разворачивание типового паттерна */}
              <form
                onSubmit={handleInstantiateTemplate}
                className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <CopyPlus className="h-4 w-4 text-emerald-600" />
                  Развернуть паттерн на новые даты
                </div>
                <p className="text-xs text-slate-500">
                  Клонирует цепочку зависимостей на новый цикл (например, следующую конференцию) с
                  учётом производственного календаря.
                </p>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Шаблон</label>
                  <select
                    value={tplId}
                    onChange={(e) => setTplId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Название нового проекта
                  </label>
                  <input
                    type="text"
                    required
                    value={tplProjectName}
                    onChange={(e) => setTplProjectName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Дата старта нового цикла
                  </label>
                  <input
                    type="date"
                    required
                    value={tplStartDate}
                    onChange={(e) => setTplStartDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  Создать проект из шаблона
                </button>
              </form>
            </div>
          </div>
        )}

        {/* ВКЛАДКА 2: ЧТО НАЗНАЧЕНО МНЕ (ПО ВСЕМ ПРОЕКТАМ) */}
        {activeTab === "my_tasks" && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-1 text-base font-semibold">
              Персональный план: {userNameById.get(currentUserId) ?? currentUserId}
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Единый список задач по всем проектам, где вы назначены исполнителем.
            </p>

            {myTasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                На выбранного пользователя пока не назначено ни одной задачи.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Проект</th>
                      <th className="px-3 py-2">Задача</th>
                      <th className="px-3 py-2">Сроки</th>
                      <th className="px-3 py-2">Статус</th>
                      <th className="px-3 py-2">Действие</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {myTasks.map((t) => (
                      <tr key={t.id}>
                        <td className="px-3 py-2.5 font-medium text-slate-600">{t.projectName}</td>
                        <td className="px-3 py-2.5 font-semibold">{t.title}</td>
                        <td className="px-3 py-2.5">
                          {t.startDate} — {t.endDate} ({t.durationWorkdays} раб. дн.)
                        </td>
                        <td className="px-3 py-2.5">{STATUS_LABELS[t.status]}</td>
                        <td className="px-3 py-2.5">
                          {t.status !== "done" && t.status !== "pending_review" && (
                            <button
                              onClick={() =>
                                handleStatusChange(t.projectId, t.id, "pending_review")
                              }
                              className="rounded bg-amber-500 px-2.5 py-1 text-xs font-medium text-white hover:bg-amber-600"
                            >
                              Сообщить о готовности
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ВКЛАДКА 3: ПРОИЗВОДСТВЕННЫЙ КАЛЕНДАРЬ */}
        {activeTab === "calendar" && activeCalendar && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-1 text-base font-semibold">{activeCalendar.name}</h2>
            <p className="mb-4 text-xs text-slate-500">
              Эти даты автоматически исключаются при расчёте рабочих дней (выходные сб/вс,
              новогодние праздники, студенческие каникулы, сессии).
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {activeCalendar.exceptions.map((ex) => (
                <div
                  key={ex.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-800">{ex.label}</div>
                    <div className="text-[11px] text-slate-500">
                      Категория: {ex.type} • Для: {ex.audience ?? "all"}
                    </div>
                  </div>
                  <span className="rounded bg-white px-2 py-1 font-mono font-semibold text-slate-700">
                    {ex.date}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ВКЛАДКА 4: ИСТОРИЯ ИЗМЕНЕНИЙ */}
        {activeTab === "audit" && currentProject && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <h2 className="mb-1 text-base font-semibold">
              Журнал изменений проекта «{currentProject.name}»
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Фиксирует создание задач, каскадные пересчёты, передачу на проверку, закрытие и
              разворачивание шаблонов.
            </p>
            <ul className="space-y-2 text-xs">
              {currentProject.auditLog.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-baseline justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
                >
                  <div>
                    <span className="mr-2 rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-semibold">
                      {entry.action}
                    </span>
                    <span className="font-semibold text-slate-800">{entry.actorName}:</span>{" "}
                    <span className="text-slate-700">{entry.details}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400">
                    {new Date(entry.timestamp).toLocaleString("ru-RU")}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </div>
  );
}
