import { NextRequest, NextResponse } from "next/server";
import { CALENDARS, getStore, TEMPLATES, USERS } from "@/lib/store";
import { recalculateSchedule } from "@/lib/scheduler";

export async function GET(req: NextRequest) {
  const assigneeId = req.nextUrl.searchParams.get("assigneeId");
  const store = getStore();

  const projects = Object.values(store).map((proj) => {
    const cal = CALENDARS[proj.calendarId] ?? CALENDARS.conference_cal;
    const calc = recalculateSchedule(proj.tasks, cal);
    return {
      ...proj,
      tasks: calc.tasks,
      warnings: calc.warnings,
    };
  });

  // Экран «Что назначено мне» по всем проектам сразу
  const myTasks = assigneeId
    ? projects.flatMap((p) =>
        p.tasks
          .filter((t) => t.assigneeId === assigneeId)
          .map((t) => ({
            ...t,
            projectName: p.name,
            projectId: p.id,
          }))
      )
    : [];

  return NextResponse.json({
    projects,
    myTasks,
    users: Object.values(USERS),
    calendars: Object.values(CALENDARS),
    templates: TEMPLATES,
  });
}
