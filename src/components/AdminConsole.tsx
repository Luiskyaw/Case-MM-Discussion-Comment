"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Cpu,
  Database,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Presentation,
  QrCode,
  ShieldAlert,
  Stethoscope,
  Users,
} from "lucide-react";
import {
  MEETING_TYPES,
  MeetingSession,
  STATUS_LABELS,
  StaffMember,
} from "@/types/mededu";
import { ConflictWarning } from "@/lib/scheduler";
import ScheduleCalendar from "./ScheduleCalendar";
import RosterGrid from "./RosterGrid";

export default function AdminConsole() {
  const now = new Date();
  const [authChecked, setAuthChecked] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);
  const [storageMode, setStorageMode] = useState<string>("LOCAL_JSON");
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("mededu2026");
  const [loginError, setLoginError] = useState("");

  const [activeTab, setActiveTab] = useState<"CALENDAR" | "TRACKING" | "ROSTER" | "INTEGRATION">("CALENDAR");
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [sessions, setSessions] = useState<MeetingSession[]>([]);
  const [conflicts, setConflicts] = useState<Record<string, ConflictWarning[]>>({});
  const [staff, setStaff] = useState<StaffMember[]>([]);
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
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions?month=${monthPrefix}`),
      fetch("/api/staff"),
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
        載入教研部系統中...
      </div>
    );
  }

  // Login Gate for Admin Console
  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-sky-50 via-white to-slate-100 p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-600 text-white shadow-md">
              <Stethoscope className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">教研部課程排課與作業控制台</h1>
              <p className="text-xs text-slate-500">Medical Education Scheduling & Assignment System</p>
            </div>
          </div>

          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <strong>雲端試用個資提醒：</strong>
            本階段請使用去識別化測試病歷號（如 DEMO-8801），待正式部署於醫院院內機房後再串接真實 HIS 資料。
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
            預設試用帳密：<code className="rounded bg-slate-100 px-1.5 py-0.5">admin</code> /{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5">mededu2026</code>
            <div className="mt-2">
              醫師與專師無需登入，直接開啟教研部提供之專屬作業／簽到連結即可使用。
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Stats
  const totalCount = sessions.length;
  const pendingCase = sessions.filter((s) => s.status === "SCHEDULED" || s.status === "LIST_READY").length;
  const pendingDiscussion = sessions.filter((s) => s.status === "CASE_SELECTED").length;
  const pendingReview = sessions.filter(
    (s) => s.status === "DISCUSSION_SUBMITTED" || s.status === "SUMMARY_ATTACHED"
  ).length;
  const completedCount = sessions.filter((s) => s.status === "COMPLETED").length;

  const filteredSessions = sessions.filter(
    (s) => filterType === "ALL" || s.type === filterType
  );

  return (
    <div className="min-h-screen bg-slate-50 pb-12">
      {/* Top Warning Banner */}
      <div className="bg-amber-500 px-4 py-1.5 text-center text-xs font-medium text-white">
        <ShieldAlert className="mr-1.5 inline h-3.5 w-3.5" />
        雲端試用模式：請使用去識別化測試資料（切勿上傳真實病人姓名與完整身分證），系統已預留院內 Docker / HIS / AI 串接介面。
      </div>

      {/* Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-600 text-white shadow-sm">
              <Stethoscope className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                教研部課程「自動排課」與「作業簽核」控制台
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>涵蓋 7 大醫院教學會議</span>
                <span>·</span>
                <span className="inline-flex items-center gap-1 rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-700">
                  <Database className="h-3 w-3" />
                  {storageMode === "POSTGRES" ? "PostgreSQL 雲端/院內資料庫" : "本地試用資料庫（設定 DATABASE_URL 即切換 PostgreSQL）"}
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
            { id: "CALENDAR", label: "排課行事曆與手動調課", icon: CalendarDays },
            { id: "TRACKING", label: "作業進度／專屬連結／檔案匯出", icon: ClipboardList },
            { id: "ROSTER", label: "醫師與專師名單／喜好設定", icon: Users },
            { id: "INTEGRATION", label: "院內 HIS / AI 系統整合架構", icon: Cpu },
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
            { label: "待選案/待排定", value: pendingCase, color: "text-sky-700" },
            { label: "待學員繳交", value: pendingDiscussion, color: "text-amber-700" },
            { label: "待附摘要/批改", value: pendingReview, color: "text-purple-700" },
            { label: "已批改結案", value: completedCount, color: "text-emerald-700" },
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

        {/* Tab Content */}
        {activeTab === "CALENDAR" && (
          <ScheduleCalendar
            year={year}
            month={month}
            sessions={sessions}
            staff={staff}
            conflicts={conflicts}
            onMonthChange={(y, m) => {
              setYear(y);
              setMonth(m);
            }}
            onRefresh={loadData}
          />
        )}

        {activeTab === "TRACKING" && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div>
                <h2 className="text-lg font-bold text-slate-800">
                  {year} 年 {month} 月 — 作業繳交、電子簽到與四種格式匯出總覽
                </h2>
                <p className="text-xs text-slate-500">
                  點擊任一場次可管理住院名單、上傳病歷摘要 PDF、產生 QR Code 連結，或直接於右側下載 PDF / Excel / Word / PPT。
                </p>
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="ALL">全部 7 種會議類型</option>
                {Object.values(MEETING_TYPES).map((m) => (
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
                    <th className="px-4 py-3">日期／時段</th>
                    <th className="px-4 py-3">會議名稱</th>
                    <th className="px-4 py-3">主持／報告者</th>
                    <th className="px-4 py-3">進度狀態</th>
                    <th className="px-4 py-3">簽到</th>
                    <th className="px-4 py-3">快速操作連結</th>
                    <th className="px-4 py-3 text-right">下載檔案 (雲端歸檔)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSessions.map((s) => {
                    const cfg = MEETING_TYPES[s.type];
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                          <div className="font-semibold text-slate-800">{s.date}</div>
                          <div>
                            {s.startTime}-{s.endTime} · {s.location}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-xs font-bold ${cfg.colorBg} ${cfg.colorText} ${cfg.colorBorder}`}
                          >
                            {s.title}
                          </span>
                          {s.isConfidential && (
                            <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                              機密
                            </span>
                          )}
                          <div className="mt-0.5 max-w-[240px] truncate text-xs text-slate-500">
                            {s.patientChartNo
                              ? `病歷號 ${s.patientChartNo} (${s.patientBedNo}) ${s.patientDiagnosis}`
                              : s.journalTitle
                              ? `${s.journalTitle} - ${s.articleTitle}`
                              : s.lectureTopic || "尚未填寫個案/主題"}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <div>
                            主持：<strong>{s.hostName}</strong>
                          </div>
                          {s.presenterName && (
                            <div className="text-slate-500">報告/專師：{s.presenterName}</div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              STATUS_LABELS[s.status].color
                            }`}
                          >
                            {s.status === "COMPLETED" && <CheckCircle2 className="h-3 w-3" />}
                            {STATUS_LABELS[s.status].label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                          {s.attendances.length} 人
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            <Link
                              href={`/sessions/${s.id}`}
                              className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-700"
                            >
                              管理/選案
                            </Link>
                            <Link
                              href={`/p/${s.accessToken}/signin`}
                              target="_blank"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <QrCode className="h-3.5 w-3.5 text-sky-600" />
                              簽到頁
                            </Link>
                            <Link
                              href={`/p/${s.accessToken}/work`}
                              target="_blank"
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700 hover:bg-slate-50"
                            >
                              <ExternalLink className="h-3.5 w-3.5 text-indigo-600" />
                              作業/批改
                            </Link>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <a
                              href={`/api/export?format=pdf&sessionId=${s.id}`}
                              className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                              title="下載合併病歷摘要與簽到單之 PDF"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              PDF
                            </a>
                            <a
                              href={`/api/export?format=xlsx&sessionId=${s.id}`}
                              className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                              title="下載 Excel"
                            >
                              <FileSpreadsheet className="h-3.5 w-3.5" />
                              Excel
                            </a>
                            <a
                              href={`/api/export?format=docx&sessionId=${s.id}`}
                              className="inline-flex items-center gap-1 rounded border border-sky-200 bg-sky-50 px-2 py-1 text-xs font-medium text-sky-700 hover:bg-sky-100"
                              title="下載可編輯 Word (.docx)"
                            >
                              Word
                            </a>
                            <a
                              href={`/api/export?format=pptx&sessionId=${s.id}`}
                              className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100"
                              title="下載 PowerPoint (.pptx)"
                            >
                              <Presentation className="h-3.5 w-3.5" />
                              PPT
                            </a>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredSessions.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        本月尚無符合條件的課程，請先到「排課行事曆」點擊「一鍵自動排課」。
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "ROSTER" && (
          <RosterGrid staff={staff} onRefresh={loadData} />
        )}

        {activeTab === "INTEGRATION" && (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-800">
                第一階段：雲端試用部署（GitHub + Vercel + Supabase）
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                <li>專案已內建完整 <code>prisma/schema.prisma</code>（PostgreSQL）。</li>
                <li>推送至 GitHub 後，於 Vercel 匯入並設定 <code>DATABASE_URL</code>（Supabase PostgreSQL）即可上線試用。</li>
                <li>未設定資料庫前亦可於本機直接啟動，系統會自動啟用本地試用資料庫與 7 大會議範例資料。</li>
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-800">
                第二階段：醫院院內 AI 與 HIS 系統整合
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-slate-600">
                <li><strong>地端容器化部署：</strong>已提供 <code>Dockerfile</code> 與 <code>docker-compose.yml</code>，可直接於院內伺服器離線運行。</li>
                <li><strong>HIS 住院名單與病歷摘要串接：</strong>已預留 <code>src/lib/integrations/his-adapter.ts</code> 介面，未來替換為院內 HIS REST/HL7 API 即可自動抓取 3 日內住院名單。</li>
                <li><strong>院內 AI 系統整合：</strong>已預留 <code>src/lib/integrations/ai-adapter.ts</code> 介面，可串接院內本地 LLM 協助生成病歷摘要與討論大綱。</li>
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
