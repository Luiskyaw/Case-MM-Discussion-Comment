"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Printer } from "lucide-react";
import {
  DEPARTMENT_LABELS,
  MEETING_TYPES,
  MeetingSession,
  ROLE_LABELS,
  StaffMember,
} from "@/types/mededu";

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

  if (!session) {
    return <div className="p-8 text-center text-slate-500">準備列印格式中...</div>;
  }

  const cfg = MEETING_TYPES[session.type];
  const deptMatch = (d: string) => session.department === "ALL" || d === session.department;
  const attMap = new Map<string, MeetingSession["attendances"][number]>();
  for (const a of session.attendances) {
    if (a.staffId) attMap.set(a.staffId, a);
    attMap.set(a.name, a);
  }

  const doctors = staff.filter(
    (s) => s.active && (s.role === "CHIEF" || s.role === "VS") && deptMatch(s.department)
  );
  const learners = staff.filter(
    (s) => s.active && (s.role === "NP" || s.role === "RESIDENT") && deptMatch(s.department)
  );

  return (
    <div className="mx-auto max-w-[210mm] bg-white p-8 text-slate-900">
      <div className="no-print mb-6 flex items-center justify-between rounded-xl border border-sky-200 bg-sky-50 p-3">
        <span className="text-sm font-medium text-sky-900">
          標準 A4 官方簽到單與會議紀錄（可直接列印或另存 PDF）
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
          醫院教學研究部 教學會議簽到單與紀錄表
        </div>
        <h1 className="mt-1 text-2xl font-bold">{session.title}</h1>
        {session.isConfidential && (
          <div className="mt-1 text-xs font-bold text-rose-700">
            【機密文件 CONFIDENTIAL — 限院內醫療品質改善討論】
          </div>
        )}
      </div>

      {/* Cover Table */}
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
                <td className="border border-slate-400 p-2 font-mono">
                  {session.patientChartNo || ""}
                </td>
                <td className="border border-slate-400 bg-slate-100 p-2 font-bold">床號</td>
                <td className="border border-slate-400 p-2">{session.patientBedNo || ""}</td>
              </tr>
              <tr>
                <td className="border border-slate-400 bg-slate-100 p-2 font-bold">主要診斷</td>
                <td colSpan={3} className="border border-slate-400 p-2">
                  {session.patientDiagnosis || ""}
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

      {/* Sign-in Grids */}
      {[
        { title: "一、主治醫師簽名區", list: doctors },
        { title: "二、專科護理師與住院醫師簽名區", list: learners },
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
                    <img src={att.signatureData} alt={m.name} className="h-10 max-w-[110px] object-contain" />
                  ) : att ? (
                    <span className="font-semibold text-emerald-700">✓ 已簽到</span>
                  ) : (
                    <span className="text-slate-300">簽名欄</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Discussion & Comment */}
      <div className="mt-6 space-y-4 border-t-2 border-slate-300 pt-4 text-sm">
        <div>
          <h2 className="font-bold">
            三、學員討論內容 (Discussion) — 撰寫者：{session.discussionAuthorName || "-"}
          </h2>
          <div className="mt-1 min-h-[90px] whitespace-pre-wrap rounded border border-slate-300 p-3 text-xs leading-relaxed">
            {session.discussionText || "（尚未填寫）"}
          </div>
        </div>

        {session.caseSummaryText && (
          <div>
            <h2 className="font-bold">四、教研部病歷摘要</h2>
            <div className="mt-1 whitespace-pre-wrap rounded border border-slate-300 p-3 text-xs">
              {session.caseSummaryText}
            </div>
          </div>
        )}

        <div>
          <h2 className="font-bold">
            五、主持醫師講評與批改 (Comment) — 評核：{session.hostRating || "待批改"}
          </h2>
          <div className="mt-1 min-h-[70px] whitespace-pre-wrap rounded border border-slate-300 p-3 text-xs leading-relaxed">
            {session.hostComment || "（尚未批改）"}
          </div>
          {session.hostSignatureData && (
            <div className="mt-2 flex items-center gap-3">
              <span className="text-xs font-bold">主持醫師核章：</span>
              <img src={session.hostSignatureData} alt="Host sign" className="h-12 border-b border-slate-400" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
