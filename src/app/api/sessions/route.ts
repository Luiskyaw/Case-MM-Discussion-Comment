import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  deleteMonthSessions,
  getSessionByIdOrToken,
  listCourseRules,
  listSessions,
  listStaff,
  saveSession,
} from "@/lib/store";
import { isAdminAuthenticated } from "@/lib/auth";
import { validateScheduleConflicts } from "@/lib/scheduler";
import { getMeetingConfig, MeetingSession, MeetingType } from "@/types/mededu";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month") || undefined;
    const type = searchParams.get("type") || undefined;
    const [sessions, staff] = await Promise.all([
      listSessions(month, type),
      listStaff(),
    ]);
    const conflicts = validateScheduleConflicts(sessions, staff);
    return NextResponse.json({ sessions, conflicts });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "無法讀取課程列表" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<MeetingSession>;
    const type: MeetingType = body.type || "CASE_INTERNAL";
    const cfg = getMeetingConfig(type);
    const rules = await listCourseRules();
    const matchedRule = rules.find((r) => r.type === type);

    const session: MeetingSession = {
      id: crypto.randomUUID(),
      accessToken: crypto.randomBytes(6).toString("hex"),
      type,
      department: body.department || matchedRule?.department || "ALL",
      title: body.title || matchedRule?.name || cfg.label,
      date: body.date || new Date().toISOString().slice(0, 10),
      startTime: body.startTime || matchedRule?.defaultStartTime || cfg.defaultStartTime,
      endTime: body.endTime || matchedRule?.defaultEndTime || cfg.defaultEndTime,
      location: body.location || matchedRule?.defaultLocation || cfg.defaultLocation,
      locked: body.locked ?? true,
      status: "SCHEDULED",
      hostId: body.hostId ?? null,
      hostName: body.hostName || "待指定",
      presenterId: body.presenterId ?? null,
      presenterName: body.presenterName || "",
      patientChartNo: body.patientChartNo || "",
      patientBedNo: body.patientBedNo || "",
      patientDiagnosis: body.patientDiagnosis || "",
      admissionNoteText: "",
      admissionNoteFileName: "",
      admissionNoteFileData: "",
      journalTitle: body.journalTitle || "",
      articleTitle: body.articleTitle || "",
      journalDate: body.journalDate || "",
      lectureTopic: body.lectureTopic || "",
      speakerAffiliation: body.speakerAffiliation || "",
      mmCategory: body.mmCategory || "",
      mmRootCause: body.mmRootCause || "",
      mmImprovement: body.mmImprovement || "",
      isConfidential:
        body.isConfidential ?? (type === "MM_INTERNAL" || type === "MM_SURGERY"),
      discussionText: "",
      discussionAuthorId: null,
      discussionAuthorName: "",
      studentSignatureData: "",
      discussionSubmittedAt: null,
      caseSummaryFileName: "",
      caseSummaryFileData: "",
      caseSummaryText: "",
      teacherRevisedText: "",
      hostComment: "",
      hostRating: "",
      hostSignatureData: "",
      hostReviewedAt: null,
      chiefReviewerName: "",
      chiefComment: "",
      chiefSignatureData: "",
      chiefReviewedAt: null,
      signInPin: String(Math.floor(1000 + Math.random() * 9000)),
      signInPinRequired: true,
      signInOpen: true,
      customSignInIds: [...(matchedRule?.defaultSignInIds || [])],
      inpatients: [],
      attendances: [],
    };

    const saved = await saveSession(session);
    return NextResponse.json({ session: saved });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "建立課程失敗" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as {
      action: "SWAP_SLOTS" | "SWAP_HOSTS" | "MOVE_DATE";
      sourceId: string;
      targetId?: string;
      newDate?: string;
      newStartTime?: string;
      newEndTime?: string;
    };

    const source = await getSessionByIdOrToken(body.sourceId);
    if (!source) return NextResponse.json({ error: "找不到來源課程" }, { status: 404 });

    if (body.action === "MOVE_DATE" && body.newDate) {
      source.date = body.newDate;
      if (body.newStartTime) source.startTime = body.newStartTime;
      if (body.newEndTime) source.endTime = body.newEndTime;
      await saveSession(source);
      return NextResponse.json({ ok: true, session: source });
    }

    if (!body.targetId) {
      return NextResponse.json({ error: "缺少目標課程 ID" }, { status: 400 });
    }
    const target = await getSessionByIdOrToken(body.targetId);
    if (!target) return NextResponse.json({ error: "找不到目標課程" }, { status: 404 });

    if (body.action === "SWAP_HOSTS") {
      const tmpHostId = source.hostId;
      const tmpHostName = source.hostName;
      source.hostId = target.hostId;
      source.hostName = target.hostName;
      target.hostId = tmpHostId;
      target.hostName = tmpHostName;
    } else if (body.action === "SWAP_SLOTS") {
      const tmpDate = source.date;
      const tmpStart = source.startTime;
      const tmpEnd = source.endTime;
      source.date = target.date;
      source.startTime = target.startTime;
      source.endTime = target.endTime;
      target.date = tmpDate;
      target.startTime = tmpStart;
      target.endTime = tmpEnd;
    }

    await Promise.all([saveSession(source), saveSession(target)]);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "調整排課失敗" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const { searchParams } = new URL(req.url);
    const month = searchParams.get("month");
    if (!month || !/^\d{4}-\d{2}$/.test(month)) {
      return NextResponse.json({ error: "請提供有效的月份格式 (YYYY-MM)" }, { status: 400 });
    }
    const deletedCount = await deleteMonthSessions(month);
    return NextResponse.json({ ok: true, deletedCount });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "刪除整月課程失敗" }, { status: 500 });
  }
}
