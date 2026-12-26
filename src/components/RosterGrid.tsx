"use client";

import React, { useState } from "react";
import {
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import {
  DEPARTMENT_LABELS,
  MEETING_TYPE_LIST,
  MeetingType,
  ROLE_LABELS,
  StaffMember,
  WEEKDAY_LABELS,
} from "@/types/mededu";

interface RosterGridProps {
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}

export default function RosterGrid({ staff, onRefresh }: RosterGridProps) {
  const [rows, setRows] = useState<StaffMember[]>(staff);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [editingPrefId, setEditingPrefId] = useState<string | null>(null);
  const [filterDept, setFilterDept] = useState<string>("ALL");

  React.useEffect(() => {
    setRows(staff);
  }, [staff]);

  const updateRow = (id: string, patch: Partial<StaffMember>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addNewRow = () => {
    const newRow: StaffMember = {
      id: `new-${Date.now()}`,
      employeeId: `EMP${Math.floor(1000 + Math.random() * 9000)}`,
      name: "",
      role: "VS",
      department: "INTERNAL",
      subspecialty: "",
      email: "",
      active: true,
      preferences: {
        preferredDays: [],
        avoidDays: [],
        unavailableDates: [],
        preferredTypes: [],
        excludeTypes: [],
        maxPerMonth: 4,
        notes: "",
      },
    };
    setRows((prev) => [newRow, ...prev]);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    setMessage("");
    try {
      const payload = rows
        .filter((r) => r.name.trim())
        .map((r) => ({
          ...r,
          id: r.id.startsWith("new-") ? undefined : r.id,
        }));
      const res = await fetch("/api/staff", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: payload }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || "儲存失敗");
      }
      await onRefresh();
      setMessage("已成功儲存所有名單與喜好設定！");
      setTimeout(() => setMessage(""), 3000);
    } catch (e: any) {
      setMessage(`錯誤：${e.message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (id.startsWith("new-")) {
      setRows((prev) => prev.filter((r) => r.id !== id));
      return;
    }
    if (!confirm("確定要刪除此筆人員資料嗎？")) return;
    await fetch(`/api/staff?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await onRefresh();
  };

  const filtered = rows.filter(
    (r) => filterDept === "ALL" || r.department === filterDept
  );

  const prefTarget = rows.find((r) => r.id === editingPrefId) || null;

  const toggleDay = (field: "preferredDays" | "avoidDays", day: number) => {
    if (!prefTarget) return;
    const current = prefTarget.preferences[field];
    const next = current.includes(day)
      ? current.filter((d) => d !== day)
      : [...current, day];
    updateRow(prefTarget.id, {
      preferences: { ...prefTarget.preferences, [field]: next },
    });
  };

  const toggleMeetingType = (
    field: "preferredTypes" | "excludeTypes",
    type: MeetingType
  ) => {
    if (!prefTarget) return;
    const current = prefTarget.preferences[field];
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type];
    updateRow(prefTarget.id, {
      preferences: { ...prefTarget.preferences, [field]: next },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            醫師與學員名單輸入格子＆排課喜好設定
          </h2>
          <p className="text-xs text-slate-500">
            直接在表格格子內編輯科主任、主治醫師 (VS)、專師 (NP) 與住院醫師名單，並點擊「喜好設定」調整不可排課日與會議偏好。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="ALL">全部科別 ({rows.length})</option>
            <option value="INTERNAL">內科系</option>
            <option value="SURGERY">外科系</option>
            <option value="OTHER">其他科別</option>
          </select>
          <button
            type="button"
            onClick={addNewRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-sm font-medium text-sky-700 hover:bg-sky-100"
          >
            <Plus className="h-4 w-4" />
            新增一列
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? "儲存中..." : "儲存全部變更"}
          </button>
        </div>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
          {message}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="px-3 py-2.5">員編</th>
              <th className="px-3 py-2.5">姓名 *</th>
              <th className="px-3 py-2.5">職級身分</th>
              <th className="px-3 py-2.5">科別</th>
              <th className="px-3 py-2.5">次專科 / 職稱</th>
              <th className="px-3 py-2.5">偏好摘要</th>
              <th className="px-3 py-2.5 text-center">啟用</th>
              <th className="px-3 py-2.5 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50/70">
                <td className="p-2">
                  <input
                    value={row.employeeId}
                    onChange={(e) => updateRow(row.id, { employeeId: e.target.value })}
                    className="w-24 rounded border border-slate-200 px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
                    placeholder="VS1001"
                  />
                </td>
                <td className="p-2">
                  <input
                    value={row.name}
                    onChange={(e) => updateRow(row.id, { name: e.target.value })}
                    className="w-28 rounded border border-slate-200 px-2 py-1 font-medium focus:border-sky-500 focus:outline-none"
                    placeholder="輸入姓名"
                  />
                </td>
                <td className="p-2">
                  <select
                    value={row.role}
                    onChange={(e) =>
                      updateRow(row.id, { role: e.target.value as StaffMember["role"] })
                    }
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    <option value="CHIEF">{ROLE_LABELS.CHIEF}</option>
                    <option value="VS">{ROLE_LABELS.VS}</option>
                    <option value="NP">{ROLE_LABELS.NP}</option>
                    <option value="RESIDENT">{ROLE_LABELS.RESIDENT}</option>
                  </select>
                </td>
                <td className="p-2">
                  <select
                    value={row.department}
                    onChange={(e) =>
                      updateRow(row.id, {
                        department: e.target.value as StaffMember["department"],
                      })
                    }
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                  >
                    <option value="INTERNAL">{DEPARTMENT_LABELS.INTERNAL}</option>
                    <option value="SURGERY">{DEPARTMENT_LABELS.SURGERY}</option>
                    <option value="OTHER">{DEPARTMENT_LABELS.OTHER}</option>
                  </select>
                </td>
                <td className="p-2">
                  <input
                    value={row.subspecialty}
                    onChange={(e) => updateRow(row.id, { subspecialty: e.target.value })}
                    className="w-32 rounded border border-slate-200 px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
                    placeholder="心臟內科 / 專師"
                  />
                </td>
                <td className="p-2 text-xs text-slate-600">
                  <div className="max-w-[220px] truncate">
                    {row.preferences.preferredDays.length > 0 && (
                      <span className="mr-1.5 rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                        喜:{row.preferences.preferredDays.map((d) => WEEKDAY_LABELS[d]).join("/")}
                      </span>
                    )}
                    {row.preferences.avoidDays.length > 0 && (
                      <span className="mr-1.5 rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">
                        避:{row.preferences.avoidDays.map((d) => WEEKDAY_LABELS[d]).join("/")}
                      </span>
                    )}
                    {row.preferences.unavailableDates.length > 0 && (
                      <span className="rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">
                        休:{row.preferences.unavailableDates.length}日
                      </span>
                    )}
                    {row.preferences.preferredDays.length === 0 &&
                      row.preferences.avoidDays.length === 0 &&
                      row.preferences.unavailableDates.length === 0 && (
                        <span className="text-slate-400">一般輪值（月上限 {row.preferences.maxPerMonth} 次）</span>
                      )}
                  </div>
                </td>
                <td className="p-2 text-center">
                  <input
                    type="checkbox"
                    checked={row.active}
                    onChange={(e) => updateRow(row.id, { active: e.target.checked })}
                    className="h-4 w-4 accent-sky-600"
                  />
                </td>
                <td className="p-2 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingPrefId(row.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      喜好設定
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(row.id)}
                      className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      title="刪除"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Physician Preferences Modal */}
      {prefTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-sky-600" />
                <h3 className="text-lg font-bold text-slate-800">
                  {prefTarget.name || "未命名人員"} — 個人排課喜好與規則設定
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingPrefId(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  偏好排課星期（自動排課優先加分）
                </label>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((d) => {
                    const active = prefTarget.preferences.preferredDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDay("preferredDays", d)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          active
                            ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {WEEKDAY_LABELS[d]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  盡量避開星期（例如門診／開刀／檢查日）
                </label>
                <div className="flex flex-wrap gap-2">
                  {[1, 2, 3, 4, 5].map((d) => {
                    const active = prefTarget.preferences.avoidDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleDay("avoidDays", d)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                          active
                            ? "border-amber-500 bg-amber-50 text-amber-800"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {WEEKDAY_LABELS[d]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  不可排課日期（請假／出國，以逗號分隔，格式 YYYY-MM-DD）
                </label>
                <input
                  value={prefTarget.preferences.unavailableDates.join(", ")}
                  onChange={(e) =>
                    updateRow(prefTarget.id, {
                      preferences: {
                        ...prefTarget.preferences,
                        unavailableDates: e.target.value
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean),
                      },
                    })
                  }
                  placeholder="例如：2026-12-15, 2026-12-22"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-semibold text-slate-700">
                  排除主持的會議類型（自動排課絕不安排）
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {MEETING_TYPE_LIST.map((mt) => {
                    const active = prefTarget.preferences.excludeTypes.includes(mt.type);
                    return (
                      <button
                        key={mt.type}
                        type="button"
                        onClick={() => toggleMeetingType("excludeTypes", mt.type)}
                        className={`rounded-lg border px-2.5 py-1.5 text-left text-xs ${
                          active
                            ? "border-rose-400 bg-rose-50 font-semibold text-rose-700"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {mt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    每月主持上限次數
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={prefTarget.preferences.maxPerMonth}
                    onChange={(e) =>
                      updateRow(prefTarget.id, {
                        preferences: {
                          ...prefTarget.preferences,
                          maxPerMonth: Number(e.target.value) || 4,
                        },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    備註說明
                  </label>
                  <input
                    value={prefTarget.preferences.notes}
                    onChange={(e) =>
                      updateRow(prefTarget.id, {
                        preferences: { ...prefTarget.preferences, notes: e.target.value },
                      })
                    }
                    placeholder="如：週二開刀、週四門診"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingPrefId(null)}
                className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
              >
                套用設定（請記得點擊外層「儲存全部變更」）
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
