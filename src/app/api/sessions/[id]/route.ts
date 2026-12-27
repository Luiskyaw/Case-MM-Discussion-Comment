import { NextRequest, NextResponse } from "next/server";
import { deleteSession, getSessionByIdOrToken, saveSession } from "@/lib/store";
import { isAdminAuthenticated } from "@/lib/auth";
import { cloudTrialHisAdapter } from "@/lib/integrations/his-adapter";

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
      | "ATTACH_ADMISSION_NOTE"
      | "HOST_REVIEW"
      | "CHIEF_REVIEW"
      | "JOURNAL_ASSIGN"
      | "UPDATE_SIGNIN_SETTINGS"
      | undefined;

    if (
      mode === "ADMIN_EDIT" ||
      mode === "ATTACH_SUMMARY" ||
      mode === "ATTACH_ADMISSION_NOTE" ||
      mode === "UPDATE_SIGNIN_SETTINGS" ||
      !mode
    ) {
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
      // Lock student edits once teacher has finished grading!
      if (session.hostReviewedAt || session.status === "HOST_REVIEWED" || session.status === "COMPLETED") {
        return NextResponse.json(
          { error: "主治醫師已完成批改，學員無法再修改作業內容。" },
          { status: 403 }
        );
      }
      session.discussionText = body.discussionText ?? session.discussionText;
      session.discussionAuthorId = body.discussionAuthorId ?? session.discussionAuthorId;
      session.discussionAuthorName = body.discussionAuthorName ?? session.discussionAuthorName;
      session.studentSignatureData = body.studentSignatureData ?? session.studentSignatureData;
      session.discussionSubmittedAt = new Date().toISOString();
      if (body.mmCategory !== undefined) session.mmCategory = body.mmCategory;
      if (body.mmRootCause !== undefined) session.mmRootCause = body.mmRootCause;
      if (body.mmImprovement !== undefined) session.mmImprovement = body.mmImprovement;
      if (
        session.status === "SCHEDULED" ||
        session.status === "LIST_READY" ||
        session.status === "CASE_SELECTED"
      ) {
        session.status =
          session.type.startsWith("JOURNAL") ? "SUMMARY_ATTACHED" : "DISCUSSION_SUBMITTED";
      }
    } else if (mode === "ATTACH_SUMMARY") {
      session.caseSummaryFileName = body.caseSummaryFileName ?? session.caseSummaryFileName;
      session.caseSummaryFileData = body.caseSummaryFileData ?? session.caseSummaryFileData;
      session.caseSummaryText = body.caseSummaryText ?? session.caseSummaryText;
      if (session.status !== "HOST_REVIEWED" && session.status !== "COMPLETED") {
        session.status = "SUMMARY_ATTACHED";
      }
    } else if (mode === "ATTACH_ADMISSION_NOTE") {
      if (body.source === "MOCK_HIS") {
        const fetched = await cloudTrialHisAdapter.fetchAdmissionNote({
          chartNo: session.patientChartNo,
          diagnosis: session.patientDiagnosis,
          bedNo: session.patientBedNo,
        });
        session.admissionNoteText = fetched.text;
      } else {
        session.admissionNoteText = body.admissionNoteText ?? session.admissionNoteText;
        session.admissionNoteFileName = body.admissionNoteFileName ?? session.admissionNoteFileName;
        session.admissionNoteFileData = body.admissionNoteFileData ?? session.admissionNoteFileData;
      }
    } else if (mode === "HOST_REVIEW") {
      session.teacherRevisedText = body.teacherRevisedText ?? session.teacherRevisedText;
      session.hostComment = body.hostComment ?? session.hostComment;
      session.hostRating = body.hostRating ?? session.hostRating;
      session.hostSignatureData = body.hostSignatureData ?? session.hostSignatureData;
      session.hostReviewedAt = new Date().toISOString();
      if (body.mmRootCause !== undefined) session.mmRootCause = body.mmRootCause;
      if (body.mmImprovement !== undefined) session.mmImprovement = body.mmImprovement;
      session.status = session.chiefReviewedAt ? "COMPLETED" : "HOST_REVIEWED";
    } else if (mode === "CHIEF_REVIEW") {
      session.chiefReviewerName = body.chiefReviewerName ?? session.chiefReviewerName;
      session.chiefComment = body.chiefComment ?? session.chiefComment;
      session.chiefSignatureData = body.chiefSignatureData ?? session.chiefSignatureData;
      session.chiefReviewedAt = new Date().toISOString();
      session.status = "COMPLETED";
    } else if (mode === "UPDATE_SIGNIN_SETTINGS") {
      if (body.rotatePin) {
        session.signInPin = String(Math.floor(1000 + Math.random() * 9000));
      } else if (body.signInPin !== undefined) {
        session.signInPin = String(body.signInPin);
      }
      if (body.signInPinRequired !== undefined) session.signInPinRequired = Boolean(body.signInPinRequired);
      if (body.signInOpen !== undefined) session.signInOpen = Boolean(body.signInOpen);
      if (Array.isArray(body.customSignInIds)) session.customSignInIds = body.customSignInIds;
    } else {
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
        "admissionNoteText",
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
        "chiefReviewerName",
        "chiefComment",
        "customSignInIds",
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
