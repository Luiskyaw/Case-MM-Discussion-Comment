"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  BookMarked,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Database,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Presentation,
  QrCode,
  ShieldAlert,
  Stethoscope,
  Tablet,
  Users,
} from "lucide-react";
import {
  CourseRule,
  getMeetingConfig,
  MEETING_TYPE_LIST,
  MeetingSession,
  STATUS_LABELS,
  StaffMember,
  SYSTEM_TITLE,
} from "@/types/mededu";
import { ConflictWarning } from "@/lib/scheduler";
import ScheduleCalendar from "./ScheduleCalendar";
import RosterGrid from "./RosterGrid";
import CourseRulesManager from "./CourseRulesManager";

export default function AdminConsole() {
  const now = new Date();
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [storageMode, setStorageMode] = useState<string>("LOCAL_JSON");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("mededu2026");
  const [loginError, setLoginError] = useState("");

  const [activeTab, setActiveTab] = useState<
    "CALENDAR" | "TRACKING" | "RULES" | "ROSTER" | "INTEGRATION"
  >("CALENDAR");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [sessions, setSessions] = useState<MeetingSession[]>([]);
  const [conflicts, setConflicts] = useState<Record<string, ConflictWarning[]>>({});
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [rules, setRules] = useState<CourseRule[]>([]);
  const [filterType, setFilterType] = useState<string>("ALL");

  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

  const checkAuth = useCallback(async () => {
    const res = await fetch("/api/auth");
    const data = await res.json();
    setAuthenticated(Boolean(data.authenticated));
    setStorageMode(data.storageMode || "LOCAL_JSON");
    setAuthChecked(true);
  }, []);

  const loadData = useCallback(async () => {
    const [sesRes, stRes, ruleRes] = await Promise.all([
      fetch(`/api/sessions?month=${monthPrefix}`),
      fetch("/api/staff"),
      fetch("/api/course-rules"),
    ]);
    if (sesRes.ok) {
      const d = await sesRes.json();
      setSessions(d.sessions || []);
      setConflicts(d.conflicts || {});
    }
    if (stRes.ok) {
      const d = await stRes.json();
      setStaff(d.staff || []);
    }
    if (ruleRes.ok) {
      const d = await ruleRes.json();
      setRules(d.rules || []);
    }
  }, [monthPrefix]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  useEffect(() => {
    if (authenticated) {
      loadData();
    }
  }, [authenticated, loadData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError("");
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    if (res.ok) {
      setAuthenticated(true);
    } else {
      const d = await res.json();
      setLoginError(d.error || "登入失敗");
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth", { method: "DELETE" });
    setAuthenticated(false);
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">
        載入大千綜合醫院教研部系統中...
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-sky-50 via-white to-slate-100 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-md">
              <Stethoscope className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-snug text-slate-900">
                {SYSTEM_TITLE}
              </h1>
              <p className="text-xs text-slate-500">
                Da-Chien General Hospital Medical Education System
              </p>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>雲端試用個資提醒：</strong>
            本階段請使用去識別化測試病歷號（如 DEMO-8801），待正式部署於院內機房後再串接真實 HIS 住院名單與 Admission Note。
          </div>

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">管理員帳號</label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">管理員密碼</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-sky-500 focus:outline-none"
                required
              />
            </div>
            {loginError && <p className="text-sm font-medium text-rose-600">{loginError}</p>}
            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-sky-700"
            >
              <Lock className="h-4 w-4" />
              登入教研部控制台
            </button>
          </form>

          <div className="mt-5 border-t border-slate-100 pt-4 text-center text-xs text-slate-500">
            預設帳密：<code className="rounded bg-slate-100 px-1.5 py-0.5">admin</code> /{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">mededu2026</code>
          </div>
        </div>
      </div>
    );
  }

  const totalCount = sessions.length;
  const pendingDiscussion = sessions.filter((s) => s.status === "CASE_SELECTED").length;
  const pendingHostReview = sessions.filter(
    (s) => s.status === "DISCUSSION_SUBMITTED" || s.status === "SUMMARY_ATTACHED"
  ).length;
  const pendingChiefSign = sessions.filter((s) => s.status === "HOST_REVIEWED").length;
  const completedCount = sessions.filter((s) => s.status === "COMPLETED").length;

  const filteredSessions = sessions.filter(
    (s) => filterType === "ALL" || s.type === filterType
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-medium text-white">
        <ShieldAlert className="mr-1.5 inline h-3.5 w-3.5" />
        雲端試用模式：請使用去識別化資料（切勿上傳真實病人姓名與身分證），系統已預留大千醫院 HIS（住院名單／Admission Note／醫師手繪簽名）與院內 AI 介面。
      </div>

      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">{SYSTEM_TITLE}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>涵蓋全部 18 類醫院教學會議</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                  <Database className="h-3 w-3" />
                  {storageMode === "POSTGRES" ? "Supabase PostgreSQL 雲端資料庫" : "本地試用資料庫"}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" />
            登出
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
          {[
            { id: "CALENDAR", label: "排課月曆／歷年表／調課", icon: CalendarDays },
            { id: "TRACKING", label: "作業簽核／獨立連結／檔案匯出", icon: ClipboardList },
            { id: "RULES", label: "課程規則庫 (自動排課 Skill)", icon: BookMarked },
            { id: "ROSTER", label: "醫師專師名單／喜好設定", icon: Users },
            { id: "INTEGRATION", label: "HIS / Admission Note / AI 整合", icon: Cpu },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as any)}
                className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-3 text-sm font-semibold transition ${
                  active
                    ? "border-sky-600 text-sky-700"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {/* KPI Row */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[
            { label: `${month}月總場次`, value: totalCount, color: "text-slate-800" },
            { label: "待學員繳交", value: pendingDiscussion, color: "text-amber-700" },
            { label: "待主治醫師批改", value: pendingHostReview, color: "text-purple-700" },
            { label: "待科部主任複簽", value: pendingChiefSign, color: "text-orange-700" },
            { label: "已完成複簽結案", value: completedCount, color: "text-emerald-700" },
          ].map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="text-xs font-medium text-slate-500">{kpi.label}</div>
              <div className={`mt-1 text-2xl font-bold ${kpi.color}`}>{kpi.value}</div>
            </div>
          ))}
        </div>

        {activeTab === "CALENDAR" && (
          <ScheduleCalendar
            year={year}
            month={month}
            sessions={sessions}
            staff={staff}
            rules={rules}
            conflicts={conflicts}
            onMonthChange={(y, m) => {
              setYear(y);
              setMonth(m);
            }}
            onRefresh={loadData}
          />
        )}

        {activeTab === "RULES" && (
          <CourseRulesManager rules={rules} staff={staff} onRefresh={loadData} />
        )}

        {activeTab === "TRACKING" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  {year} 年 {month} 月 — 作業簽核進度、獨立專屬連結與檔案下載
                </h2>
                <p className="text-xs text-slate-500">
                  現場 QR 簽到、平板傳閱簽名、學員作業、主治醫師紅字批改與科部主任複簽皆為<strong>完全獨立網址</strong>，互不可見。
                </p>
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="ALL">全部 {rules.length || MEETING_TYPE_LIST.length} 種課程</option>
                {(rules.length > 0 ? rules.map((r) => getMeetingConfig(r.type, rules)) : MEETING_TYPE_LIST).map((m) => (
                  <option key={m.type} value={m.type}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                    <th className="px-3 py-3">日期／時段</th>
                    <th className="px-3 py-3">課程名稱</th>
                    <th className="px-3 py-3">主持／報告者</th>
                    <th className="px-3 py-3">狀態</th>
                    <th className="px-3 py-3">獨立專屬連結（互不可見）</th>
                    <th className="px-3 py-3 text-right">下載檔案</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.map((s) => {
                    const cfg = getMeetingConfig(s.type, rules);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600">
                          <div className="font-semibold text-slate-800">{s.date}</div>
                          <div>
                            {s.startTime}-{s.endTime}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-xs font-bold ${cfg.colorBg} ${cfg.colorText} ${cfg.colorBorder}`}
                          >
                            {s.title}
                          </span>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            簽到 {s.attendances.length} 人 · 現場PIN: <code>{s.signInPin || "-"}</code>
                          </div>
                        </td>
                        <td className="px-3 py-3 text-xs">
                          <div>
                            主持：<strong>{s.hostName}</strong>
                          </div>
                          {s.presenterName && (
                            <div className="text-slate-500">專師：{s.presenterName}</div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              STATUS_LABELS[s.status].color
                            }`}
                          >
                            {s.status === "COMPLETED" && <CheckCircle2 className="h-3 w-3" />}
                            {STATUS_LABELS[s.status].label}
                          </span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1">
                            <Link
                              href={`/sessions/${s.id}`}
                              className="rounded bg-sky-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                            >
                              教研管理
                            </Link>
                            <Link
                              href={`/p/${s.accessToken}/signin`}
                              target="_blank"
                              className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                            >
                              <QrCode className="h-3 w-3 text-sky-600" />
                              QR簽到
                            </Link>
                            <Link
                              href={`/p/${s.accessToken}/kiosk`}
                              target="_blank"
                              className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-50"
                            >
                              <Tablet className="h-3 w-3 text-teal-600" />
                              平板傳閱
                            </Link>
                            <Link
                              href={`/p/${s.accessToken}/student`}
                              target="_blank"
                              className="rounded border border-indigo-200 bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700"
                            >
                              學員作業
                            </Link>
                            <Link
                              href={`/p/${s.accessToken}/teacher`}
                              target="_blank"
                              className="rounded border border-teal-200 bg-teal-50 px-2 py-1 text-[11px] font-medium text-teal-700"
                            >
                              醫師批改
                            </Link>
                            <Link
                              href={`/p/${s.accessToken}/chief`}
                              target="_blank"
                              className="rounded border border-orange-200 bg-orange-50 px-2 py-1 text-[11px] font-medium text-orange-800"
                            >
                              主任複簽
                            </Link>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <a
                              href={`/api/export?format=pdf&sessionId=${s.id}`}
                              className="inline-flex items-center gap-0.5 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-700"
                            >
                              <FileText className="h-3 w-3" />
                              PDF
                            </a>
                            <a
                              href={`/api/export?format=xlsx&sessionId=${s.id}`}
                              className="inline-flex items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-medium text-emerald-700"
                            >
                              <FileSpreadsheet className="h-3 w-3" />
                              Excel
                            </a>
                            <a
                              href={`/api/export?format=docx&sessionId=${s.id}`}
                              className="rounded border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-700"
                            >
                              Word
                            </a>
                            <a
                              href={`/api/export?format=pptx&sessionId=${s.id}`}
                              className="inline-flex items-center gap-0.5 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800"
                            >
                              <Presentation className="h-3 w-3" />
                              PPT
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredSessions.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        本月尚無符合條件的課程，請先到「排課月曆」點擊「一鍵自動排課」。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "ROSTER" && (
          <RosterGrid staff={staff} rules={rules} onRefresh={loadData} />
        )}

        {activeTab === "INTEGRATION" && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-800">
                HIS 系統整合介面（大千綜合醫院院內部署就緒）
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                <li><strong>住院名單串接</strong>：已預留 <code>his-adapter.ts</code> <code>fetchInpatientList()</code>，支援 3 日內住院與各科住院名單。</li>
                <li><strong>個案 Admission Note 匯入</strong>：已新增 <code>fetchAdmissionNote()</code> 與單場會議 Admission Note 欄位，試用期可一鍵匯入範例或手動貼上/上傳 PDF，院內部署後自動帶入。</li>
                <li><strong>主治醫師 HIS 電子手繪簽名檔</strong>：每位醫師已預留 <code>signatureImageUrl</code> 欄位，課後點擊「一鍵補簽主治醫師」即自動套用。</li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-800">
                防代簽安全機制（預防學生互傳連結不出席卻簽到）
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                <li><strong>現場 4 碼動態驗證碼 (PIN)</strong>：教研部可於會議室投影或口頭公布，並隨時一鍵刷新；沒到現場的人即使拿到連結也無法通過驗證。</li>
                <li><strong>單一手機裝置鎖定 (Device Lock)</strong>：同一支手機在一場會議中僅能為 1 位學員簽到，杜絕現場一人幫多名缺席同學代簽。</li>
                <li><strong>簽到時間窗開關</strong>：教研部可一鍵截止簽到，點名結束後連結自動鎖定。</li>
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
