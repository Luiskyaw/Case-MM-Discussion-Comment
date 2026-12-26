"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  ClipboardEdit,
  FileText,
  GraduationCap,
  ShieldAlert,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import {
  MEETING_TYPES,
  MeetingSession,
  STATUS_LABELS,
  StaffMember,
} from "@/types/mededu";
import { hospitalAiAdapter } from "@/lib/integrations/ai-adapter";
import SignaturePad from "@/components/SignaturePad";

export default function PublicWorkAndReviewPage() {
  const params = useParams();
  const token = params.token as string;

  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [roleView, setRoleView] = useState<"STUDENT" | "TEACHER">("STUDENT");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  // Student fields
  const [authorName, setAuthorName] = useState("");
  const [discussionText, setDiscussionText] = useState("");
  const [mmCategory, setMmCategory] = useState<"" | "MORTALITY" | "MORBIDITY">("");
  const [mmRootCause, setMmRootCause] = useState("");
  const [mmImprovement, setMmImprovement] = useState("");

  // Teacher fields
  const [journalTitle, setJournalTitle] = useState("");
  const [articleTitle, setArticleTitle] = useState("");
  const [journalDate, setJournalDate] = useState("");
  const [presenterId, setPresenterId] = useState("");
  const [hostComment, setHostComment] = useState("");
  const [hostRating, setHostRating] = useState("優");
  const [hostSignature, setHostSignature] = useState("");

  const load = useCallback(async () => {
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions/${token}`),
      fetch("/api/staff"),
    ]);
    if (sesRes.ok) {
      const d = await sesRes.json();
      const s: MeetingSession = d.session;
      setSession(s);
      setAuthorName(s.discussionAuthorName || s.presenterName || "");
      setDiscussionText(s.discussionText || "");
      setMmCategory(s.mmCategory || "");
      setMmRootCause(s.mmRootCause || "");
      setMmImprovement(s.mmImprovement || "");
      setJournalTitle(s.journalTitle || "");
      setArticleTitle(s.articleTitle || "");
      setJournalDate(s.journalDate || "");
      setPresenterId(s.presenterId || "");
      setHostComment(s.hostComment || "");
      setHostRating(s.hostRating || "優");
      setHostSignature(s.hostSignatureData || "");
    }
    if (stRes.ok) {
      const d = await stRes.json();
      setStaff(d.staff || []);
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 4000);
  };

  const applyAiOutline = () => {
    if (!session) return;
    const tpl = hospitalAiAdapter.generateDiscussionTemplate({
      meetingType: session.type,
      diagnosis: session.patientDiagnosis,
      journalTitle: `${session.journalTitle} ${session.articleTitle}`.trim(),
    });
    setDiscussionText((prev) => (prev ? `${prev}\n\n${tpl}` : tpl));
  };

  const submitStudentWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setSaving(true);
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _mode: "SUBMIT_DISCUSSION",
        discussionAuthorName: authorName,
        discussionText,
        mmCategory,
        mmRootCause,
        mmImprovement,
      }),
    });
    setSaving(false);
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      notify("作業 Discussion 已成功繳交至雲端，將通知教研部附加病歷摘要並送交主持醫師批改！");
    }
  };

  const selectCase = async (candidateId: string) => {
    if (!session) return;
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _mode: "SELECT_CASE", candidateId }),
    });
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      notify("已完成今日選案！");
    }
  };

  const saveJournalAssign = async () => {
    if (!session) return;
    const chosen = staff.find((s) => s.id === presenterId);
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _mode: "JOURNAL_ASSIGN",
        journalTitle,
        articleTitle,
        journalDate,
        presenterId: chosen?.id || null,
        presenterName: chosen?.name || "",
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      notify("已儲存期刊選擇與指派報告專師！");
    }
  };

  const submitTeacherReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setSaving(true);
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _mode: "HOST_REVIEW",
        hostComment,
        hostRating,
        hostSignatureData: hostSignature,
        mmRootCause,
        mmImprovement,
      }),
    });
    setSaving(false);
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      notify("批改 Comment 與電子核章已完成並存檔結案！");
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-500">載入作業系統中...</div>;
  }
  if (!session) {
    return <div className="p-10 text-center text-rose-600">無效的作業連結，請洽詢教研部。</div>;
  }

  const cfg = MEETING_TYPES[session.type];

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="bg-sky-700 px-4 py-5 text-white">
        <div className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
              教研部電子作業與批改系統
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-sky-800">
              {STATUS_LABELS[session.status].label}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{session.title}</h1>
          <p className="mt-1 text-sm text-sky-100">
            {session.date} · {session.startTime}-{session.endTime} · {session.location} · 主持醫師：{session.hostName}
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {session.isConfidential && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            本場次為機密品質改善會議（M&M），內容僅供院內檢討與教學使用。
          </div>
        )}

        {/* Role Switcher */}
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setRoleView("STUDENT")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
              roleView === "STUDENT"
                ? "bg-sky-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <GraduationCap className="h-4 w-4" />
            學員身分（專師 / 住院醫師繳交作業）
          </button>
          <button
            type="button"
            onClick={() => setRoleView("TEACHER")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
              roleView === "TEACHER"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Stethoscope className="h-4 w-4" />
            老師身分（主治醫師選案 / 批改）
          </button>
        </div>

        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            {feedback}
          </div>
        )}

        {/* Case / Journal Summary Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
          <div className="font-bold text-slate-800">本場討論個案／期刊資訊</div>
          {cfg.workflowModel === "JOURNAL" ? (
            <div className="mt-2 space-y-1 text-slate-600">
              <div>期刊名稱：<strong>{session.journalTitle || "待主持醫師指定"}</strong> ({session.journalDate})</div>
              <div>論文標題：{session.articleTitle || "待填"}</div>
              <div>指派報告專師：{session.presenterName || "待指派"}</div>
            </div>
          ) : cfg.workflowModel === "LECTURE" ? (
            <div className="mt-2 space-y-1 text-slate-600">
              <div>演講主題：<strong>{session.lectureTopic || "待確認"}</strong></div>
              <div>演講者：{session.hostName} {session.speakerAffiliation}</div>
            </div>
          ) : (
            <div className="mt-2 grid gap-2 text-slate-600 sm:grid-cols-3">
              <div>病歷號：<strong>{session.patientChartNo || "待選案"}</strong></div>
              <div>床號：<strong>{session.patientBedNo || "待選案"}</strong></div>
              <div>診斷：<strong>{session.patientDiagnosis || "待選案"}</strong></div>
            </div>
          )}
        </div>

        {/* STUDENT VIEW */}
        {roleView === "STUDENT" && (
          <form
            onSubmit={submitStudentWork}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
                <ClipboardEdit className="h-5 w-5 text-sky-600" />
                撰寫與繳交 Discussion
              </h2>
              <button
                type="button"
                onClick={applyAiOutline}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                套用結構化討論大綱
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                撰寫人姓名（專科護理師／住院醫師）*
              </label>
              <input
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="例如：張雅婷 NP"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                Discussion 討論內容 *
              </label>
              <textarea
                required
                rows={10}
                value={discussionText}
                onChange={(e) => setDiscussionText(e.target.value)}
                placeholder="請輸入個案討論、文獻重點或臨床照護反思..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-sky-500 focus:outline-none"
              />
            </div>

            {session.type === "MM_CONFERENCE" && (
              <div className="space-y-3 rounded-xl border border-rose-200 bg-rose-50/50 p-4">
                <div className="text-xs font-bold text-rose-800">M&M 死亡併發症檢討欄位</div>
                <div className="flex gap-4 text-sm">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="mmCat"
                      checked={mmCategory === "MORBIDITY"}
                      onChange={() => setMmCategory("MORBIDITY")}
                    />
                    併發症 (Morbidity)
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="radio"
                      name="mmCat"
                      checked={mmCategory === "MORTALITY"}
                      onChange={() => setMmCategory("MORTALITY")}
                    />
                    死亡 (Mortality)
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={mmRootCause}
                  onChange={(e) => setMmRootCause(e.target.value)}
                  placeholder="原因分析與關鍵檢討點..."
                  className="w-full rounded-lg border border-rose-200 bg-white p-2.5 text-sm"
                />
                <textarea
                  rows={2}
                  value={mmImprovement}
                  onChange={(e) => setMmImprovement(e.target.value)}
                  placeholder="具體品質改善對策與追蹤方式..."
                  className="w-full rounded-lg border border-rose-200 bg-white p-2.5 text-sm"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-sky-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-sky-700 disabled:opacity-50"
            >
              {saving ? "雲端儲存中..." : "正式繳交 Discussion 至雲端"}
            </button>
          </form>
        )}

        {/* TEACHER VIEW */}
        {roleView === "TEACHER" && (
          <div className="space-y-5">
            {/* Morning/Case: Pick Case from Inpatient List */}
            {cfg.workflowModel === "CASE" && session.inpatients.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-base font-bold text-slate-800">
                  1. 當天早上選案（從前一日住院名單勾選）
                </h2>
                <div className="mt-3 space-y-2">
                  {session.inpatients.map((inp) => (
                    <div
                      key={inp.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                        inp.selected
                          ? "border-emerald-400 bg-emerald-50"
                          : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <div>
                        <span className="font-mono font-bold text-slate-900">{inp.chartNo}</span>
                        <span className="ml-2 rounded bg-white px-1.5 py-0.5 font-semibold">
                          床號 {inp.bedNo}
                        </span>
                        <span className="ml-2 text-slate-500">住院 {inp.admitDays} 天 · 主治:{inp.attendingName}</span>
                        <div className="mt-1 text-sm font-medium text-slate-800">{inp.diagnosis}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => selectCase(inp.id)}
                        className={`rounded-lg px-3 py-1.5 font-semibold ${
                          inp.selected
                            ? "bg-emerald-600 text-white"
                            : "bg-sky-600 text-white hover:bg-sky-700"
                        }`}
                      >
                        {inp.selected ? "✓ 已選定" : "挑選此個案"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Journal Club: Pick Journal & Assign NP */}
            {cfg.workflowModel === "JOURNAL" && (
              <div className="space-y-3 rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
                <h2 className="flex items-center gap-2 text-base font-bold text-amber-900">
                  <BookOpen className="h-5 w-5" />
                  1. 挑選近半年～一年期刊並指派專師報告
                </h2>
                <div className="grid gap-3 text-sm sm:grid-cols-2">
                  <input
                    value={journalTitle}
                    onChange={(e) => setJournalTitle(e.target.value)}
                    placeholder="期刊名稱（如 NEJM / Lancet）"
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    value={journalDate}
                    onChange={(e) => setJournalDate(e.target.value)}
                    placeholder="出版年月（如 2026-09）"
                    className="rounded-lg border border-slate-300 px-3 py-2"
                  />
                  <input
                    value={articleTitle}
                    onChange={(e) => setArticleTitle(e.target.value)}
                    placeholder="論文標題"
                    className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2"
                  />
                  <select
                    value={presenterId}
                    onChange={(e) => setPresenterId(e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 sm:col-span-2"
                  >
                    <option value="">選擇指派報告的專科護理師 (NP)...</option>
                    {staff
                      .filter((s) => s.role === "NP" || s.role === "RESIDENT")
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} ({s.subspecialty})
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={saveJournalAssign}
                  className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-700"
                >
                  儲存期刊與指派專師
                </button>
              </div>
            )}

            {/* Review Student Discussion + Case Summary */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
                <FileText className="h-5 w-5 text-sky-600" />
                2. 檢視學員 Discussion 與病歷摘要
              </h2>
              <div className="rounded-lg bg-slate-50 p-4 text-sm">
                <div className="mb-1 text-xs font-semibold text-slate-500">
                  撰寫學員：{session.discussionAuthorName || "尚未繳交"}
                </div>
                <div className="whitespace-pre-wrap leading-relaxed text-slate-800">
                  {session.discussionText || "（學員尚未繳交 Discussion）"}
                </div>
              </div>
              {(session.caseSummaryText || session.caseSummaryFileName) && (
                <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3 text-xs text-sky-900">
                  <div className="font-bold">教研部附加病歷摘要：</div>
                  {session.caseSummaryText && <p className="mt-1 whitespace-pre-wrap">{session.caseSummaryText}</p>}
                  {session.caseSummaryFileData && (
                    <a
                      href={session.caseSummaryFileData}
                      download={session.caseSummaryFileName || "case-summary.pdf"}
                      className="mt-2 inline-block rounded bg-sky-600 px-3 py-1 font-semibold text-white"
                    >
                      下載檢視附加病歷摘要 PDF ({session.caseSummaryFileName})
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Teacher Comment & Signature */}
            <form
              onSubmit={submitTeacherReview}
              className="space-y-4 rounded-xl border border-teal-200 bg-white p-5 shadow-sm"
            >
              <h2 className="text-base font-bold text-teal-900">
                3. 主持醫師填寫 Comment、評核與電子核章
              </h2>

              <div className="flex flex-wrap items-center gap-3 text-sm">
                <span className="font-semibold text-slate-700">評核等第：</span>
                {["優", "良", "可", "需補充修正"].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setHostRating(r)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold ${
                      hostRating === r
                        ? "border-teal-600 bg-teal-600 text-white"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  主持醫師講評與批改意見 (Comment) *
                </label>
                <textarea
                  required
                  rows={5}
                  value={hostComment}
                  onChange={(e) => setHostComment(e.target.value)}
                  placeholder="請輸入對本次個案／文獻討論的專業講評與臨床回饋..."
                  className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-teal-500 focus:outline-none"
                />
              </div>

              <SignaturePad
                value={hostSignature}
                onChange={setHostSignature}
                height={130}
                label="主持醫師電子核章簽名"
              />

              <button
                type="submit"
                disabled={saving}
                className="w-full rounded-xl bg-teal-600 py-3 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
              >
                {saving ? "儲存批改中..." : "送出 Comment 並完成批改結案"}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
