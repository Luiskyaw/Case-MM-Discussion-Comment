import { NextRequest, NextResponse } from "next/server";
import { deleteSession, getSessionByIdOrToken, saveSession } from "@/lib/store";
import { isAdminAuthenticated } from "@/lib/auth";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getSessionByIdOrToken(id);
    if (!session) return NextResponse.json({ error: "找不到該場會議" }, { status: 404 });
    return NextResponse.json({ session });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "讀取失敗" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getSessionByIdOrToken(id);
    if (!session) return NextResponse.json({ error: "找不到該場會議" }, { status: 404 });

    const body = await req.json();
    const mode = body._mode as
      | "ADMIN_EDIT"
      | "SELECT_CASE"
      | "SUBMIT_DISCUSSION"
      | "ATTACH_SUMMARY"
      | "HOST_REVIEW"
      | "JOURNAL_ASSIGN"
      | undefined;

    // Admin-only actions require admin auth
    if (mode === "ADMIN_EDIT" || mode === "ATTACH_SUMMARY" || !mode) {
      if (!(await isAdminAuthenticated())) {
        return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
      }
    }

    if (mode === "SELECT_CASE") {
      const candidateId = body.candidateId as string | undefined;
      if (candidateId) {
        session.inpatients = session.inpatients.map((i) => ({
          ...i,
          selected: i.id === candidateId,
        }));
        const chosen = session.inpatients.find((i) => i.id === candidateId);
        if (chosen) {
          session.patientChartNo = chosen.chartNo;
          session.patientBedNo = chosen.bedNo;
          session.patientDiagnosis = chosen.diagnosis;
          if (chosen.caregiverName && !session.presenterName) {
            session.presenterName = chosen.caregiverName;
          }
        }
      } else {
        session.patientChartNo = body.patientChartNo ?? session.patientChartNo;
        session.patientBedNo = body.patientBedNo ?? session.patientBedNo;
        session.patientDiagnosis = body.patientDiagnosis ?? session.patientDiagnosis;
      }
      if (body.presenterName !== undefined) session.presenterName = body.presenterName;
      if (body.presenterId !== undefined) session.presenterId = body.presenterId;
      if (session.status === "SCHEDULED" || session.status === "LIST_READY") {
        session.status = "CASE_SELECTED";
      }
    } else if (mode === "JOURNAL_ASSIGN") {
      session.journalTitle = body.journalTitle ?? session.journalTitle;
      session.articleTitle = body.articleTitle ?? session.articleTitle;
      session.journalDate = body.journalDate ?? session.journalDate;
      if (body.presenterId !== undefined) session.presenterId = body.presenterId;
      if (body.presenterName !== undefined) session.presenterName = body.presenterName;
      if (session.status === "SCHEDULED" || session.status === "LIST_READY") {
        session.status = "CASE_SELECTED";
      }
    } else if (mode === "SUBMIT_DISCUSSION") {
      session.discussionText = body.discussionText ?? session.discussionText;
      session.discussionAuthorId = body.discussionAuthorId ?? session.discussionAuthorId;
      session.discussionAuthorName = body.discussionAuthorName ?? session.discussionAuthorName;
      session.discussionSubmittedAt = new Date().toISOString();
      if (body.mmCategory !== undefined) session.mmCategory = body.mmCategory;
      if (body.mmRootCause !== undefined) session.mmRootCause = body.mmRootCause;
      if (body.mmImprovement !== undefined) session.mmImprovement = body.mmImprovement;
      if (
        session.status === "SCHEDULED" ||
        session.status === "LIST_READY" ||
        session.status === "CASE_SELECTED"
      ) {
        session.status = session.type === "JOURNAL_CLUB" ? "SUMMARY_ATTACHED" : "DISCUSSION_SUBMITTED";
      }
    } else if (mode === "ATTACH_SUMMARY") {
      session.caseSummaryFileName = body.caseSummaryFileName ?? session.caseSummaryFileName;
      session.caseSummaryFileData = body.caseSummaryFileData ?? session.caseSummaryFileData;
      session.caseSummaryText = body.caseSummaryText ?? session.caseSummaryText;
      if (session.status !== "COMPLETED") {
        session.status = "SUMMARY_ATTACHED";
      }
    } else if (mode === "HOST_REVIEW") {
      session.hostComment = body.hostComment ?? session.hostComment;
      session.hostRating = body.hostRating ?? session.hostRating;
      session.hostSignatureData = body.hostSignatureData ?? session.hostSignatureData;
      session.hostReviewedAt = new Date().toISOString();
      if (body.mmRootCause !== undefined) session.mmRootCause = body.mmRootCause;
      if (body.mmImprovement !== undefined) session.mmImprovement = body.mmImprovement;
      session.status = "COMPLETED";
    } else {
      // General ADMIN_EDIT
      const updatableKeys = [
        "title",
        "date",
        "startTime",
        "endTime",
        "location",
        "locked",
        "status",
        "department",
        "hostId",
        "hostName",
        "presenterId",
        "presenterName",
        "patientChartNo",
        "patientBedNo",
        "patientDiagnosis",
        "journalTitle",
        "articleTitle",
        "journalDate",
        "lectureTopic",
        "speakerAffiliation",
        "mmCategory",
        "mmRootCause",
        "mmImprovement",
        "isConfidential",
        "discussionText",
        "caseSummaryText",
        "hostComment",
        "hostRating",
      ] as const;
      for (const k of updatableKeys) {
        if (body[k] !== undefined) {
          (session as any)[k] = body[k];
        }
      }
    }

    const saved = await saveSession(session);
    return NextResponse.json({ session: saved });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "更新失敗" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const { id } = await context.params;
    await deleteSession(id);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "刪除失敗" }, { status: 500 });
  }
}
