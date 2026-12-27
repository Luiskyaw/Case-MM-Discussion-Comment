"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import {
  DEPARTMENT_LABELS,
  getMeetingConfig,
  HOSPITAL_NAME,
  MeetingSession,
  StaffMember,
} from "@/types/mededu";
import { computeTextDiff } from "@/lib/diff";

export default function PrintableSignInSheetPage() {
  const params = useParams();
  const id = params.id as string;
  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  useEffect(() => {
    Promise.all([fetch(`/api/sessions/${id}`), fetch("/api/staff")]).then(
      async ([sRes, stRes]) => {
        if (sRes.ok) setSession((await sRes.json()).session);
        if (stRes.ok) setStaff((await stRes.json()).staff || []);
      }
    );
  }, [id]);

  const diffSegments = useMemo(() => {
    if (!session || !session.teacherRevisedText) return [];
    return computeTextDiff(session.discussionText || "", session.teacherRevisedText);
  }, [session]);

  if (!session) {
    return <div className="p-8 text-center text-slate-500">準備列印格式中...</div>;
  }

  const cfg = getMeetingConfig(session.type);
  const rosterMatch = (s: StaffMember) => {
    if (!s.active) return false;
    if (session.customSignInIds && session.customSignInIds.length > 0) {
      return session.customSignInIds.includes(s.id);
    }
    return session.department === "ALL" || s.department === session.department;
  };

  const attMap = new Map<string, MeetingSession["attendances"][number]>();
  for (const a of session.attendances) {
    if (a.staffId) attMap.set(a.staffId, a);
    attMap.set(a.name, a);
  }

  const doctors = staff.filter((s) => (s.role === "VP" || s.role === "CHIEF" || s.role === "VS") && rosterMatch(s));
  const learners = staff.filter(
    (s) =>
      (s.role === "NP" || s.role === "RESIDENT" || s.role === "NURSE" || s.role === "MA") &&
      rosterMatch(s)
  );

  return (
    <div className="mx-auto max-w-[210mm] bg-white p-8 text-slate-900">
      <div className="no-print mb-6 flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 p-3">
        <span className="text-sm font-medium text-sky-900">
          {HOSPITAL_NAME} 標準 A4 官方簽到單與三級簽核紀錄表
        </span>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-2 text-sm font-bold text-white hover:bg-sky-700"
        >
          <Printer className="h-4 w-4" />
          列印 / 另存 PDF
        </button>
      </div>

      <div className="border-b-2 border-slate-900 pb-3 text-center">
        <div className="text-sm font-semibold tracking-widest text-slate-600">
          {HOSPITAL_NAME} 教學會議簽到單與紀錄表
        </div>
        <h1 className="mt-1 text-2xl font-bold">{session.title}</h1>
        {session.isConfidential && (
          <div className="mt-1 text-xs font-bold text-rose-700">
            【機密文件 CONFIDENTIAL — 限院內醫療品質改善討論】
          </div>
        )}
      </div>

      <table className="mt-4 w-full border-collapse border border-slate-400 text-sm">
        <tbody>
          <tr>
            <td className="w-28 border border-slate-400 bg-slate-100 p-2 font-bold">日期與時間</td>
            <td className="border border-slate-400 p-2">
              {session.date} {session.startTime} - {session.endTime}
            </td>
            <td className="w-24 border border-slate-400 bg-slate-100 p-2 font-bold">會議地點</td>
            <td className="border border-slate-400 p-2">{session.location}</td>
          </tr>
          <tr>
            <td className="border border-slate-400 bg-slate-100 p-2 font-bold">
              {cfg.workflowModel === "LECTURE" ? "演講者" : "主持醫師"}
            </td>
            <td className="border border-slate-400 p-2 font-semibold">{session.hostName}</td>
            <td className="border border-slate-400 bg-slate-100 p-2 font-bold">報告／照顧者</td>
            <td className="border border-slate-400 p-2">{session.presenterName || "-"}</td>
          </tr>
          {cfg.workflowModel === "CASE" && (
            <>
              <tr>
                <td className="border border-slate-400 bg-slate-100 p-2 font-bold">病人病歷號</td>
                <td className="border border-slate-400 p-2 font-mono">{session.patientChartNo}</td>
                <td className="border border-slate-400 bg-slate-100 p-2 font-bold">床號</td>
                <td className="border border-slate-400 p-2">{session.patientBedNo}</td>
              </tr>
              <tr>
                <td className="border border-slate-400 bg-slate-100 p-2 font-bold">主要診斷</td>
                <td colSpan={3} className="border border-slate-400 p-2">
                  {session.patientDiagnosis}
                </td>
              </tr>
            </>
          )}
          {cfg.workflowModel === "JOURNAL" && (
            <tr>
              <td className="border border-slate-400 bg-slate-100 p-2 font-bold">期刊／論文</td>
              <td colSpan={3} className="border border-slate-400 p-2">
                <strong>{session.journalTitle}</strong> ({session.journalDate}) —{" "}
                {session.articleTitle}
              </td>
            </tr>
          )}
          {cfg.workflowModel === "LECTURE" && (
            <tr>
              <td className="border border-slate-400 bg-slate-100 p-2 font-bold">演講主題</td>
              <td colSpan={3} className="border border-slate-400 p-2">
                {session.lectureTopic}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {[
        { title: "一、主治醫師簽名區", list: doctors },
        { title: "二、專科護理師、臨床護理師與學員簽名區", list: learners },
      ].map((sec) => (
        <div key={sec.title} className="mt-5">
          <h2 className="mb-2 text-sm font-bold">{sec.title}</h2>
          <div className="grid grid-cols-2 border-l border-t border-slate-400">
            {sec.list.map((m) => {
              const att = attMap.get(m.id) || attMap.get(m.name);
              return (
                <div
                  key={m.id}
                  className="flex h-12 items-center justify-between border-b border-r border-slate-400 px-3 text-xs"
                >
                  <div>
                    <span className="font-bold">{m.name}</span>
                    <span className="ml-1 text-[11px] text-slate-500">
                      ({m.subspecialty || DEPARTMENT_LABELS[m.department]})
                    </span>
                  </div>
                  {att?.signatureData ? (
                    <img
                      src={att.signatureData}
                      alt={m.name}
                      className="h-10 max-w-[110px] object-contain"
                    />
                  ) : att ? (
                    <span className="rounded border border-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                      電子簽章 ✓
                    </span>
                  ) : (
                    <span className="text-slate-300">簽名欄</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      <div className="mt-6 space-y-4 border-t-2 border-slate-300 pt-4 text-sm">
        {session.admissionNoteText && (
          <div>
            <h2 className="font-bold">三、HIS 個案 Admission Note</h2>
            <div className="mt-1 whitespace-pre-wrap rounded border border-slate-300 p-3 text-xs">
              {session.admissionNoteText}
            </div>
          </div>
        )}

        <div>
          <h2 className="font-bold">
            四、學員討論內容 (Discussion) 與老師紅字批改 — 撰寫者：{session.discussionAuthorName || "-"}
          </h2>
          <div className="mt-1 min-h-[80px] whitespace-pre-wrap rounded border border-slate-300 p-3 text-xs leading-relaxed">
            {diffSegments.length > 0
              ? diffSegments.map((seg, idx) =>
                  seg.type === "equal" ? (
                    <span key={idx}>{seg.text}</span>
                  ) : seg.type === "del" ? (
                    <span key={idx} className="bg-rose-100 text-rose-700 line-through">
                      {seg.text}
                    </span>
                  ) : (
                    <span key={idx} className="font-bold text-rose-700 underline">
                      {seg.text}
                    </span>
                  )
                )
              : session.discussionText || "（尚未填寫）"}
          </div>
          {session.studentSignatureData && (
            <div className="mt-2 flex items-center gap-3">
              <span className="text-xs font-bold">學員簽名：</span>
              <img
                src={session.studentSignatureData}
                alt="Student sign"
                className="h-11 border-b border-slate-400"
              />
            </div>
          )}
        </div>

        <div>
          <h2 className="font-bold">
            五、主治醫師講評 (Comment) — 評核：{session.hostRating || "待批改"}
          </h2>
          <div className="mt-1 min-h-[60px] whitespace-pre-wrap rounded border border-slate-300 p-3 text-xs">
            {session.hostComment || "（尚未批改）"}
          </div>
          {session.hostSignatureData && (
            <div className="mt-2 flex items-center gap-3">
              <span className="text-xs font-bold">主治醫師核章（{session.hostName}）：</span>
              <img
                src={session.hostSignatureData}
                alt="Host sign"
                className="h-11 border-b border-slate-400"
              />
            </div>
          )}
        </div>

        <div className="rounded border border-slate-400 p-3">
          <h2 className="font-bold">
            六、科部主任複簽（{session.chiefReviewerName || "待複簽"}）
          </h2>
          {session.chiefComment && (
            <div className="mt-1 text-xs text-slate-700">{session.chiefComment}</div>
          )}
          <div className="mt-2 flex items-center gap-3">
            <span className="text-xs font-bold">科部主任簽章：</span>
            {session.chiefSignatureData ? (
              <img
                src={session.chiefSignatureData}
                alt="Chief sign"
                className="h-12 border-b border-slate-400"
              />
            ) : (
              <span className="inline-block w-40 border-b border-slate-400 text-xs text-slate-300">
                （待複簽）
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
