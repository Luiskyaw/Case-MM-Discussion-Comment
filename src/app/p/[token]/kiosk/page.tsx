"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, PenTool, Tablet, Users, X } from "lucide-react";
import {
  DEPARTMENT_LABELS,
  getMeetingConfig,
  HOSPITAL_NAME,
  MeetingSession,
  ROLE_LABELS,
  StaffMember,
} from "@/types/mededu";
import SignaturePad from "@/components/SignaturePad";

export default function IndependentKioskSignInPage() {
  const params = useParams();
  const token = params.token as string;

  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [kioskTarget, setKioskTarget] = useState<StaffMember | null>(null);
  const [kioskSig, setKioskSig] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions/${token}`),
      fetch("/api/staff"),
    ]);
    if (sesRes.ok) setSession((await sesRes.json()).session);
    if (stRes.ok) setStaff((await stRes.json()).staff || []);
    setLoading(false);
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const rosterFilter = useCallback(
    (s: StaffMember) => {
      if (!s.active) return false;
      if (!session) return true;
      if (session.customSignInIds && session.customSignInIds.length > 0) {
        return session.customSignInIds.includes(s.id);
      }
      return session.department === "ALL" || s.department === session.department;
    },
    [session]
  );

  const doctors = useMemo(
    () => staff.filter((s) => (s.role === "VP" || s.role === "CHIEF" || s.role === "VS") && rosterFilter(s)),
    [staff, rosterFilter]
  );

  const learners = useMemo(
    () =>
      staff.filter(
        (s) =>
          (s.role === "NP" || s.role === "RESIDENT" || s.role === "NURSE" || s.role === "MA") &&
          rosterFilter(s)
      ),
    [staff, rosterFilter]
  );

  const attendanceMap = useMemo(() => {
    const map = new Map<string, MeetingSession["attendances"][number]>();
    for (const a of session?.attendances || []) {
      if (a.staffId) map.set(a.staffId, a);
      map.set(a.name, a);
    }
    return map;
  }, [session]);

  const submitKioskSign = async () => {
    if (!session || !kioskTarget) return;
    setSubmitting(true);
    const res = await fetch(`/api/sessions/${session.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staffId: kioskTarget.id,
        name: kioskTarget.name,
        role: kioskTarget.role,
        department: kioskTarget.department,
        signatureData: kioskSig,
        method: "KIOSK",
      }),
    });
    setSubmitting(false);
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      setKioskTarget(null);
      setKioskSig("");
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-500">載入平板傳閱簽名表中...</div>;
  }
  if (!session) {
    return <div className="p-10 text-center text-rose-600">無效的平板傳閱連結</div>;
  }

  const cfg = getMeetingConfig(session.type);

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      <div className="bg-teal-700 px-4 py-5 text-white shadow">
        <div className="mx-auto max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
              <Tablet className="h-3.5 w-3.5" />
              {HOSPITAL_NAME} · 平板傳閱簽名表（獨立 Kiosk 模式）
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-0.5 text-xs font-bold">
              <Users className="h-3.5 w-3.5" />
              已簽到：{session.attendances.length} 人
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{session.title}</h1>
          <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-teal-100">
            <span>日期：{session.date}</span>
            <span>時間：{session.startTime} - {session.endTime}</span>
            <span>地點：{session.location}</span>
            <span>主持：{session.hostName}</span>
          </div>
          {cfg.workflowModel === "CASE" && (session.patientChartNo || session.patientDiagnosis) && (
            <div className="mt-2 rounded-lg bg-white/15 px-3 py-1.5 text-xs">
              病歷號：<strong>{session.patientChartNo || "-"}</strong> · 床號：
              <strong>{session.patientBedNo || "-"}</strong> · 診斷：
              <strong>{session.patientDiagnosis || "-"}</strong>
            </div>
          )}
        </div>
      </div>

      <main className="mx-auto max-w-5xl space-y-6 px-4 pt-5">
        {[
          { title: "一、主治醫師簽名區（點選自己姓名格子直接簽名）", list: doctors },
          { title: "二、專科護理師、臨床護理師與醫務助理簽名區", list: learners },
        ].map((sec) => (
          <div
            key={sec.title}
            className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="mb-3 text-base font-bold text-slate-800">{sec.title}</h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {sec.list.map((m) => {
                const att = attendanceMap.get(m.id) || attendanceMap.get(m.name);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setKioskTarget(m);
                      setKioskSig(att?.signatureData || "");
                    }}
                    className={`flex h-20 items-center justify-between rounded-xl border-2 px-3.5 text-left transition ${
                      att
                        ? "border-emerald-300 bg-emerald-50/50"
                        : "border-dashed border-slate-300 bg-slate-50/40 hover:border-teal-400 hover:bg-teal-50/30"
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate text-base font-bold text-slate-900">{m.name}</div>
                      <div className="truncate text-xs text-slate-500">
                        {m.subspecialty || ROLE_LABELS[m.role]} · {DEPARTMENT_LABELS[m.department]}
                      </div>
                    </div>
                    {att ? (
                      att.signatureData ? (
                        <img
                          src={att.signatureData}
                          alt={m.name}
                          className="h-14 w-28 shrink-0 rounded border border-emerald-200 bg-white object-contain"
                        />
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          電子簽到
                        </span>
                      )
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-teal-700">
                        <PenTool className="h-4 w-4" />
                        簽名
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </main>

      {kioskTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{kioskTarget.name} — 電子簽名</h3>
                <p className="text-xs text-slate-500">
                  {ROLE_LABELS[kioskTarget.role]} · {kioskTarget.subspecialty}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setKioskTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4">
              <SignaturePad
                value={kioskSig}
                onChange={setKioskSig}
                height={180}
                label="簽名後點擊確認，即可傳給下一位同仁"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setKioskTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-600"
              >
                取消
              </button>
              <button
                type="button"
                onClick={submitKioskSign}
                disabled={submitting}
                className="rounded-lg bg-teal-600 px-6 py-2 text-sm font-bold text-white hover:bg-teal-700"
              >
                {submitting ? "儲存中..." : "確認簽名"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
