import { NextRequest, NextResponse } from "next/server";
import { getCalendarForProject, updateTaskStatusWithPermissions } from "@/lib/store";
import { recalculateSchedule } from "@/lib/scheduler";
import { TaskStatus } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ projectId: string; taskId: string }> }
) {
  try {
    const { projectId, taskId } = await context.params;
    const body = await req.json();
    const nextStatus = body.status as TaskStatus;
    const actorId = String(body.actorId ?? "petrov");

    if (!["planned", "in_progress", "pending_review", "done"].includes(nextStatus)) {
      return NextResponse.json({ error: "Некорректный статус задачи." }, { status: 400 });
    }

    const { project } = updateTaskStatusWithPermissions({
      projectId,
      taskId,
      nextStatus,
      actorId,
    });

    const cal = getCalendarForProject(project);
    const calc = recalculateSchedule(project.tasks, cal);
    project.tasks = calc.tasks;

    return NextResponse.json({
      project: { ...project, warnings: calc.warnings },
    });
  } catch (err) {
    const e = err as Error & { statusCode?: number };
    return NextResponse.json({ error: e.message }, { status: e.statusCode ?? 400 });
  }
}
