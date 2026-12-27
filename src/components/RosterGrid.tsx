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
  CourseRule,
  DEPARTMENT_LABELS,
  getMeetingConfig,
  MEETING_TYPE_LIST,
  MeetingType,
  ROLE_LABELS,
  StaffMember,
  WEEKDAY_LABELS,
} from "@/types/mededu";

interface RosterGridProps {
  staff: StaffMember[];
  rules?: CourseRule[];
  onRefresh: () => Promise<void>;
}

export default function RosterGrid({ staff, rules, onRefresh }: RosterGridProps) {
  const courseChoices =
    rules && rules.length > 0
      ? rules.map((r) => getMeetingConfig(r.type, rules))
      : MEETING_TYPE_LIST;
  const [rows, setRows] = useState<StaffMember[]>(staff);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [editingPrefId, setEditingPrefId] = useState<string | null>(null);
  const [filterDept, setFilterDept] = useState<string>("ALL");
  const [search, setSearch] = useState("");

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
      signatureImageUrl: "",
      preferences: {
        preferredDays: [],
        avoidDays: [],
        unavailableDates: [],
        preferredTypes: [],
        excludeTypes: [],
        maxPerMonth: 6,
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
      setMessage("已成功儲存所有名單與排課喜好設定！");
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

  const isDoc = (r: StaffMember) => r.role === "VP" || r.role === "CHIEF" || r.role === "VS";

  const filtered = rows.filter((r) => {
    let catOk = true;
    if (filterDept === "ALL") catOk = true;
    else if (filterDept === "ALL_NP") catOk = r.role === "NP";
    else if (filterDept === "INTERNAL_NP") catOk = r.role === "NP" && r.department === "INTERNAL";
    else if (filterDept === "SURGERY_NP") catOk = r.role === "NP" && r.department === "SURGERY";
    else if (filterDept === "ALL_DOCTORS") catOk = isDoc(r);
    else if (filterDept === "ROLE_VP") catOk = r.role === "VP";
    else if (filterDept === "ROLE_CHIEF") catOk = r.role === "CHIEF";
    else if (filterDept === "INTERNAL" || filterDept === "SURGERY") {
      // 內科部／外科部篩選只顯示該科醫師，不混入專師或護理師
      catOk = r.department === filterDept && isDoc(r);
    } else catOk = r.department === filterDept;

    const searchOk =
      !search.trim() ||
      r.name.includes(search.trim()) ||
      r.subspecialty.includes(search.trim()) ||
      r.employeeId.toLowerCase().includes(search.trim().toLowerCase());
    return catOk && searchOk;
  });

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
    const otherField = field === "preferredTypes" ? "excludeTypes" : "preferredTypes";
    const next = current.includes(type)
      ? current.filter((t) => t !== type)
      : [...current, type];
    // Prevent same course being in both preferred and excluded
    const nextOther = prefTarget.preferences[otherField].filter((t) => t !== type);
    updateRow(prefTarget.id, {
      preferences: {
        ...prefTarget.preferences,
        [field]: next,
        [otherField]: nextOther,
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-lg font-bold text-slate-800">
            大千綜合醫院醫師、專師、臨床護理師與 MA 名單＆喜好設定
          </h2>
          <p className="text-xs text-slate-500">
            個人「該主持／排除主持」設定僅供<strong>自動排課</strong>參考，隨時仍可手動新增排課，亦不影響參加與簽到。
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜尋姓名/科別..."
            className="w-36 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
          />
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
          >
            <option value="ALL">全部人員 ({rows.length})</option>
            <optgroup label="專科護理師分類">
              <option value="ALL_NP">全部專師 ({rows.filter((r) => r.role === "NP").length})</option>
              <option value="INTERNAL_NP">
                內科專師 ({rows.filter((r) => r.role === "NP" && r.department === "INTERNAL").length})
              </option>
              <option value="SURGERY_NP">
                外科專師 ({rows.filter((r) => r.role === "NP" && r.department === "SURGERY").length})
              </option>
            </optgroup>
            <optgroup label="醫師與主管職級">
              <option value="ALL_DOCTORS">
                全部醫師 ({rows.filter((r) => r.role === "VP" || r.role === "CHIEF" || r.role === "VS").length})
              </option>
              <option value="ROLE_VP">副院長 ({rows.filter((r) => r.role === "VP").length})</option>
              <option value="ROLE_CHIEF">主任 ({rows.filter((r) => r.role === "CHIEF").length})</option>
            </optgroup>
            <optgroup label="依科系篩選">
              {Object.entries(DEPARTMENT_LABELS)
                .filter(([k]) => k !== "ALL")
                .map(([k, lbl]) => (
                  <option key={k} value={k}>
                    {k === "INTERNAL"
                      ? `內科部（僅內科醫師 ${rows.filter((r) => r.department === "INTERNAL" && isDoc(r)).length}）`
                      : k === "SURGERY"
                      ? `外科部（僅外科醫師 ${rows.filter((r) => r.department === "SURGERY" && isDoc(r)).length}）`
                      : lbl}
                  </option>
                ))}
            </optgroup>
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
              <th className="px-3 py-2.5">科系</th>
              <th className="px-3 py-2.5">科別 / 職稱</th>
              <th className="px-3 py-2.5">自動排課喜好摘要</th>
              <th className="px-3 py-2.5 text-center">啟用</th>
              <th className="px-3 py-2.5 text-right">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((row) => (
              <tr key={row.id} className={`hover:bg-slate-50/70 ${!row.active ? "opacity-55" : ""}`}>
                <td className="p-2">
                  <input
                    value={row.employeeId}
                    onChange={(e) => updateRow(row.id, { employeeId: e.target.value })}
                    className="w-20 rounded border border-slate-200 px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </td>
                <td className="p-2">
                  <input
                    value={row.name}
                    onChange={(e) => updateRow(row.id, { name: e.target.value })}
                    className="w-24 rounded border border-slate-200 px-2 py-1 font-medium focus:border-sky-500 focus:outline-none"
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
                    <option value="VP">{ROLE_LABELS.VP}</option>
                    <option value="CHIEF">{ROLE_LABELS.CHIEF}</option>
                    <option value="VS">{ROLE_LABELS.VS}</option>
                    <option value="NP">{ROLE_LABELS.NP}</option>
                    <option value="RESIDENT">{ROLE_LABELS.RESIDENT}</option>
                    <option value="NURSE">{ROLE_LABELS.NURSE}</option>
                    <option value="MA">{ROLE_LABELS.MA}</option>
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
                    {Object.entries(DEPARTMENT_LABELS)
                      .filter(([k]) => k !== "ALL")
                      .map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                  </select>
                </td>
                <td className="p-2">
                  <input
                    value={row.subspecialty}
                    onChange={(e) => updateRow(row.id, { subspecialty: e.target.value })}
                    className="w-32 rounded border border-slate-200 px-2 py-1 text-xs focus:border-sky-500 focus:outline-none"
                  />
                </td>
                <td className="p-2 text-xs text-slate-600">
                  <div className="max-w-[260px] truncate" title={row.preferences.notes}>
                    {row.preferences.preferredTypes.length > 0 && (
                      <span className="mr-1 rounded bg-sky-50 px-1.5 py-0.5 text-sky-700">
                        該主持:{row.preferences.preferredTypes.length}類
                      </span>
                    )}
                    {row.preferences.excludeTypes.length > 0 && (
                      <span className="mr-1 rounded bg-rose-50 px-1.5 py-0.5 text-rose-700">
                        排除:{row.preferences.excludeTypes.length}類
                      </span>
                    )}
                    {row.preferences.notes ? (
                      <span className="text-slate-500">{row.preferences.notes}</span>
                    ) : (
                      <span className="text-slate-400">一般輪值</span>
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

      {/* Physician Preferences Modal (#12 & #11 HIS Signature URL) */}
      {prefTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-5 w-5 text-sky-600" />
                <h3 className="text-lg font-bold text-slate-800">
                  {prefTarget.name || "未命名人員"} — 自動排課喜好＆電子簽章連結設定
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

            <div className="mt-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-900">
              <strong>說明：</strong>以下「該主持」與「排除主持」設定僅作為<strong>自動排課引擎</strong>的排班依據，並非絕對不能排課或不參加，教研部仍可隨時手動新增或調課。
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    偏好排課星期
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5].map((d) => {
                      const active = prefTarget.preferences.preferredDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDay("preferredDays", d)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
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
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    盡量避開星期
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 2, 3, 4, 5].map((d) => {
                      const active = prefTarget.preferences.avoidDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDay("avoidDays", d)}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium ${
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
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-sky-800">
                  自動排課「該主持／優先主持」的會議類型
                </label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {courseChoices.map((mt) => {
                    const active = prefTarget.preferences.preferredTypes.includes(mt.type);
                    return (
                      <button
                        key={mt.type}
                        type="button"
                        onClick={() => toggleMeetingType("preferredTypes", mt.type)}
                        className={`rounded-lg border px-2 py-1.5 text-left text-xs ${
                          active
                            ? "border-sky-500 bg-sky-50 font-bold text-sky-800"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {mt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-rose-800">
                  自動排課「排除主持」的會議類型（僅自動排課排除，仍可手動排課）
                </label>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {courseChoices.map((mt) => {
                    const active = prefTarget.preferences.excludeTypes.includes(mt.type);
                    return (
                      <button
                        key={mt.type}
                        type="button"
                        onClick={() => toggleMeetingType("excludeTypes", mt.type)}
                        className={`rounded-lg border px-2 py-1.5 text-left text-xs ${
                          active
                            ? "border-rose-400 bg-rose-50 font-bold text-rose-700"
                            : "border-slate-200 bg-white text-slate-600"
                        }`}
                      >
                        {mt.shortLabel}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    不可排課日期（逗號分隔 YYYY-MM-DD）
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
                    placeholder="2026-12-15, 2026-12-22"
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    排課時段喜好備註（如：星期二早上、第三週）
                  </label>
                  <input
                    value={prefTarget.preferences.notes}
                    onChange={(e) =>
                      updateRow(prefTarget.id, {
                        preferences: { ...prefTarget.preferences, notes: e.target.value },
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  HIS 電子手繪簽名檔連結（預留院內串接；課後一鍵補簽主治醫師時自動帶入）
                </label>
                <input
                  value={prefTarget.signatureImageUrl || ""}
                  onChange={(e) => updateRow(prefTarget.id, { signatureImageUrl: e.target.value })}
                  placeholder="https://his.dachien.org.tw/signatures/IM01.png 或 Base64 Data URL"
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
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
