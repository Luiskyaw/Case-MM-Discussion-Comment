"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  PenTool,
  Smartphone,
  Tablet,
  Users,
  X,
} from "lucide-react";
import {
  DEPARTMENT_LABELS,
  MEETING_TYPES,
  MeetingSession,
  ROLE_LABELS,
  StaffMember,
  StaffRole,
} from "@/types/mededu";
import SignaturePad from "@/components/SignaturePad";

export default function ElectronicSignInPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const token = params.token as string;
  const initialMode = searchParams.get("mode") === "kiosk" ? "KIOSK" : "QR";

  const [mode, setMode] = useState<"QR" | "KIOSK">(initialMode);
  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  // QR Self-Sign-In State
  const [roleTab, setRoleTab] = useState<"DOC" | "LEARNER" | "GUEST">("DOC");
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestDept, setGuestDept] = useState("");
  const [signatureData, setSignatureData] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  // Kiosk Modal State
  const [kioskTarget, setKioskTarget] = useState<StaffMember | null>(null);
  const [kioskSig, setKioskSig] = useState("");

  const load = useCallback(async () => {
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions/${token}`),
      fetch("/api/staff"),
    ]);
    if (sesRes.ok) {
      const d = await sesRes.json();
      setSession(d.session);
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

  const deptMatch = useCallback(
    (dept: string) =>
      !session || session.department === "ALL" || dept === session.department,
    [session]
  );

  const doctors = useMemo(
    () =>
      staff.filter(
        (s) => s.active && (s.role === "CHIEF" || s.role === "VS") && deptMatch(s.department)
      ),
    [staff, deptMatch]
  );

  const learners = useMemo(
    () =>
      staff.filter(
        (s) => s.active && (s.role === "NP" || s.role === "RESIDENT") && deptMatch(s.department)
      ),
    [staff, deptMatch]
  );

  const attendanceMap = useMemo(() => {
    const map = new Map<string, MeetingSession["attendances"][number]>();
    for (const a of session?.attendances || []) {
      if (a.staffId) map.set(a.staffId, a);
      map.set(a.name, a);
    }
    return map;
  }, [session]);

  const submitQrSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;

    let payload: {
      staffId?: string;
      name: string;
      role: StaffRole;
      department: string;
      signatureData: string;
      method: "QR";
    };

    if (roleTab === "GUEST") {
      if (!guestName.trim()) return alert("請輸入姓名");
      payload = {
        name: guestName.trim(),
        role: "GUEST",
        department: guestDept.trim() || "院內跨科",
        signatureData,
        method: "QR",
      };
    } else {
      const target = staff.find((s) => s.id === selectedStaffId);
      if (!target) return alert("請點選您的姓名");
      payload = {
        staffId: target.id,
        name: target.name,
        role: target.role,
        department: target.department,
        signatureData,
        method: "QR",
      };
    }

    setSubmitting(true);
    const res = await fetch(`/api/sessions/${session.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setSubmitting(false);

    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      setSuccessMsg(`${payload.name} 已完成電子簽到！（${new Date().toLocaleTimeString("zh-TW")}）`);
      setSignatureData("");
      setSelectedStaffId("");
      setGuestName("");
    }
  };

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
    return <div className="p-10 text-center text-slate-500">載入簽到表中...</div>;
  }
  if (!session) {
    return <div className="p-10 text-center text-rose-600">找不到此會議簽到連結</div>;
  }

  const cfg = MEETING_TYPES[session.type];

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      {/* Official Sign-in Cover Banner */}
      <div className="bg-gradient-to-r from-sky-700 to-teal-700 px-4 py-5 text-white shadow">
        <div className="mx-auto max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
              教研部電子簽到單
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-0.5 text-xs font-bold">
              <Users className="h-3.5 w-3.5" />
              目前簽到：{session.attendances.length} 人
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold">{session.title}</h1>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sky-100">
            <span>日期：{session.date}</span>
            <span>時間：{session.startTime} - {session.endTime}</span>
            <span>地點：{session.location}</span>
            <span>主持醫師／講者：{session.hostName}</span>
          </div>
          {cfg.workflowModel === "CASE" && (session.patientChartNo || session.patientDiagnosis) && (
            <div className="mt-2 rounded-lg bg-white/15 px-3 py-1.5 text-xs">
              病歷號：<strong>{session.patientChartNo || "-"}</strong> · 床號：
              <strong>{session.patientBedNo || "-"}</strong> · 診斷：
              <strong>{session.patientDiagnosis || "-"}</strong>
            </div>
          )}
          {cfg.workflowModel === "JOURNAL" && session.journalTitle && (
            <div className="mt-2 rounded-lg bg-white/15 px-3 py-1.5 text-xs">
              期刊：<strong>{session.journalTitle}</strong> — {session.articleTitle}
            </div>
          )}
          {cfg.workflowModel === "LECTURE" && session.lectureTopic && (
            <div className="mt-2 rounded-lg bg-white/15 px-3 py-1.5 text-xs">
              演講主題：<strong>{session.lectureTopic}</strong>
            </div>
          )}
        </div>
      </div>

      <main className="mx-auto max-w-4xl space-y-5 px-4 pt-5">
        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm">
          <button
            type="button"
            onClick={() => setMode("QR")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold ${
              mode === "QR" ? "bg-sky-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Smartphone className="h-4 w-4" />
            手機自助簽到 (QR 模式)
          </button>
          <button
            type="button"
            onClick={() => setMode("KIOSK")}
            className={`flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold ${
              mode === "KIOSK" ? "bg-teal-600 text-white" : "text-slate-600 hover:bg-slate-50"
            }`}
          >
            <Tablet className="h-4 w-4" />
            平板傳閱簽名表 (Kiosk 模式)
          </button>
        </div>

        {/* MODE A: Mobile QR Self Sign-In */}
        {mode === "QR" && (
          <form
            onSubmit={submitQrSignIn}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            {successMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-bold text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                {successMsg}
              </div>
            )}

            <div>
              <div className="mb-2 text-xs font-bold text-slate-600">步驟 1：選擇您的身分別</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "DOC", label: "主治醫師 / 科主任" },
                  { id: "LEARNER", label: "專師 / 住院醫師" },
                  { id: "GUEST", label: "跨科 / 其他人員" },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setRoleTab(t.id as any);
                      setSelectedStaffId("");
                    }}
                    className={`rounded-lg border py-2 text-xs font-bold ${
                      roleTab === t.id
                        ? "border-sky-600 bg-sky-50 text-sky-800"
                        : "border-slate-200 bg-white text-slate-600"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-slate-600">步驟 2：點選或輸入您的姓名</div>
              {roleTab === "GUEST" ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    required
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    placeholder="請輸入姓名 *"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <input
                    value={guestDept}
                    onChange={(e) => setGuestDept(e.target.value)}
                    placeholder="科別／單位（選填）"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {(roleTab === "DOC" ? doctors : learners).map((m) => {
                    const already = attendanceMap.has(m.id) || attendanceMap.has(m.name);
                    const selected = selectedStaffId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedStaffId(m.id)}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-left text-sm transition ${
                          selected
                            ? "border-sky-600 bg-sky-600 font-bold text-white shadow-sm"
                            : already
                            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                            : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <div>
                          <div>{m.name}</div>
                          <div className={`text-[10px] ${selected ? "text-sky-100" : "text-slate-400"}`}>
                            {m.subspecialty || ROLE_LABELS[m.role]}
                          </div>
                        </div>
                        {already && (
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${
                              selected ? "text-white" : "text-emerald-600"
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-slate-600">步驟 3：手寫電子簽名</div>
              <SignaturePad
                value={signatureData}
                onChange={setSignatureData}
                height={150}
                label="請用手指或滑鼠簽名，完成後按下方送出"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-sky-600 py-3.5 text-base font-bold text-white shadow-md hover:bg-sky-700 disabled:opacity-50"
            >
              {submitting ? "送出中..." : "確認送出電子簽到"}
            </button>
          </form>
        )}

        {/* MODE B: Tablet Kiosk Pass-Around Sign-in Sheet */}
        {mode === "KIOSK" && (
          <div className="space-y-6">
            {[
              { title: "一、主治醫師簽名區（點擊格子直接手寫簽名）", list: doctors },
              { title: "二、專科護理師與住院醫師簽名區（點擊格子直接手寫簽名）", list: learners },
            ].map((section) => (
              <div
                key={section.title}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <h2 className="mb-3 text-base font-bold text-slate-800">{section.title}</h2>
                <div className="grid gap-3 sm:grid-cols-2">
                  {section.list.map((m) => {
                    const att = attendanceMap.get(m.id) || attendanceMap.get(m.name);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setKioskTarget(m);
                          setKioskSig(att?.signatureData || "");
                        }}
                        className={`flex h-20 items-center justify-between rounded-xl border-2 px-4 text-left transition ${
                          att
                            ? "border-emerald-300 bg-emerald-50/50"
                            : "border-dashed border-slate-300 bg-slate-50/40 hover:border-teal-400 hover:bg-teal-50/30"
                        }`}
                      >
                        <div>
                          <div className="text-base font-bold text-slate-900">{m.name}</div>
                          <div className="text-xs text-slate-500">
                            {m.subspecialty || ROLE_LABELS[m.role]} · {DEPARTMENT_LABELS[m.department]}
                          </div>
                        </div>
                        {att ? (
                          att.signatureData ? (
                            <img
                              src={att.signatureData}
                              alt={m.name}
                              className="h-14 w-32 rounded border border-emerald-200 bg-white object-contain"
                            />
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              已簽到
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                            <PenTool className="h-4 w-4" />
                            點此簽名
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Kiosk Signature Popup Modal */}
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
                label="請簽名後點擊確認，再傳給下一位同仁"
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
