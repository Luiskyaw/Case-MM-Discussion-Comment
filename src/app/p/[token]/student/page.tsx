"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import {
  CheckCircle2,
  ClipboardEdit,
  FileText,
  GraduationCap,
  Lock,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  getMeetingConfig,
  HOSPITAL_NAME,
  MeetingSession,
  STATUS_LABELS,
} from "@/types/mededu";
import { hospitalAiAdapter } from "@/lib/integrations/ai-adapter";
import { computeTextDiff } from "@/lib/diff";
import SignaturePad from "@/components/SignaturePad";

export default function IndependentStudentWorkPage() {
  const params = useParams();
  const token = params.token as string;

  const [session, setSession] = useState<MeetingSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [authorName, setAuthorName] = useState("");
  const [discussionText, setDiscussionText] = useState("");
  const [studentSig, setStudentSig] = useState("");
  const [mmCategory, setMmCategory] = useState<"" | "MORTALITY" | "MORBIDITY">("");
  const [mmRootCause, setMmRootCause] = useState("");
  const [mmImprovement, setMmImprovement] = useState("");

  const load = useCallback(async () => {
    const res = await fetch(`/api/sessions/${token}`);
    if (res.ok) {
      const s: MeetingSession = (await res.json()).session;
      setSession(s);
      setAuthorName(s.discussionAuthorName || s.presenterName || "");
      setDiscussionText(s.discussionText || "");
      setStudentSig(s.studentSignatureData || "");
      setMmCategory(s.mmCategory || "");
      setMmRootCause(s.mmRootCause || "");
      setMmImprovement(s.mmImprovement || "");
    }
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const teacherGraded = Boolean(
    session &&
      (session.hostReviewedAt ||
        session.status === "HOST_REVIEWED" ||
        session.status === "COMPLETED")
  );

  const diffSegments = useMemo(() => {
    if (!session || !teacherGraded || !session.teacherRevisedText) return [];
    return computeTextDiff(session.discussionText || "", session.teacherRevisedText);
  }, [session, teacherGraded]);

  const applyOutline = () => {
    if (!session) return;
    const tpl = hospitalAiAdapter.generateDiscussionTemplate({
      meetingType: session.type,
      diagnosis: session.patientDiagnosis,
      journalTitle: `${session.journalTitle} ${session.articleTitle}`.trim(),
    });
    setDiscussionText((prev) => (prev ? `${prev}\n\n${tpl}` : tpl));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setErrorMsg("");
    if (!studentSig) {
      setErrorMsg("請於下方完成「學員手寫簽名」後再送出作業！");
      return;
    }
    setSaving(true);
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _mode: "SUBMIT_DISCUSSION",
        discussionAuthorName: authorName,
        discussionText,
        studentSignatureData: studentSig,
        mmCategory,
        mmRootCause,
        mmImprovement,
      }),
    });
    const d = await res.json();
    setSaving(false);
    if (res.ok) {
      setSession(d.session);
      setFeedback("Discussion 與學員簽名已成功繳交至雲端！待主治醫師批改完成後，您可於此連結檢視老師的紅字修訂與講評。");
    } else {
      setErrorMsg(d.error || "繳交失敗");
    }
  };

  if (loading) return <div className="p-10 text-center text-slate-500">載入學員作業頁中...</div>;
  if (!session) return <div className="p-10 text-center text-rose-600">無效的學員作業連結</div>;

  const cfg = getMeetingConfig(session.type);

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="bg-indigo-700 px-4 py-5 text-white shadow">
        <div className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
              <GraduationCap className="h-3.5 w-3.5" />
              {HOSPITAL_NAME} · 學員作業繳交專屬連結（專師／住院醫師）
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-indigo-800">
              {STATUS_LABELS[session.status].label}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{session.title}</h1>
          <p className="mt-1 text-xs text-indigo-100">
            {session.date} · {session.startTime}-{session.endTime} · {session.location} · 主持醫師：{session.hostName}
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {session.isConfidential && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            本場次為機密 M&M 品質改善會議，內容僅供院內教學檢討使用。
          </div>
        )}

        {/* Case / Journal & Admission Note Reference */}
        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-sm">
          <div className="font-bold text-slate-800">本場個案／期刊資訊</div>
          {cfg.workflowModel === "JOURNAL" ? (
            <div className="space-y-1 text-slate-600">
              <div>期刊：<strong>{session.journalTitle || "待指定"}</strong> ({session.journalDate})</div>
              <div>論文標題：{session.articleTitle || "待填"}</div>
            </div>
          ) : (
            <div className="grid gap-2 text-slate-600 sm:grid-cols-3">
              <div>病歷號：<strong>{session.patientChartNo || "待選案"}</strong></div>
              <div>床號：<strong>{session.patientBedNo || "待選案"}</strong></div>
              <div>診斷：<strong>{session.patientDiagnosis || "待選案"}</strong></div>
            </div>
          )}

          {session.admissionNoteText && (
            <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3 text-xs">
              <div className="mb-1 flex items-center gap-1 font-bold text-sky-900">
                <FileText className="h-3.5 w-3.5" />
                HIS 個案 Admission Note 參考：
              </div>
              <div className="max-h-44 overflow-y-auto whitespace-pre-wrap text-slate-700">
                {session.admissionNoteText}
              </div>
            </div>
          )}
        </div>

        {/* LOCKED READ-ONLY RESULT AFTER TEACHER GRADES (#6) */}
        {teacherGraded ? (
          <div className="space-y-5">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-900">
              <Lock className="h-5 w-5 shrink-0 text-emerald-700" />
              主治醫師已完成批改！以下為老師的修訂內容與講評（批改後已鎖定，學員僅供檢視不可修改）。
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">
                  老師批改後之 Discussion（不同顏色標示修訂差異）
                </h2>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="rounded bg-rose-100 px-1.5 py-0.5 text-rose-700 line-through">
                    紅字刪除線：老師刪除
                  </span>
                  <span className="rounded bg-blue-100 px-1.5 py-0.5 font-bold text-blue-800">
                    藍底紅字：老師新增／修改
                  </span>
                </div>
              </div>
              <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed">
                {diffSegments.length > 0
                  ? diffSegments.map((seg, idx) =>
                      seg.type === "equal" ? (
                        <span key={idx} className="text-slate-800">
                          {seg.text}
                        </span>
                      ) : seg.type === "del" ? (
                        <span
                          key={idx}
                          className="bg-rose-100 text-rose-700 line-through"
                        >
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
                    )
                  : session.discussionText}
              </div>

              {session.studentSignatureData && (
                <div className="mt-3 flex items-center gap-3 text-xs text-slate-600">
                  <span>學員簽名（{session.discussionAuthorName}）：</span>
                  <img
                    src={session.studentSignatureData}
                    alt="Student sig"
                    className="h-10 rounded border bg-white px-2"
                  />
                </div>
              )}
            </div>

            <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-bold text-teal-900">
                主治醫師講評 (Comment) — 評核：{session.hostRating || "-"}
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                {session.hostComment || "（無文字講評）"}
              </p>
              {session.hostSignatureData && (
                <div className="mt-3 flex items-center gap-3 text-xs text-slate-600">
                  <span>主治醫師核章（{session.hostName}）：</span>
                  <img
                    src={session.hostSignatureData}
                    alt="Host sig"
                    className="h-12 rounded border bg-white px-2"
                  />
                </div>
              )}
            </div>

            {session.chiefReviewedAt && (
              <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-5 shadow-sm">
                <h2 className="text-base font-bold text-orange-900">
                  科部主任複簽（{session.chiefReviewerName}）
                </h2>
                {session.chiefComment && (
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">
                    {session.chiefComment}
                  </p>
                )}
                {session.chiefSignatureData && (
                  <img
                    src={session.chiefSignatureData}
                    alt="Chief sig"
                    className="mt-2 h-12 rounded border bg-white px-2"
                  />
                )}
              </div>
            )}
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            {feedback && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                {feedback}
              </div>
            )}
            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-bold text-rose-800">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-base font-bold text-slate-800">
                <ClipboardEdit className="h-5 w-5 text-indigo-600" />
                撰寫 Discussion 作業並簽名繳交
              </h2>
              <button
                type="button"
                onClick={applyOutline}
                className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                套用討論大綱範本
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                撰寫學員姓名（專師／住院醫師）*
              </label>
              <input
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="例如：謝欣萍 專師"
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
                placeholder="請輸入個案臨床討論、文獻回顧或照護重點..."
                className="w-full rounded-lg border border-slate-300 p-3 text-sm leading-relaxed focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {(session.type === "MM_INTERNAL" || session.type === "MM_SURGERY") && (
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
                  placeholder="原因分析與檢討..."
                  className="w-full rounded-lg border border-rose-200 bg-white p-2.5 text-sm"
                />
                <textarea
                  rows={2}
                  value={mmImprovement}
                  onChange={(e) => setMmImprovement(e.target.value)}
                  placeholder="改善對策與追蹤..."
                  className="w-full rounded-lg border border-rose-200 bg-white p-2.5 text-sm"
                />
              </div>
            )}

            {/* #7 Student Signature Required */}
            <SignaturePad
              value={studentSig}
              onChange={setStudentSig}
              height={135}
              label="學員作業完成簽名（必填，送出後將附於 Discussion 下方）*"
            />

            <button
              type="submit"
              disabled={saving}
              className="w-full rounded-xl bg-indigo-600 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving ? "雲端儲存中..." : "正式簽名並繳交 Discussion"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
