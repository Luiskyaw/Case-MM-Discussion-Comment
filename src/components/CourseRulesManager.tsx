"use client";

import React, { useState } from "react";
import {
  BookMarked,
  DatabaseZap,
  Plus,
  Save,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  COLOR_THEMES,
  CourseFrequency,
  CourseRule,
  DEPARTMENT_LABELS,
  ROLE_LABELS,
  StaffMember,
  WEEKDAY_LABELS,
} from "@/types/mededu";

interface CourseRulesManagerProps {
  rules: CourseRule[];
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}

const FREQ_OPTIONS: { value: CourseFrequency; label: string }[] = [
  { value: "WEEKLY", label: "每週一次" },
  { value: "MONTHLY", label: "每月一次" },
  { value: "QUARTERLY", label: "每季一次" },
  { value: "SEMIANNUAL", label: "每半年一次" },
  { value: "AD_HOC", label: "不定期／手動排課" },
];

export default function CourseRulesManager({
  rules,
  staff,
  onRefresh,
}: CourseRulesManagerProps) {
  const [selectedType, setSelectedType] = useState<string>(rules[0]?.type || "MORNING_INTERNAL");
  const [localRules, setLocalRules] = useState<CourseRule[]>(rules);
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [msg, setMsg] = useState("");
  const [showSignInPicker, setShowSignInPicker] = useState(false);
  const [showAddCourseModal, setShowAddCourseModal] = useState(false);
  const [newCourse, setNewCourse] = useState({
    name: "",
    shortName: "",
    workflowModel: "CASE" as CourseRule["workflowModel"],
    frequency: "MONTHLY" as CourseFrequency,
    department: "ALL" as CourseRule["department"],
    defaultDayOfWeek: 3,
    defaultWeekOfMonth: 1,
    defaultStartTime: "12:30",
    defaultEndTime: "13:30",
    defaultLocation: "第一會議室",
    colorKey: "sky",
    description: "",
    participantsDesc: "",
    rotationDoctorsText: "",
  });

  const handleCreateNewCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourse.name.trim()) return;
    const typeCode = `CUSTOM_${Date.now().toString(36).toUpperCase()}`;
    const freqLabel =
      FREQ_OPTIONS.find((o) => o.value === newCourse.frequency)?.label || "每月一次";
    const rule: CourseRule = {
      type: typeCode,
      name: newCourse.name.trim(),
      shortName: newCourse.shortName.trim() || newCourse.name.trim().slice(0, 6),
      workflowModel: newCourse.workflowModel,
      description: newCourse.description.trim(),
      frequency: newCourse.frequency,
      frequencyLabel: freqLabel,
      department: newCourse.department,
      defaultDayOfWeek: newCourse.defaultDayOfWeek,
      defaultWeekOfMonth: newCourse.defaultWeekOfMonth,
      defaultStartTime: newCourse.defaultStartTime,
      defaultEndTime: newCourse.defaultEndTime,
      defaultLocation: newCourse.defaultLocation.trim() || "第一會議室",
      participantsDesc: newCourse.participantsDesc.trim(),
      rotationDoctors: newCourse.rotationDoctorsText
        .split(/[、,，\n]/)
        .map((s) => s.replace(/主任|醫師|副院長/g, "").trim())
        .filter(Boolean),
      defaultSignInIds: [],
      skillNotes: "",
      colorKey: newCourse.colorKey,
      enabled: true,
    };
    const res = await fetch("/api/course-rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rule }),
    });
    if (res.ok) {
      setShowAddCourseModal(false);
      setNewCourse({
        name: "",
        shortName: "",
        workflowModel: "CASE",
        frequency: "MONTHLY",
        department: "ALL",
        defaultDayOfWeek: 3,
        defaultWeekOfMonth: 1,
        defaultStartTime: "12:30",
        defaultEndTime: "13:30",
        defaultLocation: "第一會議室",
        colorKey: "sky",
        description: "",
        participantsDesc: "",
        rotationDoctorsText: "",
      });
      await onRefresh();
      setSelectedType(typeCode);
      setMsg(`已新增課程類別「${rule.name}」，並自動加入排課月曆與自動排課清單！`);
      setTimeout(() => setMsg(""), 4000);
    }
  };

  const handleDeleteCourseRule = async () => {
    if (!current) return;
    if (!confirm(`確定要刪除課程類別「${current.name}」嗎？（已排入月曆的歷史場次不會被刪除）`)) return;
    const res = await fetch(`/api/course-rules?type=${encodeURIComponent(current.type)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await onRefresh();
      setMsg(`已刪除課程類別「${current.name}」`);
    }
  };

  React.useEffect(() => {
    setLocalRules(rules);
    if (rules.length > 0 && !rules.some((r) => r.type === selectedType)) {
      setSelectedType(rules[0].type);
    }
  }, [rules, selectedType]);

  const current = localRules.find((r) => r.type === selectedType) || localRules[0];

  const patchCurrent = (patch: Partial<CourseRule>) => {
    if (!current) return;
    setLocalRules((prev) =>
      prev.map((r) => (r.type === current.type ? { ...r, ...patch } : r))
    );
  };

  const handleSaveRule = async () => {
    if (!current) return;
    setSaving(true);
    setMsg("");
    const res = await fetch("/api/course-rules", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rule: current }),
    });
    setSaving(false);
    if (res.ok) {
      await onRefresh();
      setMsg(`已儲存「${current.name}」的課程規定與自動排課 Skill 設定！`);
      setTimeout(() => setMsg(""), 3000);
    } else {
      setMsg("儲存失敗，請確認已登入管理員權限。");
    }
  };

  const handleImportDaChien = async () => {
    if (
      !confirm(
        "確定要匯入「大千綜合醫院 課程人員規則.xlsx」完整 18 種課程規則與 80+ 位醫師／專師／護理師／MA 名單嗎？"
      )
    ) {
      return;
    }
    setSyncing(true);
    const res = await fetch("/api/course-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "IMPORT_DACHIEN" }),
    });
    setSyncing(false);
    if (res.ok) {
      const d = await res.json();
      await onRefresh();
      setMsg(`同步完成！已載入 ${d.rulesCount} 種大千醫院課程規則與 ${d.staffCount} 位人員名單。`);
    }
  };

  const toggleDefaultSignInStaff = (staffId: string) => {
    if (!current) return;
    const set = new Set(current.defaultSignInIds);
    if (set.has(staffId)) set.delete(staffId);
    else set.add(staffId);
    patchCurrent({ defaultSignInIds: Array.from(set) });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-800">
            <BookMarked className="h-5 w-5 text-sky-600" />
            課程規定留存庫（自動排課 Skill）＆各課程預設簽到名單
          </h2>
          <p className="text-xs text-slate-500">
            這裡留存大千綜合醫院全部 18 種課程的規定、頻率、輪序醫師與預設簽到名單。每次手動修改並儲存後，自動排課引擎都會立即套用最新規則！
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddCourseModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-sky-700"
          >
            <Plus className="h-4 w-4" />
            新增新類別課程
          </button>
          <button
            type="button"
            onClick={handleImportDaChien}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
          >
            <DatabaseZap className="h-4 w-4" />
            {syncing ? "匯入中..." : "一鍵同步大千醫院 Excel 完整 18 課程與名單"}
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
          {msg}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Course List */}
        <div className="space-y-1.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm lg:col-span-4">
          <div className="px-2 pb-1 text-xs font-bold text-slate-500">
            全部 {localRules.length} 種課程（點選編輯規定）
          </div>
          <div className="max-h-[620px] space-y-1 overflow-y-auto pr-1">
            {localRules.map((r, i) => {
              const active = current?.type === r.type;
              return (
                <button
                  key={r.type}
                  type="button"
                  onClick={() => setSelectedType(r.type)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                    active
                      ? "border-sky-500 bg-sky-50 font-bold text-sky-900"
                      : "border-transparent hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <span className="truncate">
                    {i + 1}. {r.name}
                  </span>
                  <span className="ml-2 shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-600">
                    {r.frequencyLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Rule Editor */}
        {current && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">{current.name}</h3>
                <p className="text-xs text-slate-500">課程代碼：{current.type}</p>
              </div>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={current.enabled}
                    onChange={(e) => patchCurrent({ enabled: e.target.checked })}
                    className="h-4 w-4 accent-sky-600"
                  />
                  納入自動排課
                </label>
                <button
                  type="button"
                  onClick={handleSaveRule}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  <Save className="h-4 w-4" />
                  {saving ? "儲存中..." : "儲存此課程規定"}
                </button>
                {current.type.startsWith("CUSTOM_") && (
                  <button
                    type="button"
                    onClick={handleDeleteCourseRule}
                    className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                    title="刪除此自訂課程類別"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid gap-3 text-sm sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">舉辦頻率</label>
                <select
                  value={current.frequency}
                  onChange={(e) => {
                    const f = e.target.value as CourseFrequency;
                    const lbl = FREQ_OPTIONS.find((o) => o.value === f)?.label || f;
                    patchCurrent({ frequency: f, frequencyLabel: lbl });
                  }}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {FREQ_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">預設星期</label>
                <select
                  value={current.defaultDayOfWeek}
                  onChange={(e) => patchCurrent({ defaultDayOfWeek: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  {[1, 2, 3, 4, 5].map((d) => (
                    <option key={d} value={d}>
                      {WEEKDAY_LABELS[d]}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  第幾週（每月/每季用，0=每週）
                </label>
                <select
                  value={current.defaultWeekOfMonth}
                  onChange={(e) => patchCurrent({ defaultWeekOfMonth: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                >
                  <option value={0}>每週 / 自動</option>
                  <option value={1}>第 1 週</option>
                  <option value={2}>第 2 週</option>
                  <option value={3}>第 3 週</option>
                  <option value={4}>第 4 週</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">預設開始時間</label>
                <input
                  type="time"
                  value={current.defaultStartTime}
                  onChange={(e) => patchCurrent({ defaultStartTime: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">預設結束時間</label>
                <input
                  type="time"
                  value={current.defaultEndTime}
                  onChange={(e) => patchCurrent({ defaultEndTime: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">預設會議地點</label>
                <input
                  value={current.defaultLocation}
                  onChange={(e) => patchCurrent({ defaultLocation: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                課程說明與官方規定（可自由修改留存）
              </label>
              <textarea
                rows={2}
                value={current.description}
                onChange={(e) => patchCurrent({ description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                自動排課 Skill 規則備忘（例如：誰固定第幾週、需提前幾週選案等）
              </label>
              <textarea
                rows={2}
                value={current.skillNotes}
                onChange={(e) => patchCurrent({ skillNotes: e.target.value })}
                className="w-full rounded-lg border border-sky-200 bg-sky-50/40 p-2.5 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                輪序主持醫師名單（以頓號「、」或逗號分隔；自動排課優先依此輪序）
              </label>
              <textarea
                rows={2}
                value={current.rotationDoctors.join("、")}
                onChange={(e) =>
                  patchCurrent({
                    rotationDoctors: e.target.value
                      .split(/[、,，\n]/)
                      .map((s) => s.replace(/主任|醫師|副院長/g, "").trim())
                      .filter(Boolean),
                  })
                }
                placeholder="例如：李明彰、梁文偉、陳志勇、洪吉來"
                className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-800">
                    該課程預設簽到表名單（已自訂 {current.defaultSignInIds.length} 人）
                  </div>
                  <div className="text-[11px] text-slate-500">
                    參與人員說明：{current.participantsDesc || "依科別自動帶入"}（未自訂時會依課程科別自動帶入全部在職人員）
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSignInPicker(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-700 hover:bg-sky-50"
                >
                  <Users className="h-3.5 w-3.5" />
                  手動修改此課程簽到表名單
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Add New Course Category Modal */}
      {showAddCourseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form
            onSubmit={handleCreateNewCourse}
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-lg font-bold text-slate-900">新增新類別課程（自動加入排課月曆與排課引擎）</h3>
              <button
                type="button"
                onClick={() => setShowAddCourseModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">課程全稱 *</label>
                  <input
                    required
                    value={newCourse.name}
                    onChange={(e) => setNewCourse({ ...newCourse, name: e.target.value })}
                    placeholder="例如：兒科個案討論會、安寧共照研討會"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">簡稱（顯示於月曆標籤）</label>
                  <input
                    value={newCourse.shortName}
                    onChange={(e) => setNewCourse({ ...newCourse, shortName: e.target.value })}
                    placeholder="例如：兒科個案"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">作業流程模式</label>
                  <select
                    value={newCourse.workflowModel}
                    onChange={(e) =>
                      setNewCourse({
                        ...newCourse,
                        workflowModel: e.target.value as CourseRule["workflowModel"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    <option value="CASE">個案討論／晨會型（病歷號/診斷）</option>
                    <option value="JOURNAL">雜誌研讀型（期刊/論文）</option>
                    <option value="LECTURE">演講活動型（講題/講師）</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">舉辦頻率</label>
                  <select
                    value={newCourse.frequency}
                    onChange={(e) =>
                      setNewCourse({ ...newCourse, frequency: e.target.value as CourseFrequency })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    {FREQ_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">歸屬科系</label>
                  <select
                    value={newCourse.department}
                    onChange={(e) =>
                      setNewCourse({
                        ...newCourse,
                        department: e.target.value as CourseRule["department"],
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                  >
                    {Object.entries(DEPARTMENT_LABELS).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">預設星期</label>
                  <select
                    value={newCourse.defaultDayOfWeek}
                    onChange={(e) =>
                      setNewCourse({ ...newCourse, defaultDayOfWeek: Number(e.target.value) })
                    }
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    {[1, 2, 3, 4, 5].map((d) => (
                      <option key={d} value={d}>
                        {WEEKDAY_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">開始時間</label>
                  <input
                    type="time"
                    value={newCourse.defaultStartTime}
                    onChange={(e) => setNewCourse({ ...newCourse, defaultStartTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">結束時間</label>
                  <input
                    type="time"
                    value={newCourse.defaultEndTime}
                    onChange={(e) => setNewCourse({ ...newCourse, defaultEndTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">標籤顏色</label>
                  <select
                    value={newCourse.colorKey}
                    onChange={(e) => setNewCourse({ ...newCourse, colorKey: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                  >
                    {Object.keys(COLOR_THEMES).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">預設會議地點</label>
                <input
                  value={newCourse.defaultLocation}
                  onChange={(e) => setNewCourse({ ...newCourse, defaultLocation: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">課程說明與規定</label>
                <textarea
                  rows={2}
                  value={newCourse.description}
                  onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
                  placeholder="例如：每月第一週週三中午討論，提前兩週挑選個案..."
                  className="w-full rounded-lg border border-slate-300 p-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">輪序主持醫師（以頓號或逗號分隔）</label>
                <input
                  value={newCourse.rotationDoctorsText}
                  onChange={(e) =>
                    setNewCourse({ ...newCourse, rotationDoctorsText: e.target.value })
                  }
                  placeholder="例如：李明彰、陳志勇（可留空之後再補）"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setShowAddCourseModal(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600"
              >
                取消
              </button>
              <button
                type="submit"
                className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-bold text-white hover:bg-sky-700"
              >
                新增並加入排課清單
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sign-in Roster Picker Modal */}
      {showSignInPicker && current && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  設定「{current.name}」預設簽到表名單
                </h3>
                <p className="text-xs text-slate-500">
                  勾選要出現在此課程簽到表的人員（例如可依評鑑需求取消勾選醫務助理 MA）。若全部取消勾選，則恢復依科別自動帶入。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSignInPicker(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  patchCurrent({
                    defaultSignInIds: staff
                      .filter(
                        (s) =>
                          s.active &&
                          s.role !== "MA" &&
                          (current.department === "ALL" || s.department === current.department)
                      )
                      .map((s) => s.id),
                  })
                }
                className="rounded-md border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700"
              >
                快速全選該科（排除 MA 評鑑不呈現）
              </button>
              <button
                type="button"
                onClick={() => patchCurrent({ defaultSignInIds: [] })}
                className="rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-600"
              >
                清除自訂（恢復自動）
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {staff
                  .filter((s) => s.active)
                  .map((s) => {
                    const checked = current.defaultSignInIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                          checked
                            ? "border-sky-500 bg-sky-50 font-semibold text-sky-900"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDefaultSignInStaff(s.id)}
                          className="accent-sky-600"
                        />
                        <div className="truncate">
                          <div>{s.name}</div>
                          <div className="text-[10px] text-slate-400">
                            {ROLE_LABELS[s.role]} · {DEPARTMENT_LABELS[s.department]}
                          </div>
                        </div>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowSignInPicker(false)}
                className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
              >
                完成選取（請記得點「儲存此課程規定」）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
