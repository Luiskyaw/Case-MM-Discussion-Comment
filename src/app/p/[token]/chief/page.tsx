"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import {
  HOSPITAL_NAME,
  MeetingSession,
  STATUS_LABELS,
  StaffMember,
} from "@/types/mededu";
import { computeTextDiff } from "@/lib/diff";
import SignaturePad from "@/components/SignaturePad";

export default function IndependentChiefCounterSignPage() {
  const params = useParams();
  const token = params.token as string;

  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  const [chiefName, setChiefName] = useState("");
  const [chiefComment, setChiefComment] = useState("");
  const [chiefSignature, setChiefSignature] = useState("");

  const load = useCallback(async () => {
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions/${token}`),
      fetch("/api/staff"),
    ]);
    if (sesRes.ok) {
      const s: MeetingSession = (await sesRes.json()).session;
      setSession(s);
      setChiefName(s.chiefReviewerName || "");
      setChiefComment(s.chiefComment || "");
      setChiefSignature(s.chiefSignatureData || "");
    }
    if (stRes.ok) setStaff((await stRes.json()).staff || []);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const diffSegments = useMemo(() => {
    if (!session || !session.teacherRevisedText) return [];
    return computeTextDiff(session.discussionText || "", session.teacherRevisedText);
  }, [session]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    if (!chiefName.trim()) return alert("請選擇或輸入科部主任姓名");
    if (!chiefSignature) return alert("請完成科部主任手寫複簽！");
    setSaving(true);
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _mode: "CHIEF_REVIEW",
        chiefReviewerName: chiefName.trim(),
        chiefComment,
        chiefSignatureData: chiefSignature,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setSession((await res.json()).session);
      setFeedback("科部主任複簽已完成，本場教學紀錄正式結案歸檔！");
    }
  };

  if (loading) return <div className="p-10 text-center text-slate-500">載入科部主任複簽頁中...</div>;
  if (!session) return <div className="p-10 text-center text-rose-600">無效的科部主任複簽連結</div>;

  const chiefs = staff.filter((s) => s.active && (s.role === "VP" || s.role === "CHIEF"));

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <div className="bg-orange-700 px-4 py-5 text-white shadow">
        <div className="mx-auto max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5" />
              {HOSPITAL_NAME} · 科部主任複簽專屬連結
            </span>
            <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-orange-800">
              {STATUS_LABELS[session.status].label}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{session.title}</h1>
          <p className="mt-1 text-xs text-orange-100">
            {session.date} · {session.startTime}-{session.endTime} · 主持醫師：{session.hostName} · 撰寫學員：{session.discussionAuthorName || "-"}
          </p>
        </div>
      </div>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {feedback && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-800">
            <CheckCircle2 className="h-5 w-5 shrink-0" />
            {feedback}
          </div>
        )}

        {/* Discussion + Teacher Edits */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            一、學員 Discussion 與主治醫師批改修訂
          </h2>
          <div className="mt-2 whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed">
            {diffSegments.length > 0
              ? diffSegments.map((seg, idx) =>
                  seg.type === "equal" ? (
                    <span key={idx}>{seg.text}</span>
                  ) : seg.type === "del" ? (
                    <span key={idx} className="bg-rose-100 text-rose-700 line-through">
                      {seg.text}
                    </span>
                  ) : (
                    <span key={idx} className="rounded bg-blue-100 px-0.5 font-bold text-rose-700">
                      {seg.text}
                    </span>
                  )
                )
              : session.discussionText || "（尚未繳交 Discussion）"}
          </div>
          {session.studentSignatureData && (
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <span>學員簽名（{session.discussionAuthorName}）：</span>
              <img src={session.studentSignatureData} alt="Student" className="h-9 rounded border bg-white px-2" />
            </div>
          )}
        </div>

        {/* Attending Physician Comment & Signature */}
        <div className="rounded-xl border border-teal-200 bg-white p-5 shadow-sm">
          <h2 className="text-base font-bold text-teal-900">
            二、主治醫師講評 (Comment) — 評核：{session.hostRating || "待批改"}
          </h2>
          <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
            {session.hostComment || "（主治醫師尚未批改）"}
          </p>
          {session.hostSignatureData && (
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-600">
              <span>主治醫師核章（{session.hostName}）：</span>
              <img src={session.hostSignatureData} alt="Host" className="h-11 rounded border bg-white px-2" />
            </div>
          )}
        </div>

        {/* Chief Counter-Signature Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-orange-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-bold text-orange-900">三、科部主任複簽核章</h2>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                快速選取科部主任／副院長
              </label>
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setChiefName(e.target.value);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">選擇主任姓名...</option>
                {chiefs.map((c) => (
                  <option key={c.id} value={`${c.name} (${c.subspecialty})`}>
                    {c.name} — {c.subspecialty}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                複簽主任姓名 *
              </label>
              <input
                required
                value={chiefName}
                onChange={(e) => setChiefName(e.target.value)}
                placeholder="例如：李明彰 主任"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              科部主任複簽意見（選填）
            </label>
            <textarea
              rows={3}
              value={chiefComment}
              onChange={(e) => setChiefComment(e.target.value)}
              placeholder="例如：閱、同意主治醫師評語..."
              className="w-full rounded-lg border border-slate-300 p-3 text-sm"
            />
          </div>

          <SignaturePad
            value={chiefSignature}
            onChange={setChiefSignature}
            height={135}
            label="科部主任手寫複簽核章 *"
          />

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-orange-600 py-3.5 text-sm font-bold text-white shadow-sm hover:bg-orange-700 disabled:opacity-50"
          >
            {saving ? "儲存複簽中..." : "確認科部主任複簽並結案"}
          </button>
        </form>
      </main>
    </div>
  );
}
