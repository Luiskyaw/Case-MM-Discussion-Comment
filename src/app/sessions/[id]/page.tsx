"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  KeyRound,
  Lock,
  Presentation,
  Printer,
  RefreshCw,
  Save,
  ShieldAlert,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  DEPARTMENT_LABELS,
  getMeetingConfig,
  HOSPITAL_NAME,
  MeetingSession,
  ROLE_LABELS,
  STATUS_LABELS,
  StaffMember,
} from "@/types/mededu";
import QrCodeBox from "@/components/QrCodeBox";

export default function SessionManagePage() {
  const params = useParams();
  const router = useRouter();
  const id = params.id as string;

  const [session, setSession] = useState<MeetingSession | null>(null);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [manualAttendeeId, setManualAttendeeId] = useState("");
  const [showRosterModal, setShowRosterModal] = useState(false);

  const load = useCallback(async () => {
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions/${id}`),
      fetch("/api/staff"),
    ]);
    if (sesRes.ok) setSession((await sesRes.json()).session);
    if (stRes.ok) setStaff((await stRes.json()).staff || []);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 4000);
  };

  const handleSaveBasic = async () => {
    if (!session) return;
    setSaving(true);
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        _mode: "ADMIN_EDIT",
        title: session.title,
        date: session.date,
        startTime: session.startTime,
        endTime: session.endTime,
        location: session.location,
        locked: session.locked,
        hostId: session.hostId,
        hostName: session.hostName,
        presenterId: session.presenterId,
        presenterName: session.presenterName,
        patientChartNo: session.patientChartNo,
        patientBedNo: session.patientBedNo,
        patientDiagnosis: session.patientDiagnosis,
        admissionNoteText: session.admissionNoteText,
        journalTitle: session.journalTitle,
        articleTitle: session.articleTitle,
        journalDate: session.journalDate,
        lectureTopic: session.lectureTopic,
        speakerAffiliation: session.speakerAffiliation,
        mmCategory: session.mmCategory,
        mmRootCause: session.mmRootCause,
        mmImprovement: session.mmImprovement,
        isConfidential: session.isConfidential,
        caseSummaryText: session.caseSummaryText,
        customSignInIds: session.customSignInIds,
      }),
    });
    setSaving(false);
    if (res.ok) {
      setSession((await res.json()).session);
      showNotice("已儲存會議設定！");
    } else {
      showNotice("儲存失敗（請確認已登入教研部控制台）");
    }
  };

  const updateSignInSettings = async (patch: {
    rotatePin?: boolean;
    signInPinRequired?: boolean;
    signInOpen?: boolean;
    customSignInIds?: string[];
  }) => {
    if (!session) return;
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _mode: "UPDATE_SIGNIN_SETTINGS", ...patch }),
    });
    if (res.ok) {
      setSession((await res.json()).session);
      showNotice("已更新現場防代簽設定！");
    }
  };

  const handleAutoSignMissingVS = async () => {
    if (!session) return;
    if (
      !confirm(
        "確定要將本場簽到單中「所有尚未簽名的主治醫師」一鍵自動電子簽到嗎？\n（未來串接 HIS 後將自動帶入各醫師電子手繪簽名檔）"
      )
    ) {
      return;
    }
    const res = await fetch(`/api/sessions/${session.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "AUTO_SIGN_MISSING_VS" }),
    });
    const d = await res.json();
    if (res.ok) {
      setSession(d.session);
      showNotice(`已完成！共自動為 ${d.addedCount} 位未簽名主治醫師補完電子簽到。`);
    } else {
      showNotice(d.error || "自動補簽失敗");
    }
  };

  const handleImportInpatients = async (source: "MOCK_HIS" | "PASTE") => {
    if (!session) return;
    const res = await fetch(`/api/sessions/${session.id}/inpatients`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ source, rawText: pasteText }),
    });
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      setPasteText("");
      showNotice(`成功匯入 ${d.count} 筆住院名單！`);
    }
  };

  const handleFetchHisAdmissionNote = async () => {
    if (!session) return;
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _mode: "ATTACH_ADMISSION_NOTE", source: "MOCK_HIS" }),
    });
    if (res.ok) {
      setSession((await res.json()).session);
      showNotice("已從 HIS 介面匯入該個案 Admission Note（去識別化範例）！");
    }
  };

  const handleSelectCandidate = async (candidateId: string) => {
    if (!session) return;
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _mode: "SELECT_CASE", candidateId }),
    });
    if (res.ok) {
      setSession((await res.json()).session);
      showNotice("已選定今日討論個案！");
    }
  };

  const handleUploadCaseSummaryPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!session || !e.target.files?.[0]) return;
    const file = e.target.files[0];
    if (file.size > 4 * 1024 * 1024) return alert("單一 PDF 請小於 4MB");
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await fetch(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          _mode: "ATTACH_SUMMARY",
          caseSummaryFileName: file.name,
          caseSummaryFileData: reader.result as string,
          caseSummaryText: session.caseSummaryText,
        }),
      });
      if (res.ok) {
        setSession((await res.json()).session);
        showNotice(`已上傳病歷摘要「${file.name}」，匯出 PDF 時將自動合併！`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAdminManualAttend = async () => {
    if (!session || !manualAttendeeId) return;
    const st = staff.find((x) => x.id === manualAttendeeId);
    if (!st) return;
    const res = await fetch(`/api/sessions/${session.id}/attendance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        staffId: st.id,
        name: st.name,
        role: st.role,
        department: st.department,
        signatureData: st.signatureImageUrl || "",
        method: "ADMIN_MANUAL",
        note: "教研部後台補登",
      }),
    });
    if (res.ok) {
      setSession((await res.json()).session);
      setManualAttendeeId("");
      showNotice(`已為 ${st.name} 完成補登簽到`);
    }
  };

  const handleRemoveAttendance = async (attendanceId: string) => {
    if (!session) return;
    await fetch(
      `/api/sessions/${session.id}/attendance?attendanceId=${encodeURIComponent(attendanceId)}`,
      { method: "DELETE" }
    );
    await load();
  };

  const handleDeleteSession = async () => {
    if (!session || !confirm("確定要刪除此場會議與所有相關作業／簽到紀錄嗎？")) return;
    const res = await fetch(`/api/sessions/${session.id}`, { method: "DELETE" });
    if (res.ok) router.push("/");
  };

  const toggleCustomSignIn = (staffId: string) => {
    if (!session) return;
    const set = new Set(session.customSignInIds || []);
    if (set.has(staffId)) set.delete(staffId);
    else set.add(staffId);
    setSession({ ...session, customSignInIds: Array.from(set) });
  };

  if (loading) return <div className="p-10 text-center text-slate-500">載入會議資料中...</div>;
  if (!session) {
    return (
      <div className="p-10 text-center">
        <p className="text-slate-600">找不到該場會議</p>
        <Link href="/" className="mt-3 inline-block text-sky-600 underline">
          返回控制台
        </Link>
      </div>
    );
  }

  const cfg = getMeetingConfig(session.type);
  const isCaseModel = cfg.workflowModel === "CASE";
  const isJournal = cfg.workflowModel === "JOURNAL";
  const isLecture = cfg.workflowModel === "LECTURE";

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              返回控制台
            </Link>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold text-slate-900">{session.title}</h1>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    STATUS_LABELS[session.status].color
                  }`}
                >
                  {STATUS_LABELS[session.status].label}
                </span>
                {session.isConfidential && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                    <ShieldAlert className="h-3.5 w-3.5" />
                    機密 M&M
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {HOSPITAL_NAME} · {session.date} · {session.startTime}-{session.endTime} · {session.location}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={`/api/export?format=pdf&sessionId=${session.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </a>
            <a
              href={`/api/export?format=xlsx&sessionId=${session.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel
            </a>
            <a
              href={`/api/export?format=docx&sessionId=${session.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
            >
              <Download className="h-3.5 w-3.5" />
              Word
            </a>
            <a
              href={`/api/export?format=pptx&sessionId=${session.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
            >
              <Presentation className="h-3.5 w-3.5" />
              PPT
            </a>
            <Link
              href={`/sessions/${session.id}/print`}
              target="_blank"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" />
              A4 列印簽到單
            </Link>
            <button
              type="button"
              onClick={handleDeleteSession}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
              title="刪除此場次"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6">
        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {notice}
          </div>
        )}

        {/* #10 Anti-Proxy Sign-in Control Bar */}
        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 text-white">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-amber-950">
                  現場防代簽控制（防止學生互傳連結不出席卻簽到）
                </div>
                <div className="text-xs text-amber-800">
                  目前現場 4 碼驗證碼：
                  <span className="ml-1 inline-block rounded bg-white px-2.5 py-0.5 font-mono text-base font-extrabold tracking-widest text-rose-700 shadow-sm">
                    {session.signInPin || "未設定"}
                  </span>
                  （僅在會議室現場公布；系統同時鎖定單一手機限簽 1 人）
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => updateSignInSettings({ rotatePin: true })}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                刷新 4 碼驗證碼
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSignInSettings({ signInPinRequired: !session.signInPinRequired })
                }
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  session.signInPinRequired
                    ? "bg-amber-600 text-white"
                    : "border border-slate-300 bg-white text-slate-600"
                }`}
              >
                {session.signInPinRequired ? "驗證碼：強制開啟" : "驗證碼：已關閉"}
              </button>
              <button
                type="button"
                onClick={() => updateSignInSettings({ signInOpen: !session.signInOpen })}
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold ${
                  session.signInOpen
                    ? "bg-emerald-600 text-white"
                    : "bg-rose-600 text-white"
                }`}
              >
                {session.signInOpen ? (
                  <>
                    <Unlock className="h-3.5 w-3.5" />
                    簽到開放中（點此截止）
                  </>
                ) : (
                  <>
                    <Lock className="h-3.5 w-3.5" />
                    簽到已截止（點此重開）
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* #5 & #6 & #8 Five Completely Independent QR Codes / Links */}
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">
            一、五大獨立專屬連結與 QR Code（彼此完全隔離，互不可見）
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <QrCodeBox
              path={`/p/${session.accessToken}/signin`}
              title="1. 現場電子簽到 (QR)"
              subtitle="獨立 QR 簽到，含 4 碼防代簽驗證"
            />
            <QrCodeBox
              path={`/p/${session.accessToken}/kiosk`}
              title="2. 平板傳閱簽名表"
              subtitle="獨立 Kiosk 傳閱格子，不混用 QR"
            />
            <QrCodeBox
              path={`/p/${session.accessToken}/student`}
              title="3. 學員作業繳交"
              subtitle="專師填寫並簽名；改完後僅供檢視"
            />
            <QrCodeBox
              path={`/p/${session.accessToken}/teacher`}
              title="4. 主治醫師紅字批改"
              subtitle="選案、紅字改內容、Comment 核章"
            />
            <QrCodeBox
              path={`/p/${session.accessToken}/chief`}
              title="5. 科部主任複簽"
              subtitle="主治醫師批改後，科部主任複簽結案"
            />
          </div>
        </section>

        {/* Section 2: Basic Session Info */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-base font-bold text-slate-800">二、場次基本資訊與主題設定</h2>
            <button
              type="button"
              onClick={handleSaveBasic}
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "儲存中..." : "儲存變更"}
            </button>
          </div>

          <div className="mt-4 grid gap-4 text-sm sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">日期</label>
              <input
                type="date"
                value={session.date}
                onChange={(e) => setSession({ ...session, date: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">開始</label>
                <input
                  type="time"
                  value={session.startTime}
                  onChange={(e) => setSession({ ...session, startTime: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">結束</label>
                <input
                  type="time"
                  value={session.endTime}
                  onChange={(e) => setSession({ ...session, endTime: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">會議地點</label>
              <input
                value={session.location}
                onChange={(e) => setSession({ ...session, location: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {isLecture ? "演講者" : "主持醫師"}
              </label>
              <select
                value={session.hostId || ""}
                onChange={(e) => {
                  const chosen = staff.find((s) => s.id === e.target.value);
                  setSession({
                    ...session,
                    hostId: chosen ? chosen.id : null,
                    hostName: chosen ? chosen.name : session.hostName,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">（自訂／院外講師）</option>
                {staff
                  .filter((s) => s.role === "VP" || s.role === "CHIEF" || s.role === "VS")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.subspecialty || DEPARTMENT_LABELS[s.department]})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                顯示主持人／講者名稱
              </label>
              <input
                value={session.hostName}
                onChange={(e) => setSession({ ...session, hostName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                報告／照顧學員（專師或住院醫師）
              </label>
              <select
                value={session.presenterId || ""}
                onChange={(e) => {
                  const chosen = staff.find((s) => s.id === e.target.value);
                  setSession({
                    ...session,
                    presenterId: chosen ? chosen.id : null,
                    presenterName: chosen ? chosen.name : "",
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">（待指定／依選案帶入）</option>
                {staff
                  .filter((s) => s.role === "NP" || s.role === "RESIDENT" || s.role === "NURSE")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.subspecialty})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {isCaseModel && (
            <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  病歷號（雲端試用請去識別化）
                </label>
                <input
                  value={session.patientChartNo}
                  onChange={(e) => setSession({ ...session, patientChartNo: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">床號</label>
                <input
                  value={session.patientBedNo}
                  onChange={(e) => setSession({ ...session, patientBedNo: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">主要診斷</label>
                <input
                  value={session.patientDiagnosis}
                  onChange={(e) => setSession({ ...session, patientDiagnosis: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
            </div>
          )}

          {isJournal && (
            <div className="mt-4 grid gap-3 rounded-lg bg-amber-50/70 p-4 text-sm sm:grid-cols-3">
              <input
                value={session.journalTitle}
                onChange={(e) => setSession({ ...session, journalTitle: e.target.value })}
                placeholder="期刊雜誌名稱"
                className="rounded-lg border border-amber-200 bg-white px-3 py-2"
              />
              <input
                value={session.journalDate}
                onChange={(e) => setSession({ ...session, journalDate: e.target.value })}
                placeholder="出版年月（近1-2年）"
                className="rounded-lg border border-amber-200 bg-white px-3 py-2"
              />
              <input
                value={session.articleTitle}
                onChange={(e) => setSession({ ...session, articleTitle: e.target.value })}
                placeholder="論文標題"
                className="rounded-lg border border-amber-200 bg-white px-3 py-2"
              />
            </div>
          )}

          {isLecture && (
            <div className="mt-4 grid gap-3 rounded-lg bg-purple-50/60 p-4 text-sm sm:grid-cols-2">
              <input
                value={session.lectureTopic}
                onChange={(e) => setSession({ ...session, lectureTopic: e.target.value })}
                placeholder="演講主題"
                className="rounded-lg border border-purple-200 bg-white px-3 py-2"
              />
              <input
                value={session.speakerAffiliation}
                onChange={(e) => setSession({ ...session, speakerAffiliation: e.target.value })}
                placeholder="演講者單位／職稱"
                className="rounded-lg border border-purple-200 bg-white px-3 py-2"
              />
            </div>
          )}
        </section>

        {/* Section 3: Inpatient List & #14 HIS Admission Note */}
        {isCaseModel && (
          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  三、HIS 住院名單匯入、選案與個案 Admission Note
                </h2>
                <p className="text-xs text-slate-500">
                  支援匯入前一日住院名單及該個案之 Admission Note（未來部署至院內自動串接大千 HIS）。
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleImportInpatients("MOCK_HIS")}
                  className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                >
                  一鍵匯入 HIS 住院名單
                </button>
                <button
                  type="button"
                  onClick={handleFetchHisAdmissionNote}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  一鍵匯入個案 Admission Note (HIS)
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={2}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="或貼上 HIS Excel 住院名單（病歷號, 床號, 科別, 主治醫師, 診斷, 住院天數, 照顧專師）"
                className="flex-1 rounded-lg border border-slate-300 p-2 text-xs"
              />
              <button
                type="button"
                onClick={() => handleImportInpatients("PASTE")}
                disabled={!pasteText.trim()}
                className="shrink-0 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-40"
              >
                解析匯入
              </button>
            </div>

            {session.inpatients.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="p-2">病歷號</th>
                      <th className="p-2">床號</th>
                      <th className="p-2">主治醫師</th>
                      <th className="p-2">住院天數</th>
                      <th className="p-2">診斷</th>
                      <th className="p-2 text-right">選案</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {session.inpatients.map((inp) => (
                      <tr key={inp.id} className={inp.selected ? "bg-sky-50/70" : ""}>
                        <td className="p-2 font-mono font-semibold">{inp.chartNo}</td>
                        <td className="p-2">{inp.bedNo}</td>
                        <td className="p-2">{inp.attendingName}</td>
                        <td className="p-2">{inp.admitDays} 天</td>
                        <td className="p-2">{inp.diagnosis}</td>
                        <td className="p-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectCandidate(inp.id)}
                            className={`rounded-md px-2.5 py-1 font-semibold ${
                              inp.selected
                                ? "bg-emerald-600 text-white"
                                : "border border-sky-300 bg-white text-sky-700"
                            }`}
                          >
                            {inp.selected ? "✓ 已選案" : "選為討論案"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* #14 Admission Note Box */}
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3">
              <label className="mb-1 block text-xs font-bold text-indigo-900">
                個案 Admission Note 內容（學員、主治醫師與科部主任皆可同步參閱；修改後點上方「儲存變更」）
              </label>
              <textarea
                rows={4}
                value={session.admissionNoteText}
                onChange={(e) => setSession({ ...session, admissionNoteText: e.target.value })}
                placeholder="可點擊上方「一鍵匯入個案 Admission Note (HIS)」或直接貼上入院病歷摘要..."
                className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 text-xs leading-relaxed"
              />
            </div>
          </section>
        )}

        {/* Section 4: Case Summary & Attendance + #11 One-Click Auto-Sign Missing VS + #9 Custom Sign-in Roster */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              四、學員 Discussion、病歷摘要 PDF 與三級簽核進度
            </h2>
            <div className="rounded-lg bg-slate-50 p-3 text-xs">
              <div className="font-bold text-slate-700">
                1. 學員繳交（{session.discussionAuthorName || "未繳交"}）
                {session.studentSignatureData && " · ✓ 學員已簽名"}
              </div>
              <div className="mt-1 max-h-28 overflow-y-auto whitespace-pre-wrap text-slate-600">
                {session.discussionText || "（尚未繳交）"}
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-sky-300 bg-sky-50/60 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100">
                <Upload className="h-4 w-4" />
                {session.caseSummaryFileName
                  ? `已附加病歷摘要 PDF：${session.caseSummaryFileName}`
                  : "上傳病歷摘要 PDF（匯出 PDF 時自動合併）"}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleUploadCaseSummaryPdf}
                  className="hidden"
                />
              </label>
              <textarea
                rows={2}
                value={session.caseSummaryText}
                onChange={(e) => setSession({ ...session, caseSummaryText: e.target.value })}
                placeholder="病歷摘要文字備註..."
                className="w-full rounded-lg border border-slate-300 p-2 text-xs"
              />
            </div>

            <div className="rounded-lg bg-teal-50/70 p-3 text-xs">
              <div className="font-bold text-teal-900">
                2. 主治醫師批改（{session.hostRating || "待批改"}）
                {session.hostReviewedAt && " · ✓ 已核章"}
              </div>
              <div className="mt-1 text-slate-700">{session.hostComment || "尚未批改"}</div>
            </div>

            <div className="rounded-lg bg-orange-50/70 p-3 text-xs">
              <div className="font-bold text-orange-900">
                3. 科部主任複簽（{session.chiefReviewerName || "待複簽"}）
                {session.chiefReviewedAt && (
                  <span className="ml-1 inline-flex items-center gap-0.5 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> 已完成複簽結案
                  </span>
                )}
              </div>
              {session.chiefComment && <div className="mt-1 text-slate-700">{session.chiefComment}</div>}
            </div>
          </div>

          {/* Attendance & #9 Custom Roster & #11 One-Click Auto-Sign VS */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-800">
                五、電子簽到管理（目前 {session.attendances.length} 人）
              </h2>
              <button
                type="button"
                onClick={() => setShowRosterModal(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Users className="h-3.5 w-3.5" />
                手動修改本場簽到表名單
              </button>
            </div>

            {/* #11 One-click auto-sign missing VS */}
            <button
              type="button"
              onClick={handleAutoSignMissingVS}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-teal-700"
            >
              <UserCheck className="h-4 w-4" />
              課後一鍵補簽「本場未簽名之所有主治醫師」（電子簽到／HIS簽名連結）
            </button>

            <div className="flex items-center gap-2 pt-1">
              <select
                value={manualAttendeeId}
                onChange={(e) => setManualAttendeeId(e.target.value)}
                className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              >
                <option value="">單筆手動補登簽到...</option>
                {staff.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name} ({ROLE_LABELS[st.role]} / {DEPARTMENT_LABELS[st.department]})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleAdminManualAttend}
                disabled={!manualAttendeeId}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900 disabled:opacity-40"
              >
                <UserPlus className="h-3.5 w-3.5" />
                補登
              </button>
            </div>

            <div className="max-h-64 space-y-1.5 overflow-y-auto">
              {session.attendances.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-slate-800">{a.name}</span>
                    <span className="ml-1.5 text-[11px] text-slate-500">
                      {ROLE_LABELS[a.role]} ·{" "}
                      {a.method === "QR"
                        ? "QR現場"
                        : a.method === "KIOSK"
                        ? "平板傳閱"
                        : a.method === "AUTO_VS"
                        ? "一鍵補簽VS"
                        : "後台補登"}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.signatureData ? (
                      <img
                        src={a.signatureData}
                        alt={a.name}
                        className="h-7 w-16 rounded border bg-white object-contain"
                      />
                    ) : (
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                        電子簽到
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveAttendance(a.id)}
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {session.attendances.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-400">尚無簽到紀錄</p>
              )}
            </div>
          </div>
        </section>
      </main>

      {/* #9 Per-Session Custom Sign-in Roster Modal */}
      {showRosterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  手動修改本場簽到表名單（已自訂 {session.customSignInIds.length} 人）
                </h3>
                <p className="text-xs text-slate-500">
                  勾選本場簽到表應列出之人員；若全部清空則依科別自動帶入。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRosterModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="my-2 flex gap-2">
              <button
                type="button"
                onClick={() =>
                  setSession({
                    ...session,
                    customSignInIds: staff
                      .filter(
                        (s) =>
                          s.active &&
                          s.role !== "MA" &&
                          (session.department === "ALL" || s.department === session.department)
                      )
                      .map((s) => s.id),
                  })
                }
                className="rounded border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700"
              >
                全選該科（排除 MA）
              </button>
              <button
                type="button"
                onClick={() => setSession({ ...session, customSignInIds: [] })}
                className="rounded border border-slate-200 px-2.5 py-1 text-xs text-slate-600"
              >
                清除自訂（恢復自動）
              </button>
            </div>

            <div className="flex-1 overflow-y-auto pr-1">
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {staff
                  .filter((s) => s.active)
                  .map((s) => {
                    const checked = session.customSignInIds.includes(s.id);
                    return (
                      <label
                        key={s.id}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                          checked
                            ? "border-sky-500 bg-sky-50 font-semibold text-sky-900"
                            : "border-slate-200 bg-white text-slate-700"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCustomSignIn(s.id)}
                          className="accent-sky-600"
                        />
                        <span className="truncate">
                          {s.name} ({ROLE_LABELS[s.role]})
                        </span>
                      </label>
                    );
                  })}
              </div>
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={async () => {
                  await updateSignInSettings({ customSignInIds: session.customSignInIds });
                  setShowRosterModal(false);
                }}
                className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
              >
                儲存本場簽到表名單
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
