"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  Lock,
  Plus,
  Sparkles,
  Unlock,
  X,
} from "lucide-react";
import {
  DEPARTMENT_LABELS,
  MEETING_TYPE_LIST,
  MEETING_TYPES,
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
  conflicts: Record<string, ConflictWarning[]>;
  onMonthChange: (year: number, month: number) => void;
  onRefresh: () => Promise<void>;
}

export default function ScheduleCalendar({
  year,
  month,
  sessions,
  staff,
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

  const [newForm, setNewForm] = useState({
    type: "GRAND_ROUND" as MeetingType,
    department: "ALL" as MeetingSession["department"],
    title: "Grand Round Meeting",
    date: `${year}-${String(month).padStart(2, "0")}-15`,
    startTime: "12:30",
    endTime: "13:30",
    location: "國際會議廳",
    hostId: "",
    hostName: "",
    lectureTopic: "",
    speakerAffiliation: "",
  });

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

  const calendarCells = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const startDow = firstDay.getDay(); // 0=Sun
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
        `確定要執行 ${year} 年 ${month} 月「一鍵自動排課」嗎？\n（已鎖定 🔒 的場次將會保留，未鎖定的場次會依規則與醫師喜好重新最佳化）`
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
            onClick={() => setShowAddModal(true)}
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
        </div>
      </div>

      {/* Legend & Hint */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-600">
        <div className="flex flex-wrap items-center gap-2">
          {MEETING_TYPE_LIST.map((m) => (
            <span
              key={m.type}
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-medium ${m.colorBg} ${m.colorText} ${m.colorBorder}`}
            >
              {m.shortLabel}
            </span>
          ))}
        </div>
        <span className="text-slate-500">
          提示：可直接<strong>拖曳課程卡片</strong>到其他日期調整位置，或點卡片進入作業／簽到／匯出頁
        </span>
      </div>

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

      {autoMessage && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-sm font-medium text-sky-900">
          {autoMessage}
        </div>
      )}

      {/* Calendar Grid */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="grid min-w-[820px] grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-bold text-slate-600">
          {["週日", "週一", "週二", "週三", "週四", "週五", "週六"].map((w) => (
            <div key={w} className="py-2.5">
              {w}
            </div>
          ))}
        </div>

        <div className="grid min-w-[820px] grid-cols-7 divide-x divide-y divide-slate-100">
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
                className={`min-h-[126px] p-1.5 transition-colors ${
                  cell.date ? "bg-white hover:bg-slate-50/50" : "bg-slate-50/60"
                }`}
              >
                {cell.day && (
                  <div className="mb-1 flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-slate-500">
                      {cell.day}
                    </span>
                    {daySessions.length > 0 && (
                      <span className="text-[10px] text-slate-400">
                        {daySessions.length} 場
                      </span>
                    )}
                  </div>
                )}

                <div className="space-y-1.5">
                  {daySessions.map((s) => {
                    const cfg = MEETING_TYPES[s.type];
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
                          isSelectedSwap
                            ? "ring-2 ring-amber-500"
                            : "hover:shadow-sm"
                        } ${swapMode ? "cursor-pointer" : "cursor-grab"}`}
                      >
                        <div className="flex items-start justify-between gap-1">
                          <span className={`font-bold leading-tight ${cfg.colorText}`}>
                            {s.title}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => toggleLock(s, e)}
                            title={s.locked ? "已鎖定（自動排課不覆蓋）" : "未鎖定"}
                            className="shrink-0 text-slate-400 hover:text-slate-700"
                          >
                            {s.locked ? (
                              <Lock className="h-3 w-3 text-slate-600" />
                            ) : (
                              <Unlock className="h-3 w-3 opacity-40 group-hover:opacity-100" />
                            )}
                          </button>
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
                  <label className="mb-1 block font-medium text-slate-700">會議類別</label>
                  <select
                    value={newForm.type}
                    onChange={(e) => {
                      const t = e.target.value as MeetingType;
                      const cfg = MEETING_TYPES[t];
                      setNewForm((f) => ({
                        ...f,
                        type: t,
                        title: cfg.label,
                        startTime: cfg.defaultStartTime,
                        endTime: cfg.defaultEndTime,
                        location: cfg.defaultLocation,
                        department:
                          t === "MORNING_INTERNAL"
                            ? "INTERNAL"
                            : t === "MORNING_SURGERY"
                            ? "SURGERY"
                            : "ALL",
                      }));
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    {MEETING_TYPE_LIST.map((m) => (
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
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="INTERNAL">{DEPARTMENT_LABELS.INTERNAL}</option>
                    <option value="SURGERY">{DEPARTMENT_LABELS.SURGERY}</option>
                    <option value="ALL">{DEPARTMENT_LABELS.ALL}</option>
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
                  <label className="mb-1 block font-medium text-slate-700">院內主持醫師</label>
                  <select
                    value={newForm.hostId}
                    onChange={(e) => setNewForm((f) => ({ ...f, hostId: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="">（院外講師／手動輸入）</option>
                    {staff
                      .filter((s) => s.role === "CHIEF" || s.role === "VS")
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({DEPARTMENT_LABELS[s.department]})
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
                      placeholder="例如：張博仁 教授"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block font-medium text-slate-700">演講主題（選填）</label>
                    <input
                      value={newForm.lectureTopic}
                      onChange={(e) => setNewForm((f) => ({ ...f, lectureTopic: e.target.value }))}
                      placeholder="Grand Round / 全院演講主題"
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
    </div>
  );
}
