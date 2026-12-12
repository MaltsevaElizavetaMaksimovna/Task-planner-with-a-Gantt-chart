import { NextRequest, NextResponse } from "next/server";
import { getCalendarForProject, getProjectOrThrow, USERS } from "@/lib/store";
import { calculateEndDate, recalculateSchedule } from "@/lib/scheduler";
import { TaskItem } from "@/lib/types";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const body = await req.json();
    const project = getProjectOrThrow(projectId);
    const cal = getCalendarForProject(project);

    const title = String(body.title ?? "").trim();
    const durationWorkdays = Number(body.durationWorkdays);
    const startDate = String(body.startDate ?? "");
    const actorId = String(body.actorId ?? "ivanov");

    if (!title || !startDate || Number.isNaN(durationWorkdays) || durationWorkdays < 0) {
      return NextResponse.json(
        { error: "Укажите название, дату начала и длительность (рабочих дней >= 0)." },
        { status: 400 }
      );
    }

    const depIds: string[] = Array.isArray(body.dependencyIds)
      ? body.dependencyIds.filter(Boolean)
      : body.dependsOn
        ? [String(body.dependsOn)]
        : [];

    const newTask: TaskItem = {
      id: `t-${crypto.randomUUID().slice(0, 8)}`,
      projectId: project.id,
      title,
      track: body.track ? String(body.track) : undefined,
      durationWorkdays,
      startDate,
      endDate: calculateEndDate(startDate, durationWorkdays, cal),
      isCritical: Boolean(body.isCritical),
      hardDeadline: body.hardDeadline ? String(body.hardDeadline) : undefined,
      dependencies: depIds.map((predecessorId) => ({ predecessorId })),
      creatorId: actorId,
      assigneeId: body.assigneeId ? String(body.assigneeId) : "ivanov",
      status: "planned",
      updatedAt: new Date().toISOString(),
    };

    const nextTasks = [...project.tasks, newTask];
    const calc = recalculateSchedule(nextTasks, cal);
    project.tasks = calc.tasks;

    const actorName = USERS[actorId]?.name ?? actorId;
    project.auditLog.unshift({
      id: crypto.randomUUID(),
      projectId: project.id,
      timestamp: new Date().toISOString(),
      actorId,
      actorName,
      action: "CREATE_TASK",
      details: `Добавлена задача «${newTask.title}» (${newTask.durationWorkdays} раб. дн., старт ${newTask.startDate})${newTask.isCritical ? " [КРИТИЧЕСКАЯ]" : ""}.`,
    });

    return NextResponse.json(
      {
        project: { ...project, warnings: calc.warnings },
        task: newTask,
      },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ошибка при создании задачи";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await context.params;
    const body = await req.json();
    const project = getProjectOrThrow(projectId);
    const cal = getCalendarForProject(project);
    const actorId = String(body.actorId ?? "fadeev");

    // Поддержка обновления конкретной задачи (например, сдвига старта или флага isCritical)
    if (body.taskId) {
      project.tasks = project.tasks.map((t) => {
        if (t.id !== body.taskId) return t;
        const nextStart = body.startDate ? String(body.startDate) : t.startDate;
        const nextDur =
          typeof body.durationWorkdays === "number" ? body.durationWorkdays : t.durationWorkdays;
        return {
          ...t,
          startDate: nextStart,
          durationWorkdays: nextDur,
          endDate: calculateEndDate(nextStart, nextDur, cal),
          isCritical: typeof body.isCritical === "boolean" ? body.isCritical : t.isCritical,
          hardDeadline:
            body.hardDeadline !== undefined ? body.hardDeadline || undefined : t.hardDeadline,
          dependencies: Array.isArray(body.dependencyIds)
            ? body.dependencyIds.map((predecessorId: string) => ({ predecessorId }))
            : t.dependencies,
        };
      });
    }

    const calc = recalculateSchedule(project.tasks, cal);
    project.tasks = calc.tasks;

    const actorName = USERS[actorId]?.name ?? actorId;
    project.auditLog.unshift({
      id: crypto.randomUUID(),
      projectId: project.id,
      timestamp: new Date().toISOString(),
      actorId,
      actorName,
      action: "RECALCULATE",
      details: `Выполнен пересчёт графика. Сдвинуто задач: ${calc.shiftedCount}, предупреждений: ${calc.warnings.length}.`,
    });

    return NextResponse.json({
      project: { ...project, warnings: calc.warnings },
      warnings: calc.warnings,
      shiftedCount: calc.shiftedCount,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ошибка пересчёта";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
