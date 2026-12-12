import { addDays, differenceInCalendarDays, format, isWeekend, parseISO } from "date-fns";
import { CalendarException, ProjectCalendar, TaskItem, WarningItem } from "./types";

const DATE_FMT = "yyyy-MM-dd";

export function toDateStr(d: Date): string {
  return format(d, DATE_FMT);
}

export function parseDateStr(s: string): Date {
  return parseISO(s);
}

export function isWorkingDay(date: Date, calendar: ProjectCalendar): boolean {
  const key = toDateStr(date);
  const exc = calendar.exceptions.find((e) => e.date === key);

  if (exc?.type === "extra_workday") {
    return true;
  }
  if (
    exc?.type === "holiday" ||
    exc?.type === "vacation" ||
    exc?.type === "exam_session"
  ) {
    return false;
  }
  if (calendar.skipWeekends && isWeekend(date)) {
    return false;
  }
  return true;
}

export function nextWorkingDay(date: Date, calendar: ProjectCalendar): Date {
  let cur = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  let guard = 0;
  while (!isWorkingDay(cur, calendar) && guard < 3650) {
    cur = addDays(cur, 1);
    guard++;
  }
  return cur;
}

/**
 * Рассчитывает дату окончания задачи по количеству рабочих дней.
 * Если durationWorkdays <= 0 (веха), дата окончания равна старту.
 */
export function calculateEndDate(
  startDateStr: string,
  durationWorkdays: number,
  calendar: ProjectCalendar
): string {
  const start = nextWorkingDay(parseDateStr(startDateStr), calendar);
  if (durationWorkdays <= 0) {
    return toDateStr(start);
  }

  let cur = start;
  let counted = isWorkingDay(cur, calendar) ? 1 : 0;
  let guard = 0;

  while (counted < durationWorkdays && guard < 3650) {
    cur = addDays(cur, 1);
    if (isWorkingDay(cur, calendar)) {
      counted++;
    }
    guard++;
  }

  return toDateStr(cur);
}

export function addWorkingDays(
  startDateStr: string,
  workdaysToAdd: number,
  calendar: ProjectCalendar
): string {
  let cur = nextWorkingDay(parseDateStr(startDateStr), calendar);
  if (workdaysToAdd === 0) return toDateStr(cur);

  const step = workdaysToAdd > 0 ? 1 : -1;
  let remaining = Math.abs(workdaysToAdd);
  let guard = 0;

  while (remaining > 0 && guard < 3650) {
    cur = addDays(cur, step);
    if (isWorkingDay(cur, calendar)) {
      remaining--;
    }
    guard++;
  }

  return toDateStr(cur);
}

function getExceptionsInRange(
  startStr: string,
  endStr: string,
  calendar: ProjectCalendar
): CalendarException[] {
  const start = parseDateStr(startStr);
  const end = parseDateStr(endStr);
  return calendar.exceptions.filter((ex) => {
    const d = parseDateStr(ex.date);
    return d >= start && d <= end && ex.type !== "extra_workday";
  });
}

/**
 * Топологическая сортировка графа зависимостей (поддержка N -> 1 и переплетений).
 */
export function topologicalSortTasks(tasks: TaskItem[]): TaskItem[] {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const inDegree = new Map<string, number>();
  const dependents = new Map<string, string[]>();

  for (const t of tasks) {
    inDegree.set(t.id, 0);
    dependents.set(t.id, []);
  }

  for (const t of tasks) {
    for (const dep of t.dependencies) {
      if (byId.has(dep.predecessorId)) {
        inDegree.set(t.id, (inDegree.get(t.id) ?? 0) + 1);
        dependents.get(dep.predecessorId)!.push(t.id);
      }
    }
  }

  const queue: string[] = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id);
  }

  const ordered: TaskItem[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    ordered.push(byId.get(id)!);
    for (const nextId of dependents.get(id) ?? []) {
      const nextDeg = (inDegree.get(nextId) ?? 1) - 1;
      inDegree.set(nextId, nextDeg);
      if (nextDeg === 0) queue.push(nextId);
    }
  }

  if (ordered.length !== tasks.length) {
    throw new Error("Обнаружена циклическая зависимость между задачами.");
  }

  return ordered;
}

export interface RecalculateResult {
  tasks: TaskItem[];
  warnings: WarningItem[];
  shiftedCount: number;
}

/**
 * Каскадный пересчёт сроков с учётом графа зависимостей,
 * производственного календаря, критических задач и упреждающих предупреждений.
 */
