"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  BookOpen,
  CheckCircle2,
  Edit3,
  FileText,
  Stethoscope,
} from "lucide-react";
import {
  getMeetingConfig,
  HOSPITAL_NAME,
  MeetingSession,
  STATUS_LABELS,
  StaffMember,
} from "@/types/mededu";
import { computeTextDiff } from "@/lib/diff";
import SignaturePad from "@/components/SignaturePad";

export default function IndependentTeacherReviewPage() {
  const params = useParams();
  const token = params.token as string;

  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const [journalTitle, setJournalTitle] = useState("");
  const [articleTitle, setArticleTitle] = useState("");
  const [journalDate, setJournalDate] = useState("");
  const [presenterId, setPresenterId] = useState("");

  const [teacherRevisedText, setTeacherRevisedText] = useState("");
  const [hostComment, setHostComment] = useState("");
  const [hostRating, setHostRating] = useState("優");
  const [hostSignature, setHostSignature] = useState("");

  const load = useCallback(async () => {
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions/${token}`),
      fetch("/api/staff"),
    ]);
    if (sesRes.ok) {
      const s: MeetingSession = (await sesRes.json()).session;
      setSession(s);
      setJournalTitle(s.journalTitle || "");
      setArticleTitle(s.articleTitle || "");
      setJournalDate(s.journalDate || "");
      setPresenterId(s.presenterId || "");
      setTeacherRevisedText(s.teacherRevisedText || s.discussionText || "");
      setHostComment(s.hostComment || "");
      setHostRating(s.hostRating || "優");
      setHostSignature(s.hostSignatureData || "");
    }
    if (stRes.ok) setStaff((await stRes.json()).staff || []);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const diffSegments = useMemo(() => {
    if (!session) return [];
    return computeTextDiff(session.discussionText || "", teacherRevisedText);
  }, [session, teacherRevisedText]);

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(""), 4500);
  };

  const selectCase = async (candidateId: string) => {
    if (!session) return;
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _mode: "SELECT_CASE", candidateId }),
    });
    if (res.ok) {
      setSession((await res.json()).session);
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
      setSession((await res.json()).session);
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
        teacherRevisedText,
        hostComment,
        hostRating,
        hostSignatureData: hostSignature,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setSession((await res.json()).session);
      notify("主治醫師批改、修訂紅字與核章已完成！現可交由科部主任進行複簽，且學員已可檢視（不可再修改）。");
    }
  };

  if (loading) return <div className="p-10 text-center text-slate-500">載入主治醫師批改頁中...</div>;
  if (!session) return <div className="p-10 text-center text-rose-600">無效的老師批改連結</div>;

  const cfg = getMeetingConfig(session.type);

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="bg-teal-700 px-4 py-5 text-white shadow">
        <div className="mx-auto max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
              <Stethoscope className="h-3.5 w-3.5" />
              {HOSPITAL_NAME} · 主治醫師選案與批改專屬連結
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-teal-800">
              {STATUS_LABELS[session.status].label}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{session.title}</h1>
          <p className="mt-1 text-xs text-teal-100">
            {session.date} · {session.startTime}-{session.endTime} · {session.location} · 主持醫師：{session.hostName}
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-5">
        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            {feedback}
          </div>
        )}

        {/* Pick Case */}
        {cfg.workflowModel === "CASE" && session.inpatients.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              一、從住院名單挑選今日討論個案
            </h2>
            <div className="mt-3 space-y-2">
              {session.inpatients.map((inp) => (
                <div
                  key={inp.id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-xs ${
                    inp.selected ? "border-emerald-400 bg-emerald-50" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div>
                    <span className="font-mono font-bold text-slate-900">{inp.chartNo}</span>
                    <span className="ml-2 rounded bg-white px-1.5 py-0.5 font-semibold">
                      床號 {inp.bedNo}
                    </span>
                    <span className="ml-2 text-slate-500">
                      住院 {inp.admitDays} 天 · 主治:{inp.attendingName}
                    </span>
                    <div className="mt-1 text-sm font-medium text-slate-800">{inp.diagnosis}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => selectCase(inp.id)}
                    className={`rounded-lg px-3 py-1.5 font-semibold ${
                      inp.selected ? "bg-emerald-600 text-white" : "bg-teal-600 text-white hover:bg-teal-700"
                    }`}
                  >
                    {inp.selected ? "✓ 已選定" : "挑選此案"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Journal Assign */}
        {cfg.workflowModel === "JOURNAL" && (
          <div className="space-y-3 rounded-xl border border-amber-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-amber-900">
              <BookOpen className="h-5 w-5" />
              一、挑選近 1～2 年期刊並指派專師報告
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
                placeholder="出版年月（如 2026-08）"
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
                <option value="">選擇指派報告的專科護理師...</option>
                {staff
                  .filter((s) => s.active && (s.role === "NP" || s.role === "RESIDENT"))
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

        {/* Reference: Admission Note & Case Summary */}
        {(session.admissionNoteText || session.caseSummaryText || session.caseSummaryFileName) && (
          <div className="space-y-3 rounded-xl border border-sky-200 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-sky-900">
              <FileText className="h-5 w-5" />
              二、HIS Admission Note 與教研部病歷摘要
            </h2>
            {session.admissionNoteText && (
              <div className="rounded-lg bg-sky-50/70 p-3 text-xs">
                <div className="font-bold text-sky-900">Admission Note：</div>
                <div className="mt-1 max-h-44 overflow-y-auto whitespace-pre-wrap text-slate-700">
                  {session.admissionNoteText}
                </div>
              </div>
            )}
            {session.caseSummaryText && (
              <div className="rounded-lg bg-slate-50 p-3 text-xs">
                <div className="font-bold text-slate-700">病歷摘要備註：</div>
                <div className="mt-1 whitespace-pre-wrap text-slate-700">{session.caseSummaryText}</div>
              </div>
            )}
            {session.caseSummaryFileData && (
              <a
                href={session.caseSummaryFileData}
                download={session.caseSummaryFileName || "case-summary.pdf"}
                className="inline-block rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white"
              >
                下載檢視病歷摘要 PDF ({session.caseSummaryFileName})
              </a>
            )}
          </div>
        )}

        {/* #6 Teacher Edit Student Discussion with Live Color Diff! */}
        <form onSubmit={submitTeacherReview} className="space-y-5">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Edit3 className="h-5 w-5 text-rose-600" />
                三、批改與修改學員 Discussion（即時不同顏色標示老師修訂內容）
              </h2>
              <span className="text-xs text-slate-500">
                學員：{session.discussionAuthorName || "尚未繳交"}
              </span>
            </div>

            {session.studentSignatureData && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>學員已簽名：</span>
                <img
                  src={session.studentSignatureData}
                  alt="Student sig"
                  className="h-9 rounded border bg-slate-50 px-2"
                />
              </div>
            )}

            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  直接修改學員內容（老師編輯區）
                </label>
                <textarea
                  rows={11}
                  value={teacherRevisedText}
                  onChange={(e) => setTeacherRevisedText(e.target.value)}
                  placeholder="可直接修改學員原本的文字，右側將即時用紅字／藍底高亮顯示您修改的地方..."
                  className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-teal-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 flex items-center justify-between text-xs font-bold text-rose-700">
                  <span>批改差異即時預覽（學員端檢視畫面）</span>
                  <span className="text-[10px] font-normal text-slate-500">
                    紅刪除線=刪 ／ 藍底紅字=老師改
                  </span>
                </label>
                <div className="h-[268px] overflow-y-auto whitespace-pre-wrap rounded-lg border border-rose-200 bg-rose-50/30 p-3 text-sm leading-relaxed">
                  {diffSegments.map((seg, idx) =>
                    seg.type === "equal" ? (
                      <span key={idx} className="text-slate-800">
                        {seg.text}
                      </span>
                    ) : seg.type === "del" ? (
                      <span key={idx} className="bg-rose-100 text-rose-700 line-through">
                        {seg.text}
                      </span>
                    ) : (
                      <span
                        key={idx}
                        className="rounded bg-blue-100 px-0.5 font-bold text-rose-700"
                      >
                        {seg.text}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-xl border border-teal-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-teal-900">
              四、主治醫師講評 (Comment)、評核與電子核章
            </h2>

            <div className="flex flex-wrap items-center gap-2 text-sm">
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

            <textarea
              required
              rows={4}
              value={hostComment}
              onChange={(e) => setHostComment(e.target.value)}
              placeholder="請填寫對本次個案／期刊討論之主治醫師講評與臨床建議..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-teal-500 focus:outline-none"
            />

            <SignaturePad
              value={hostSignature}
              onChange={setHostSignature}
              height={130}
              label="主治醫師批改核章簽名（完成後將送交科部主任複簽）"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-teal-600 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? "儲存批改中..." : "送出批改與 Comment（送科部主任複簽）"}
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
