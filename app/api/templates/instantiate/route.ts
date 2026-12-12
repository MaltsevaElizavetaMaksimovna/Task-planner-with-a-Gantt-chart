import { NextRequest, NextResponse } from "next/server";
import { getCalendarForProject, instantiateTemplateIntoProject } from "@/lib/store";
import { recalculateSchedule } from "@/lib/scheduler";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const templateId = String(body.templateId ?? "");
    const projectName = String(body.projectName ?? "").trim();
    const startDate = String(body.startDate ?? "");
    const actorId = String(body.actorId ?? "fadeev");

    if (!templateId || !projectName || !startDate) {
      return NextResponse.json(
        { error: "Укажите templateId, projectName и startDate (YYYY-MM-DD)." },
        { status: 400 }
      );
    }

    const project = instantiateTemplateIntoProject({
      templateId,
      projectName,
      startDate,
      actorId,
    });
    const cal = getCalendarForProject(project);
    const calc = recalculateSchedule(project.tasks, cal);
    project.tasks = calc.tasks;

    return NextResponse.json(
      { project: { ...project, warnings: calc.warnings } },
      { status: 201 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ошибка разворачивания шаблона";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