export function recalculateSchedule(
  rawTasks: TaskItem[],
  calendar: ProjectCalendar,
  referenceDateStr: string = toDateStr(new Date()),
  warningLeadDays = 5
): RecalculateResult {
  const sorted = topologicalSortTasks(rawTasks);
  const computedById = new Map<string, TaskItem>();
  const warnings: WarningItem[] = [];
  let shiftedCount = 0;

  for (const orig of sorted) {
    let candidateStart = nextWorkingDay(parseDateStr(orig.startDate), calendar);

    // Если есть несколько предшественников (N -> 1), берём самый поздний допустимый старт
    for (const dep of orig.dependencies) {
      const pred = computedById.get(dep.predecessorId);
      if (!pred) continue;

      const predEnd = parseDateStr(pred.endDate);
      const afterPred = nextWorkingDay(addDays(predEnd, 1), calendar);
      const withLag =
        dep.lagWorkdays && dep.lagWorkdays > 0
          ? parseDateStr(addWorkingDays(toDateStr(afterPred), dep.lagWorkdays, calendar))
          : afterPred;

      if (withLag > candidateStart) {
        candidateStart = withLag;
      }
    }

    const oldStartStr = orig.startDate;
    const newStartStr = toDateStr(candidateStart);
    const newEndStr = calculateEndDate(newStartStr, orig.durationWorkdays, calendar);

    const shifted = newStartStr !== oldStartStr || newEndStr !== orig.endDate;
    if (shifted) {
      shiftedCount++;
      warnings.push({
        taskId: orig.id,
        taskTitle: orig.title,
        level: orig.isCritical ? "critical" : "warning",
        code: "CASCADE_SHIFT",
        message: orig.isCritical
          ? `Критическая задача «${orig.title}» сдвинута по цепочке на ${newStartStr} – ${newEndStr}; её длительность (${orig.durationWorkdays} раб. дн.) не сжималась.`
          : `Задача «${orig.title}» сдвинута по зависимости на ${newStartStr} – ${newEndStr} (было ${oldStartStr} – ${orig.endDate}).`,
      });
    }

    // Проверка окон календаря (праздники, каникулы, сессии) внутри интервала задачи
    const hitExceptions = getExceptionsInRange(newStartStr, newEndStr, calendar);
    if (hitExceptions.length > 0 && orig.status !== "done") {
      const labels = hitExceptions.map((e) => `${e.label} (${e.date})`).join(", ");
      warnings.push({
        taskId: orig.id,
        taskTitle: orig.title,
        level: "warning",
        code: "CALENDAR_BLACKOUT",
        message: `В период задачи «${orig.title}» попадают нерабочие/особые окна календаря: ${labels}.`,
      });
    }

    // Проверка жёсткого дедлайна (например, сборник к открытию конференции)
    if (orig.hardDeadline && orig.status !== "done") {
      const deadlineDate = parseDateStr(orig.hardDeadline);
      const computedEndDate = parseDateStr(newEndStr);
      if (computedEndDate > deadlineDate) {
        const overdueDays = differenceInCalendarDays(computedEndDate, deadlineDate);
        warnings.push({
          taskId: orig.id,
          taskTitle: orig.title,
          level: "critical",
          code: "CRITICAL_CONFLICT",
          message: `Риск срыва жёсткого срока по задаче «${orig.title}»: расчётное окончание ${newEndStr} позже дедлайна ${orig.hardDeadline} на ${overdueDays} дн. (срок не сжимается).`,
        });
      }
    }

    // Упреждающее предупреждение ДО наступления срока
    if (orig.status !== "done") {
      const targetDateStr = orig.hardDeadline ?? newEndStr;
      const daysLeft = differenceInCalendarDays(
        parseDateStr(targetDateStr),
        parseDateStr(referenceDateStr)
      );
      if (daysLeft >= 0 && daysLeft <= warningLeadDays) {
        warnings.push({
          taskId: orig.id,
          taskTitle: orig.title,
          level: orig.isCritical || daysLeft <= 2 ? "critical" : "warning",
          code: "DEADLINE_APPROACHING",
          daysLeft,
          message:
            daysLeft === 0
              ? `Сегодня наступает срок по задаче «${orig.title}» (${targetDateStr}).`
              : `До срока по задаче «${orig.title}» (${targetDateStr}) осталось ${daysLeft} дн.`,
        });
      }
    }

    computedById.set(orig.id, {
      ...orig,
      startDate: newStartStr,
      endDate: newEndStr,
      updatedAt: new Date().toISOString(),
    });
  }

  // Возвращаем задачи в исходном порядке списка
  const finalTasks = rawTasks.map((t) => computedById.get(t.id) ?? t);
  return { tasks: finalTasks, warnings, shiftedCount };
}
