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
  Presentation,
  Printer,
  Save,
  ShieldAlert,
  Trash2,
  Upload,
  UserPlus,
} from "lucide-react";
import {
  DEPARTMENT_LABELS,
  MEETING_TYPES,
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

  const load = useCallback(async () => {
    const [sesRes, stRes] = await Promise.all([
      fetch(`/api/sessions/${id}`),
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
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3000);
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
      }),
    });
    setSaving(false);
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      showNotice("已儲存會議設定！");
    } else {
      showNotice("儲存失敗（請確認已登入教研部控制台）");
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

  const handleSelectCandidate = async (candidateId: string) => {
    if (!session) return;
    const res = await fetch(`/api/sessions/${session.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ _mode: "SELECT_CASE", candidateId }),
    });
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
      showNotice("已選定今日討論個案，並帶入封面與作業表單！");
    }
  };

  const handleUploadCaseSummaryPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!session || !e.target.files?.[0]) return;
    const file = e.target.files[0];
    if (file.size > 4 * 1024 * 1024) {
      alert("試用階段單一 PDF 請小於 4MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      const res = await fetch(`/api/sessions/${session.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          _mode: "ATTACH_SUMMARY",
          caseSummaryFileName: file.name,
          caseSummaryFileData: dataUrl,
          caseSummaryText: session.caseSummaryText,
        }),
      });
      if (res.ok) {
        const d = await res.json();
        setSession(d.session);
        showNotice(`已上傳病歷摘要「${file.name}」，匯出 PDF 時將自動合併於 Discussion 後方！`);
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
        method: "ADMIN_MANUAL",
        note: "教研部後台補登",
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setSession(d.session);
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

  if (loading) {
    return <div className="p-10 text-center text-slate-500">載入會議資料中...</div>;
  }
  if (!session) {
    return (
      <div className="p-10 text-center">
        <p className="text-slate-600">找不到該場會議</p>
        <Link href="/" className="mt-3 inline-block text-sky-600 underline">
          返回教研部控制台
        </Link>
      </div>
    );
  }

  const cfg = MEETING_TYPES[session.type];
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
              <div className="flex items-center gap-2">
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
                {session.date} · {session.startTime}-{session.endTime} · {session.location} · {cfg.ruleSummary}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={`/api/export?format=pdf&sessionId=${session.id}`}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
            >
              <FileText className="h-3.5 w-3.5" />
              下載 PDF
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

        {/* Section 1: QR Codes & Shareable Links */}
        <section>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-500">
            一、專屬電子化作業與現場簽到連結（免登入帳號，直接分享給醫師與專師）
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <QrCodeBox
              path={`/p/${session.accessToken}/signin`}
              title="現場電子簽到（手機 QR 掃碼）"
              subtitle="投影於會議室或貼至科內群組，支援手寫簽名"
            />
            <QrCodeBox
              path={`/p/${session.accessToken}/signin?mode=kiosk`}
              title="平板傳閱簽名表（Kiosk 模式）"
              subtitle="列出全科主治醫師與專師格子，輪流點名手寫簽名"
            />
            <QrCodeBox
              path={`/p/${session.accessToken}/work`}
              title="老師批改／學員作業繳交連結"
              subtitle="專師填寫 Discussion · 主持醫師選案與寫 Comment"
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
                {isLecture ? "演講者（院內選擇或下方手填）" : "主持醫師"}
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="">（自訂／院外講師）</option>
                {staff
                  .filter((s) => s.role === "CHIEF" || s.role === "VS")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({ROLE_LABELS[s.role]} / {DEPARTMENT_LABELS[s.department]})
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
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              >
                <option value="">（待指定／依選案帶入）</option>
                {staff
                  .filter((s) => s.role === "NP" || s.role === "RESIDENT")
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({ROLE_LABELS[s.role]} / {DEPARTMENT_LABELS[s.department]})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          {/* Type-specific Fields */}
          {isCaseModel && (
            <div className="mt-4 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  病歷號（雲端試用請去識別化）
                </label>
                <input
                  value={session.patientChartNo}
                  onChange={(e) => setSession({ ...session, patientChartNo: e.target.value })}
                  placeholder="DEMO-8801"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">床號</label>
                <input
                  value={session.patientBedNo}
                  onChange={(e) => setSession({ ...session, patientBedNo: e.target.value })}
                  placeholder="7A-02"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">主要診斷</label>
                <input
                  value={session.patientDiagnosis}
                  onChange={(e) => setSession({ ...session, patientDiagnosis: e.target.value })}
                  placeholder="Community-acquired pneumonia"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                />
              </div>
            </div>
          )}

          {isJournal && (
            <div className="mt-4 grid gap-3 rounded-lg bg-amber-50/70 p-4 text-sm sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-amber-900">期刊雜誌名稱</label>
                <input
                  value={session.journalTitle}
                  onChange={(e) => setSession({ ...session, journalTitle: e.target.value })}
                  placeholder="NEJM / Lancet / JAMA"
                  className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-amber-900">出版年月（近半年～一年）</label>
                <input
                  value={session.journalDate}
                  onChange={(e) => setSession({ ...session, journalDate: e.target.value })}
                  placeholder="2026-08"
                  className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-amber-900">論文標題</label>
                <input
                  value={session.articleTitle}
                  onChange={(e) => setSession({ ...session, articleTitle: e.target.value })}
                  className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2"
                />
              </div>
            </div>
          )}

          {isLecture && (
            <div className="mt-4 grid gap-3 rounded-lg bg-purple-50/60 p-4 text-sm sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-purple-900">演講主題</label>
                <input
                  value={session.lectureTopic}
                  onChange={(e) => setSession({ ...session, lectureTopic: e.target.value })}
                  className="w-full rounded-lg border border-purple-200 bg-white px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-purple-900">演講者所屬機構／職稱</label>
                <input
                  value={session.speakerAffiliation}
                  onChange={(e) => setSession({ ...session, speakerAffiliation: e.target.value })}
                  className="w-full rounded-lg border border-purple-200 bg-white px-3 py-2"
                />
              </div>
            </div>
          )}
        </section>

        {/* Section 3: Inpatient Candidate List (for Morning / Case / M&M) */}
        {isCaseModel && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-800">
                  三、前一日住院名單匯入與選案（{session.type.startsWith("MORNING") ? "自動篩選 3 日內住院" : "該科系住院名單"}）
                </h2>
                <p className="text-xs text-slate-500">
                  試用階段可一鍵載入模擬 HIS 名單或貼上 CSV；未來部署於院內後自動串接 HIS 抓取。
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleImportInpatients("MOCK_HIS")}
                className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-100"
              >
                一鍵匯入範例 HIS 住院名單（去識別化）
              </button>
            </div>

            <div className="mt-3 flex flex-col gap-2 sm:flex-row">
              <textarea
                rows={2}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="或直接從 Excel 貼上（欄位：病歷號, 床號, 科別, 主治醫師, 診斷, 住院天數, 照顧專師）"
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
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b bg-slate-50 text-slate-600">
                      <th className="p-2">病歷號</th>
                      <th className="p-2">床號</th>
                      <th className="p-2">主治醫師</th>
                      <th className="p-2">住院天數</th>
                      <th className="p-2">診斷</th>
                      <th className="p-2">照顧者</th>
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
                        <td className="p-2">{inp.caregiverName || "-"}</td>
                        <td className="p-2 text-right">
                          <button
                            type="button"
                            onClick={() => handleSelectCandidate(inp.id)}
                            className={`rounded-md px-2.5 py-1 font-semibold ${
                              inp.selected
                                ? "bg-emerald-600 text-white"
                                : "border border-sky-300 bg-white text-sky-700 hover:bg-sky-50"
                            }`}
                          >
                            {inp.selected ? "✓ 已選為討論案" : "選為討論案"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Section 4: Discussion, Case Summary PDF Attachment & Host Review Preview */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              四、學員 Discussion 與教研部病歷摘要附件
            </h2>
            <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              <div className="mb-1 font-semibold text-slate-500">
                學員繳交內容（{session.discussionAuthorName || "尚未繳交"}）：
              </div>
              <div className="max-h-40 overflow-y-auto whitespace-pre-wrap">
                {session.discussionText || "尚未收到學員 Discussion（請傳送「作業連結」給專師/住院醫師填寫）"}
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
              <label className="block text-xs font-semibold text-slate-700">
                教研部上傳病歷摘要 PDF（匯出 PDF 時將自動合併於 Discussion 後方）
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-sky-300 bg-sky-50/60 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100">
                <Upload className="h-4 w-4" />
                {session.caseSummaryFileName
                  ? `已附加：${session.caseSummaryFileName}（點此更換）`
                  : "選擇病歷摘要 PDF 檔案"}
                <input
                  type="file"
                  accept="application/pdf"
                  onChange={handleUploadCaseSummaryPdf}
                  className="hidden"
                />
              </label>
              <textarea
                rows={3}
                value={session.caseSummaryText}
                onChange={(e) => setSession({ ...session, caseSummaryText: e.target.value })}
                placeholder="或輸入去識別化病歷摘要文字備註（點上方「儲存變更」保存）"
                className="w-full rounded-lg border border-slate-300 p-2 text-xs"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-slate-800">
              五、主持醫師批改狀態 & 電子簽到名單 ({session.attendances.length} 人)
            </h2>

            <div className="mt-3 rounded-lg bg-emerald-50/70 p-3 text-xs text-slate-700">
              <div className="flex items-center justify-between font-semibold text-emerald-900">
                <span>主持醫師 Comment（評核：{session.hostRating || "待批改"}）</span>
                {session.hostReviewedAt && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    已核章結案
                  </span>
                )}
              </div>
              <p className="mt-1 whitespace-pre-wrap">
                {session.hostComment || "主持醫師尚未透過批改連結填寫 Comment"}
              </p>
              {session.hostSignatureData && (
                <img
                  src={session.hostSignatureData}
                  alt="Host signature"
                  className="mt-2 h-12 rounded border border-emerald-200 bg-white px-2"
                />
              )}
            </div>

            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="mb-2 flex items-center gap-2">
                <select
                  value={manualAttendeeId}
                  onChange={(e) => setManualAttendeeId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                >
                  <option value="">選擇人員進行教研部後台補登簽到...</option>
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

              <div className="max-h-48 space-y-1.5 overflow-y-auto">
                {session.attendances.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-slate-800">{a.name}</span>
                      <span className="ml-1.5 text-slate-500">
                        {ROLE_LABELS[a.role]} ·{" "}
                        {a.method === "QR" ? "QR簽到" : a.method === "KIOSK" ? "平板傳閱" : "後台補登"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {a.signatureData && (
                        <img
                          src={a.signatureData}
                          alt={a.name}
                          className="h-7 w-16 rounded border bg-white object-contain"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveAttendance(a.id)}
                        className="text-slate-400 hover:text-rose-600"
                        title="移除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {session.attendances.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-400">尚無簽到紀錄</p>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
