"use client";

import { useState } from "react";
import { Gantt, Task as GanttTask, ViewMode } from "gantt-task-react";
import "gantt-task-react/dist/index.css";
import { addDays, isWeekend, format } from "date-fns"; 
import { ru } from "date-fns/locale";
import { LayoutDashboard, User, CheckCircle2, AlertCircle, CalendarDays, Clock, Play, Plus } from "lucide-react";

type Task = {
  id: string;
  title: string;
  duration: number;
  startDate: string;
  dependsOn: string | null;
  endDate: string;
  assignee: string;
  status: string;
};

const addWorkdays = (startDate: Date, days: number) => {
  let currentDate = new Date(startDate);
  let addedDays = 0;
  while (addedDays < days) {
    currentDate = addDays(currentDate, 1);
    if (!isWeekend(currentDate)) addedDays++;
  }
  return currentDate;
};

export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [duration, setDuration] = useState("");
  const [startDate, setStartDate] = useState("");
  const [dependsOn, setDependsOn] = useState("");
  const [assignee, setAssignee] = useState("Иванов");
  
  const [warning, setWarning] = useState<string | null>(null);
  const [currentTab, setCurrentTab] = useState("all");

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !duration || !startDate) return;

    const start = new Date(startDate);
    const end = addWorkdays(start, Number(duration));
    
    const newTask: Task = {
      id: crypto.randomUUID(),
      title,
      duration: Number(duration),
      startDate,
      dependsOn: dependsOn || null,
      endDate: format(end, 'yyyy-MM-dd'),
      assignee,
      status: "В работе"
    };

    setTasks([...tasks, newTask]);
    setTitle(""); setDuration(""); setStartDate(""); setDependsOn("");
    setWarning(null);
  };

  const recalculate = () => {
    let updatedTasks = [...tasks];
    let hasChanged = false;
    let cascadeWarning = "";

    for (let i = 0; i < updatedTasks.length; i++) {
      for (let j = 0; j < updatedTasks.length; j++) {
        const task = updatedTasks[j];
        if (!task.dependsOn) continue;
        const parent = updatedTasks.find(t => t.id === task.dependsOn);
        if (!parent) continue;

        if (new Date(task.startDate) < new Date(parent.endDate)) {
          hasChanged = true;
          const newStart = new Date(parent.endDate);
          const realStart = addDays(newStart, 1); 
          const newEnd = addWorkdays(realStart, task.duration);

          cascadeWarning = `Сдвиг задачи «${parent.title}» сдвинул задачу «${task.title}» на ${format(realStart, 'd MMMM', { locale: ru })}.`;

          updatedTasks[j] = {
            ...task,
            startDate: format(realStart, 'yyyy-MM-dd'),
            endDate: format(newEnd, 'yyyy-MM-dd'),
          };
        }
      }
    }

    setTasks(updatedTasks);
    setWarning(hasChanged ? cascadeWarning : "Все сроки в порядке, сдвигов нет.");
  };

  const markAsDone = (id: string) => {
    setTasks(tasks.map(t => t.id === id ? { ...t, status: "Выполнено" } : t));
  };

  const filteredTasks = currentTab === "all" 
    ? tasks 
    : tasks.filter(t => t.assignee === currentTab);

  const ganttTasks: GanttTask[] = filteredTasks.map(t => {
    const parentIndex = filteredTasks.findIndex(x => x.id === t.dependsOn);
    const dependencies = parentIndex !== -1 ? [filteredTasks[parentIndex].id] : [];

    return {
      id: t.id,
      name: t.title,
      start: new Date(t.startDate),
      end: new Date(t.endDate),
      dependencies: dependencies,
      type: "task",
      progress: t.status === "Выполнено" ? 100 : 0,
      isDisabled: true,
      styles: { 
        progressColor: t.status === "Выполнено" ? "#94a3b8" : "#10b981", 
        backgroundColor: t.status === "Выполнено" ? "#e2e8f0" : "#a7f3d0" 
      }
    };
  });

  return (
    <div className="flex h-screen bg-slate-50 text-slate-800 font-sans">
      
      {/* БОКОВАЯ ПАНЕЛЬ */}
      <aside className="w-64 bg-white border-r border-slate-200 flex flex-col shadow-sm z-10">
        <div className="p-6 border-b border-slate-100 flex items-center gap-3">
          <div className="bg-emerald-500 p-2 rounded-lg text-white">
            <CalendarDays size={24} />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Gantt Planner</h1>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          <button onClick={() => setCurrentTab("all")} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${currentTab === "all" ? "bg-emerald-50 text-emerald-700 font-semibold" : "text-slate-600 hover:bg-slate-100"}`}>
            <LayoutDashboard size={20} /> Все задачи
          </button>
          <button onClick={() => setCurrentTab("Иванов")} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${currentTab === "Иванов" ? "bg-emerald-50 text-emerald-700 font-semibold" : "text-slate-600 hover:bg-slate-100"}`}>
            <User size={20} /> Мои задачи (Иванов)
          </button>
          <button onClick={() => setCurrentTab("Петров")} className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-colors ${currentTab === "Петров" ? "bg-emerald-50 text-emerald-700 font-semibold" : "text-slate-600 hover:bg-slate-100"}`}>
            <User size={20} /> Мои задачи (Петров)
          </button>
        </nav>
      </aside>

      {/* ОСНОВНОЙ КОНТЕНТ */}
      <main className="flex-1 overflow-y-auto p-8">
        <div className="max-w-6xl mx-auto space-y-6">
          
          <header className="flex justify-between items-end mb-8">
            <div>
              <h2 className="text-3xl font-bold text-slate-900 tracking-tight">Управление проектом</h2>
              <p className="text-slate-500 mt-1">Диаграмма Ганта и контроль зависимостей</p>
            </div>
            <button onClick={recalculate} className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl font-medium shadow-sm flex items-center gap-2 transition-all">
              <Play size={18} /> Пересчитать сроки
            </button>
          </header>

          {/* ПРЕДУПРЕЖДЕНИЕ */}
          {warning && (
            <div className={`p-4 rounded-xl flex items-start gap-3 border ${warning.includes("Сдвиг") ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-emerald-50 border-emerald-200 text-emerald-800"}`}>
              {warning.includes("Сдвиг") ? <AlertCircle size={24} className="shrink-0 mt-0.5" /> : <CheckCircle2 size={24} className="shrink-0 mt-0.5" />}
              <div>
                <h3 className="font-semibold">{warning.includes("Сдвиг") ? "Обнаружен каскадный сдвиг" : "Успех"}</h3>
                <p className="text-sm mt-1">{warning}</p>
              </div>
            </div>
          )}

          {/* ФОРМА ДОБАВЛЕНИЯ */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
            <h3 className="text-lg font-semibold mb-4 flex items-center gap-2"><Plus size={20} className="text-emerald-500"/> Добавить новую задачу</h3>
            <form onSubmit={handleAddTask} className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700 mb-1">Название</label>
                <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="Например: Верстка сборника" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Раб. дней</label>
                <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none" placeholder="5" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Начало</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Исполнитель</label>
                <select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none">
                  <option value="Иванов">Иванов</option>
                  <option value="Петров">Петров</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Зависит от</label>
                <select value={dependsOn} onChange={(e) => setDependsOn(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-emerald-500 outline-none text-sm">
                  <option value="">Нет</option>
                  {tasks.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
                </select>
              </div>
              <div className="md:col-span-6 flex justify-end mt-2">
                <button type="submit" className="bg-slate-900 hover:bg-slate-800 text-white px-6 py-2 rounded-lg font-medium transition-colors">
                  Создать задачу
                </button>
              </div>
            </form>
          </div>

          {/* ДИАГРАММА */}
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <h3 className="text-lg font-semibold mb-4">Диаграмма Ганта</h3>
            {filteredTasks.length === 0 ? (
              <div className="text-center py-12 text-slate-400">Нет задач для отображения</div>
            ) : (
              <div className="border border-slate-100 rounded-xl overflow-x-auto">
                <Gantt tasks={ganttTasks} viewMode={ViewMode.Day} locale="ru" />
              </div>
            )}
          </div>

          {/* СПИСОК ЗАДАЧ */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden mb-8">
            <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <h3 className="font-semibold text-slate-800">Список задач</h3>
            </div>
            <ul className="divide-y divide-slate-100">
              {filteredTasks.map(task => (
                <li key={task.id} className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 transition-colors">
                  <div>
                    <p className={`font-medium text-lg ${task.status === 'Выполнено' ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                      {task.title}
                    </p>
                    <div className="flex items-center gap-4 mt-1 text-sm text-slate-500">
                      <span className="flex items-center gap-1"><User size={14}/> {task.assignee}</span>
                      <span className="flex items-center gap-1"><Clock size={14}/> {task.duration} дн.</span>
                      <span className="flex items-center gap-1"><CalendarDays size={14}/> {task.startDate}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${task.status === 'Выполнено' ? 'bg-slate-100 text-slate-500' : 'bg-blue-50 text-blue-700'}`}>
                      {task.status}
                    </span>
                    {task.status !== "Выполнено" && currentTab === "all" && (
                      <button onClick={() => markAsDone(task.id)} className="flex items-center gap-1 bg-white border border-slate-200 text-slate-700 text-sm px-3 py-1.5 rounded-lg hover:bg-slate-50 transition-colors shadow-sm">
                        <CheckCircle2 size={16} className="text-emerald-500"/> Завершить
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>

        </div>
      </main>
    </div>
  );
}