"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  History,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from "lucide-react";
import {
  CourseRule,
  DEPARTMENT_LABELS,
  getMeetingConfig,
  MEETING_TYPE_LIST,
  MeetingSession,
  MeetingType,
  STATUS_LABELS,
  StaffMember,
} from "@/types/mededu";
import { ConflictWarning } from "@/lib/scheduler";

interface ScheduleCalendarProps {
  year: number;
  month: number;
  sessions: MeetingSession[];
  staff: StaffMember[];
  rules: CourseRule[];
  conflicts: Record<string, ConflictWarning[]>;
  onMonthChange: (year: number, month: number) => void;
  onRefresh: () => Promise<void>;
}

export default function ScheduleCalendar({
  year,
  month,
  sessions,
  staff,
  rules,
  conflicts,
  onMonthChange,
  onRefresh,
}: ScheduleCalendarProps) {
  const [autoRunning, setAutoRunning] = useState(false);
  const [autoMessage, setAutoMessage] = useState("");
  const [swapMode, setSwapMode] = useState<null | "SWAP_HOSTS" | "SWAP_SLOTS">(null);
  const [swapSourceId, setSwapSourceId] = useState<string | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [deleteConfirmStep, setDeleteConfirmStep] = useState<0 | 1 | 2 | 3>(0);
  const [deletingMonth, setDeletingMonth] = useState(false);

  const courseConfigs = useMemo(() => {
    if (rules && rules.length > 0) {
      return rules.map((r) => getMeetingConfig(r.type, rules));
    }
    return MEETING_TYPE_LIST;
  }, [rules]);

  const handleConfirmDeleteMonth = async () => {
    if (deleteConfirmStep < 3) {
      setDeleteConfirmStep((s) => (s + 1) as 1 | 2 | 3);
      return;
    }
    setDeletingMonth(true);
    const res = await fetch(`/api/sessions?month=${monthPrefix}`, { method: "DELETE" });
    setDeletingMonth(false);
    setDeleteConfirmStep(0);
    if (res.ok) {
      const d = await res.json();
      await onRefresh();
      setAutoMessage(`已刪除 ${year} 年 ${month} 月全部課程（共 ${d.deletedCount} 場）。`);
    }
  };

  // #4 Single course type history-to-future timeline view
  const [selectedCourseType, setSelectedCourseType] = useState<MeetingType | null>(null);
  const [courseHistorySessions, setCourseHistorySessions] = useState<MeetingSession[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [newForm, setNewForm] = useState({
    type: "GRAND_ROUND" as MeetingType,
    department: "ALL" as MeetingSession["department"],
    title: "Grandround會議",
    date: `${year}-${String(month).padStart(2, "0")}-15`,
    startTime: "14:00",
    endTime: "15:00",
    location: "國際會議廳",
    hostId: "",
    hostName: "",
    lectureTopic: "",
    speakerAffiliation: "",
  });

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

  const openCourseHistory = async (type: MeetingType) => {
    setSelectedCourseType(type);
    setLoadingHistory(true);
    const res = await fetch(`/api/sessions?type=${encodeURIComponent(type)}`);
    if (res.ok) {
      const d = await res.json();
      setCourseHistorySessions(d.sessions || []);
    }
    setLoadingHistory(false);
  };

  const openAddModalForDate = (dateStr: string, defaultType?: MeetingType) => {
    const t = defaultType || selectedCourseType || "CASE_INTERNAL";
    const rule = rules.find((r) => r.type === t);
    const cfg = getMeetingConfig(t);
    setNewForm({
      type: t,
      department: rule?.department || "ALL",
      title: rule?.name || cfg.label,
      date: dateStr,
      startTime: rule?.defaultStartTime || cfg.defaultStartTime,
      endTime: rule?.defaultEndTime || cfg.defaultEndTime,
      location: rule?.defaultLocation || cfg.defaultLocation,
      hostId: "",
      hostName: "",
      lectureTopic: "",
      speakerAffiliation: "",
    });
    setShowAddModal(true);
  };

  const handleDeleteSession = async (s: MeetingSession, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(`確定要刪除 ${s.date}「${s.title}」（主持：${s.hostName}）嗎？`)) return;
    const res = await fetch(`/api/sessions/${s.id}`, { method: "DELETE" });
    if (res.ok) {
      await onRefresh();
      if (selectedCourseType) {
        await openCourseHistory(selectedCourseType);
      }
    }
  };

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const startDow = firstDay.getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells: { date: string | null; day: number | null }[] = [];
    for (let i = 0; i < startDow; i++) cells.push({ date: null, day: null });
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        date: `${monthPrefix}-${String(d).padStart(2, "0")}`,
        day: d,
      });
    }
    return cells;
  }, [year, month, monthPrefix]);

  const sessionsByDate = useMemo(() => {
    const map: Record<string, MeetingSession[]> = {};
    for (const s of sessions) {
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    }
    return map;
  }, [sessions]);

  const prevMonth = () => {
    if (month === 1) onMonthChange(year - 1, 12);
    else onMonthChange(year, month - 1);
  };
  const nextMonth = () => {
    if (month === 12) onMonthChange(year + 1, 1);
    else onMonthChange(year, month + 1);
  };

  const handleAutoSchedule = async () => {
    if (
      !confirm(
        `確定要依「課程規則庫 (18類)」與「醫師喜好」執行 ${year} 年 ${month} 月自動排課嗎？\n（已鎖定 🔒 的場次將會保留）`
      )
    ) {
      return;
    }
    setAutoRunning(true);
    setAutoMessage("");
    try {
      const res = await fetch("/api/schedule/auto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ year, month }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "自動排課失敗");
      await onRefresh();
      const warnText =
        data.warnings?.length > 0 ? `（提示：${data.warnings.slice(0, 2).join("；")}）` : "";
      setAutoMessage(
        `自動排課完成！共產生 ${data.createdCount} 場課程，保留 ${data.preservedLocked} 場已鎖定課程。${warnText}`
      );
    } catch (e: any) {
      setAutoMessage(`錯誤：${e.message}`);
    } finally {
      setAutoRunning(false);
    }
  };

  const handleDropOnDate = async (targetDate: string) => {
    if (!draggingId) return;
    const id = draggingId;
    setDraggingId(null);
    await fetch("/api/sessions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "MOVE_DATE", sourceId: id, newDate: targetDate }),
    });
    await onRefresh();
  };

  const handleSessionClickInSwap = async (sessionId: string) => {
    if (!swapMode) return;
    if (!swapSourceId) {
      setSwapSourceId(sessionId);
      return;
    }
    if (swapSourceId === sessionId) {
      setSwapSourceId(null);
      return;
    }
    await fetch("/api/sessions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: swapMode,
        sourceId: swapSourceId,
        targetId: sessionId,
      }),
    });
    setSwapSourceId(null);
    setSwapMode(null);
    await onRefresh();
  };

  const toggleLock = async (s: MeetingSession, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await fetch(`/api/sessions/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _mode: "ADMIN_EDIT", locked: !s.locked }),
    });
    await onRefresh();
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenHost = staff.find((st) => st.id === newForm.hostId);
    const res = await fetch("/api/sessions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newForm,
        hostId: chosenHost ? chosenHost.id : null,
        hostName: chosenHost ? chosenHost.name : newForm.hostName || "教研部指定講者",
        locked: true,
      }),
    });
    if (res.ok) {
      setShowAddModal(false);
      await onRefresh();
      if (selectedCourseType) {
        await openCourseHistory(selectedCourseType);
      }
    }
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevMonth}
            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-2 px-2 text-lg font-bold text-slate-800">
            <CalendarIcon className="h-5 w-5 text-sky-600" />
            {year} 年 {month} 月 課程排班表
          </div>
          <button
            type="button"
            onClick={nextMonth}
            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleAutoSchedule}
            disabled={autoRunning}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {autoRunning ? "排課計算中..." : "一鍵自動排課"}
          </button>

          <button
            type="button"
            onClick={() => openAddModalForDate(`${monthPrefix}-15`)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-4 w-4" />
            手動新增場次
          </button>

          <button
            type="button"
            onClick={() => {
              setSwapSourceId(null);
              setSwapMode(swapMode === "SWAP_HOSTS" ? null : "SWAP_HOSTS");
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium ${
              swapMode === "SWAP_HOSTS"
                ? "border-amber-500 bg-amber-50 text-amber-800"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <ArrowLeftRight className="h-4 w-4" />
            對調主持醫師
          </button>

          <a
            href={`/api/export?format=xlsx&month=${monthPrefix}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
          >
            <Download className="h-4 w-4" />
            匯出本月 Excel
          </a>

          <button
            type="button"
            onClick={() => setDeleteConfirmStep(1)}
            disabled={sessions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
          >
            <Trash2 className="h-4 w-4" />
            一鍵刪除本月課程
          </button>
        </div>
      </div>

      {/* #4 Clickable 18 Course Filter Bar (Click any course -> show past-to-future table!) */}
      <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
        <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
          <span className="font-semibold text-slate-700">
            <History className="mr-1 inline h-3.5 w-3.5 text-sky-600" />
            點選下方任一課程，即可只顯示「該課程歷年～未來完整排課總表」：
          </span>
          {selectedCourseType && (
            <button
              type="button"
              onClick={() => setSelectedCourseType(null)}
              className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1 text-xs font-bold text-white hover:bg-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              返回全院月曆畫面
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {courseConfigs.map((m) => {
            const active = selectedCourseType === m.type;
            return (
              <button
                key={m.type}
                type="button"
                onClick={() =>
                  active ? setSelectedCourseType(null) : openCourseHistory(m.type)
                }
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                    : `${m.colorBg} ${m.colorText} ${m.colorBorder} hover:opacity-80`
                }`}
              >
                {m.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {autoMessage && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-medium text-sky-900">
          {autoMessage}
        </div>
      )}

      {/* #4 SINGLE COURSE PAST-TO-FUTURE TABLE */}
      {selectedCourseType ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {getMeetingConfig(selectedCourseType, rules).label} — 歷年到未來完整排課總表
              </h3>
              <p className="text-xs text-slate-500">
                共 {courseHistorySessions.length} 場紀錄（按日期由過去到未來排列）
              </p>
            </div>
            <button
              type="button"
              onClick={() => openAddModalForDate(`${monthPrefix}-15`, selectedCourseType)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700"
            >
              <Plus className="h-4 w-4" />
              新增一場「{getMeetingConfig(selectedCourseType).shortLabel}」
            </button>
          </div>

          {loadingHistory ? (
            <div className="py-10 text-center text-sm text-slate-400">載入歷年排課資料中...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="p-2.5">日期／時段</th>
                    <th className="p-2.5">地點</th>
                    <th className="p-2.5">主持醫師／講者</th>
                    <th className="p-2.5">報告／專師</th>
                    <th className="p-2.5">個案／期刊／講題</th>
                    <th className="p-2.5">狀態</th>
                    <th className="p-2.5">簽到</th>
                    <th className="p-2.5 text-right">操作</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {courseHistorySessions.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap p-2.5 text-xs font-semibold">
                        {s.date} {s.startTime}-{s.endTime}
                      </td>
                      <td className="p-2.5 text-xs text-slate-600">{s.location}</td>
                      <td className="p-2.5 text-xs font-bold text-slate-800">{s.hostName}</td>
                      <td className="p-2.5 text-xs text-slate-600">{s.presenterName || "-"}</td>
                      <td className="max-w-[240px] truncate p-2.5 text-xs text-slate-600">
                        {s.patientChartNo
                          ? `${s.patientChartNo} (${s.patientBedNo}) ${s.patientDiagnosis}`
                          : s.journalTitle || s.lectureTopic || "-"}
                      </td>
                      <td className="p-2.5">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            STATUS_LABELS[s.status].color
                          }`}
                        >
                          {STATUS_LABELS[s.status].label}
                        </span>
                      </td>
                      <td className="p-2.5 text-xs">{s.attendances.length} 人</td>
                      <td className="whitespace-nowrap p-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            href={`/sessions/${s.id}`}
                            className="rounded bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                          >
                            進入管理
                          </Link>
                          <button
                            type="button"
                            onClick={(e) => handleDeleteSession(s, e)}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            title="刪除此場課程"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {courseHistorySessions.length === 0 && (
                    <tr>
                      <td colSpan={8} className="py-10 text-center text-sm text-slate-400">
                        此課程目前尚無任何排課紀錄，可點擊右上角手動新增或執行自動排課。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <>
          {swapMode && (
            <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900">
              <span>
                <strong>對調模式已開啟：</strong>
                {swapSourceId
                  ? "已選取第 1 場課程，請點擊第 2 場課程完成主持醫師對調！"
                  : "請依序點擊兩場課程卡片以對調主持醫師。"}
              </span>
              <button
                type="button"
                onClick={() => {
                  setSwapMode(null);
                  setSwapSourceId(null);
                }}
                className="rounded bg-amber-200/70 px-2.5 py-1 text-xs font-semibold"
              >
                取消對調
              </button>
            </div>
          )}

          {/* Monthly Calendar Grid with Per-Day + Button & Per-Card Delete Button (#3) */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="grid min-w-[840px] grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-bold text-slate-600">
              {["週日", "週一", "週二", "週三", "週四", "週五", "週六"].map((w) => (
                <div key={w} className="py-2.5">
                  {w}
                </div>
              ))}
            </div>

            <div className="grid min-w-[840px] grid-cols-7 divide-x divide-y divide-slate-100">
              {calendarCells.map((cell, idx) => {
                const daySessions = cell.date ? sessionsByDate[cell.date] || [] : [];
                return (
                  <div
                    key={idx}
                    onDragOver={(e) => {
                      if (cell.date) e.preventDefault();
                    }}
                    onDrop={() => {
                      if (cell.date) handleDropOnDate(cell.date);
                    }}
                    className={`group/day min-h-[130px] p-1.5 transition-colors ${
                      cell.date ? "bg-white hover:bg-slate-50/60" : "bg-slate-50/60"
                    }`}
                  >
                    {cell.day && cell.date && (
                      <div className="mb-1 flex items-center justify-between px-1">
                        <span className="text-xs font-semibold text-slate-500">
                          {cell.day}
                        </span>
                        <button
                          type="button"
                          onClick={() => openAddModalForDate(cell.date!)}
                          title={`於 ${cell.date} 手動加課`}
                          className="inline-flex items-center gap-0.5 rounded px-1 py-0.5 text-[10px] font-semibold text-sky-600 opacity-50 hover:bg-sky-50 group-hover/day:opacity-100"
                        >
                          <Plus className="h-3 w-3" />
                          加課
                        </button>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      {daySessions.map((s) => {
                        const cfg = getMeetingConfig(s.type, rules);
                        const warns = conflicts[s.id] || [];
                        const isSelectedSwap = swapSourceId === s.id;
                        const cardInner = (
                          <div
                            draggable={!swapMode}
                            onDragStart={() => setDraggingId(s.id)}
                            onClick={(e) => {
                              if (swapMode) {
                                e.preventDefault();
                                handleSessionClickInSwap(s.id);
                              }
                            }}
                            className={`group rounded-lg border p-1.5 text-left text-xs transition ${
                              cfg.colorBg
                            } ${cfg.colorBorder} ${
                              isSelectedSwap ? "ring-2 ring-amber-500" : "hover:shadow-sm"
                            } ${swapMode ? "cursor-pointer" : "cursor-grab"}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className={`font-bold leading-tight ${cfg.colorText}`}>
                                {s.title}
                              </span>
                              <div className="flex shrink-0 items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={(e) => toggleLock(s, e)}
                                  title={s.locked ? "已鎖定" : "未鎖定"}
                                  className="rounded p-0.5 text-slate-400 hover:text-slate-700"
                                >
                                  {s.locked ? (
                                    <Lock className="h-3 w-3 text-slate-600" />
                                  ) : (
                                    <Unlock className="h-3 w-3 opacity-40 group-hover:opacity-100" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => handleDeleteSession(s, e)}
                                  title="刪除此課程"
                                  className="rounded p-0.5 text-slate-400 opacity-60 hover:bg-rose-100 hover:text-rose-600 group-hover:opacity-100"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-600">
                              {s.startTime} · 主持: <strong>{s.hostName}</strong>
                            </div>
                            {s.presenterName && (
                              <div className="text-[10px] text-slate-500">
                                報告/專師: {s.presenterName}
                              </div>
                            )}
                            <div className="mt-1 flex items-center justify-between gap-1">
                              <span
                                className={`rounded px-1 py-0.5 text-[10px] font-medium ${
                                  STATUS_LABELS[s.status].color
                                }`}
                              >
                                {STATUS_LABELS[s.status].label}
                              </span>
                              <span className="text-[10px] text-slate-500">
                                簽到 {s.attendances.length}
                              </span>
                            </div>
                            {warns.length > 0 && (
                              <div
                                className="mt-1 flex items-center gap-1 rounded bg-rose-100 px-1 py-0.5 text-[10px] font-medium text-rose-800"
                                title={warns.map((w) => w.message).join("\n")}
                              >
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                                <span className="truncate">{warns[0].message}</span>
                              </div>
                            )}
                          </div>
                        );

                        return swapMode ? (
                          <div key={s.id}>{cardInner}</div>
                        ) : (
                          <Link key={s.id} href={`/sessions/${s.id}`} className="block">
                            {cardInner}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Manual Add Session Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <form
            onSubmit={handleCreateManual}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-800">手動新增會議場次</h3>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">
                    課程類別（共 {courseConfigs.length} 種）
                  </label>
                  <select
                    value={newForm.type}
                    onChange={(e) => {
                      const t = e.target.value as MeetingType;
                      const rule = rules.find((r) => r.type === t);
                      const cfg = getMeetingConfig(t, rules);
                      setNewForm((f) => ({
                        ...f,
                        type: t,
                        title: rule?.name || cfg.label,
                        startTime: rule?.defaultStartTime || cfg.defaultStartTime,
                        endTime: rule?.defaultEndTime || cfg.defaultEndTime,
                        location: rule?.defaultLocation || cfg.defaultLocation,
                        department: rule?.department || "ALL",
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {courseConfigs.map((m) => (
                      <option key={m.type} value={m.type}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-medium text-slate-700">科別</label>
                  <select
                    value={newForm.department}
                    onChange={(e) =>
                      setNewForm((f) => ({
                        ...f,
                        department: e.target.value as MeetingSession["department"],
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    {Object.entries(DEPARTMENT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-slate-700">場次名稱</label>
                <input
                  required
                  value={newForm.title}
                  onChange={(e) => setNewForm((f) => ({ ...f, title: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">日期</label>
                  <input
                    type="date"
                    required
                    value={newForm.date}
                    onChange={(e) => setNewForm((f) => ({ ...f, date: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">開始</label>
                  <input
                    type="time"
                    value={newForm.startTime}
                    onChange={(e) => setNewForm((f) => ({ ...f, startTime: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">結束</label>
                  <input
                    type="time"
                    value={newForm.endTime}
                    onChange={(e) => setNewForm((f) => ({ ...f, endTime: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-medium text-slate-700">會議地點</label>
                  <input
                    value={newForm.location}
                    onChange={(e) => setNewForm((f) => ({ ...f, location: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-slate-700">院內主持醫師（手動不限喜好）</label>
                  <select
                    value={newForm.hostId}
                    onChange={(e) => setNewForm((f) => ({ ...f, hostId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">（院外講師／手動輸入）</option>
                    {staff
                      .filter((s) => s.role === "VP" || s.role === "CHIEF" || s.role === "VS")
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.subspecialty || DEPARTMENT_LABELS[s.department]})
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {!newForm.hostId && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">演講者／主持人姓名</label>
                    <input
                      value={newForm.hostName}
                      onChange={(e) => setNewForm((f) => ({ ...f, hostName: e.target.value }))}
                      placeholder="例如：謝為忠 副院長"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">演講主題（選填）</label>
                    <input
                      value={newForm.lectureTopic}
                      onChange={(e) => setNewForm((f) => ({ ...f, lectureTopic: e.target.value }))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
              >
                建立並鎖定場次
              </button>
            </div>
          </form>
        </div>
      )}
      {/* 3-Step Red Warning Modal: Delete Entire Month Sessions */}
      {deleteConfirmStep > 0 && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-2xl border-2 border-rose-500 bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <span className="rounded-full bg-rose-100 px-3 py-0.5 text-xs font-extrabold text-rose-700">
                防誤刪安全確認：第 {deleteConfirmStep} / 3 次
              </span>
              <div className="flex gap-1">
                {[1, 2, 3].map((step) => (
                  <span
                    key={step}
                    className={`h-2 w-6 rounded-full ${
                      step <= deleteConfirmStep ? "bg-rose-600" : "bg-rose-100"
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <AlertTriangle className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-rose-700">
                  {deleteConfirmStep === 1 && "確定刪除整月份的課程嗎？"}
                  {deleteConfirmStep === 2 && "第二次警告：刪除後完全無法復原！"}
                  {deleteConfirmStep === 3 && "最終確認（3/3）：立即清空整月課程？"}
                </h3>
                <p className="mt-1.5 text-sm text-slate-700">
                  {deleteConfirmStep === 1 && (
                    <>
                      您即將刪除 <strong>{year} 年 {month} 月</strong> 的全部{" "}
                      <strong className="text-rose-700">{sessions.length} 場</strong> 課程，為預防誤按，需連續確認 3 次才會執行。
                    </>
                  )}
                  {deleteConfirmStep === 2 && (
                    <>
                      包含已鎖定場次、現場簽到名單、學員 Discussion 與醫師批改紀錄都將一併從雲端資料庫永久移除，請再次確認是否真的要刪除{" "}
                      <strong>{year} 年 {month} 月</strong>！
                    </>
                  )}
                  {deleteConfirmStep === 3 && (
                    <>
                      這是最後一次確認！按下紅色「確定」鍵後，將立即永久刪除{" "}
                      <strong>{year} 年 {month} 月</strong> 全部{" "}
                      <strong className="text-rose-700">{sessions.length} 場</strong> 課程。
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2.5 border-t border-rose-100 pt-4">
              <button
                type="button"
                onClick={() => setDeleteConfirmStep(0)}
                disabled={deletingMonth}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteMonth}
                disabled={deletingMonth}
                className="rounded-lg bg-rose-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-rose-700 disabled:opacity-50"
              >
                {deletingMonth
                  ? "刪除中..."
                  : deleteConfirmStep === 1
                  ? "確定（1/3）"
                  : deleteConfirmStep === 2
                  ? "確定（2/3）"
                  : "最終確定刪除（3/3）"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
