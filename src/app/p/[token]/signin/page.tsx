"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, KeyRound, ShieldCheck, Smartphone } from "lucide-react";
import {
  getMeetingConfig,
  HOSPITAL_NAME,
  MeetingSession,
  ROLE_LABELS,
  StaffMember,
  StaffRole,
} from "@/types/mededu";
import SignaturePad from "@/components/SignaturePad";

function getOrCreateDeviceHash(): string {
  if (typeof window === "undefined") return "";
  const key = "dachien_mededu_device_id";
  let id = localStorage.getItem(key);
  if (!id) {
    id = `dev-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export default function IndependentQrSignInPage() {
  const params = useParams();
  const token = params.token as string;

  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);

  const [roleTab, setRoleTab] = useState<"DOC" | "LEARNER" | "GUEST">("DOC");
  const [selectedStaffId, setSelectedStaffId] = useState("");
  const [guestName, setGuestName] = useState("");
  const [guestDept, setGuestDept] = useState("");
  const [pin, setPin] = useState("");
  const [signatureData, setSignatureData] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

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

  const submitQrSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setErrorMsg("");
    setSuccessMsg("");

    let payload: {
      staffId?: string;
      name: string;
      role: StaffRole;
      department: string;
      signatureData: string;
      method: "QR";
      pin: string;
      deviceHash: string;
    };

    const deviceHash = getOrCreateDeviceHash();

    if (roleTab === "GUEST") {
      if (!guestName.trim()) {
        setErrorMsg("請輸入您的姓名");
        return;
      }
      payload = {
        name: guestName.trim(),
        role: "GUEST",
        department: guestDept.trim() || "院內跨科",
        signatureData,
        method: "QR",
        pin,
        deviceHash,
      };
    } else {
      const target = staff.find((s) => s.id === selectedStaffId);
      if (!target) {
        setErrorMsg("請先點選您的姓名");
        return;
      }
      payload = {
        staffId: target.id,
        name: target.name,
        role: target.role,
        department: target.department,
        signatureData,
        method: "QR",
        pin,
        deviceHash,
      };
    }

    if (!signatureData) {
      setErrorMsg("請於下方手寫簽名板完成簽名後再送出");
      return;
    }

    setSubmitting(true);
    const res = await fetch(`/api/sessions/${session.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    setSubmitting(false);

    if (res.ok) {
      setSession(d.session);
      setSuccessMsg(`${payload.name} 已完成現場電子簽到！（${new Date().toLocaleTimeString("zh-TW")}）`);
      setSignatureData("");
      setSelectedStaffId("");
      setGuestName("");
    } else {
      setErrorMsg(d.error || "簽到失敗");
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-slate-500">載入現場簽到頁中...</div>;
  }
  if (!session) {
    return <div className="p-10 text-center text-rose-600">無效的現場簽到連結</div>;
  }

  const cfg = getMeetingConfig(session.type);

  return (
    <div className="min-h-screen bg-slate-50 pb-14">
      <div className="bg-sky-700 px-4 py-5 text-white shadow">
        <div className="mx-auto max-w-2xl">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-xs font-semibold">
            <Smartphone className="h-3.5 w-3.5" />
            {HOSPITAL_NAME} · 現場電子簽到（獨立 QR 連結）
          </div>
          <h1 className="mt-2 text-2xl font-bold">{session.title}</h1>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-sky-100">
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

      <main className="mx-auto max-w-2xl px-4 pt-5">
        {!session.signInOpen ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-800">
            本場會議目前已截止簽到，如需補登請洽現場教研部人員。
          </div>
        ) : (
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

            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm font-bold text-rose-800">
                {errorMsg}
              </div>
            )}

            {/* #10 Anti-Proxy PIN input */}
            {session.signInPinRequired && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <KeyRound className="h-4 w-4" />
                  防代簽驗證：請輸入會議室現場公布之 4 碼驗證碼 *
                </label>
                <input
                  required
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="輸入現場 4 碼數字（例：4829）"
                  className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-center font-mono text-lg font-bold tracking-widest"
                />
                <div className="mt-1 flex items-center gap-1 text-[11px] text-amber-800">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  系統已啟用單一手機防重複代簽保護，每支手機限本人簽到一次。
                </div>
              </div>
            )}

            <div>
              <div className="mb-2 text-xs font-bold text-slate-600">步驟 1：選擇身分別</div>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "DOC", label: "主治醫師 / 主任" },
                  { id: "LEARNER", label: "專師 / 護理師 / MA" },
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
                <div className="grid max-h-60 grid-cols-2 gap-2 overflow-y-auto pr-1 sm:grid-cols-3">
                  {(roleTab === "DOC" ? doctors : learners).map((m) => {
                    const selected = selectedStaffId === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedStaffId(m.id)}
                        className={`rounded-lg border px-3 py-2 text-left text-sm transition ${
                          selected
                            ? "border-sky-600 bg-sky-600 font-bold text-white shadow-sm"
                            : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <div>{m.name}</div>
                        <div className={`text-[10px] ${selected ? "text-sky-100" : "text-slate-400"}`}>
                          {m.subspecialty || ROLE_LABELS[m.role]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="mb-2 text-xs font-bold text-slate-600">步驟 3：本人手寫電子簽名 *</div>
              <SignaturePad
                value={signatureData}
                onChange={setSignatureData}
                height={150}
                label="請用手指或觸控筆簽名"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-sky-600 py-3.5 text-base font-bold text-white shadow-md hover:bg-sky-700 disabled:opacity-50"
            >
              {submitting ? "驗證送出中..." : "確認送出現場電子簽到"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
