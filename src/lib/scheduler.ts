import crypto from "crypto";
import {
  CourseRule,
  MeetingSession,
  MeetingType,
  StaffMember,
} from "@/types/mededu";

export interface AutoScheduleRequest {
  year: number;
  month: number; // 1-12
  enabledTypes?: MeetingType[];
}

export interface ConflictWarning {
  sessionId: string;
  severity: "ERROR" | "WARNING";
  message: string;
}

function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getDatesInMonth(year: number, month: number): { date: string; dow: number; day: number; weekIndex: number }[] {
  const daysInMonth = new Date(year, month, 0).getDate();
  const dowCounts: Record<number, number> = {};
  const list: { date: string; dow: number; day: number; weekIndex: number }[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month - 1, d);
    const dow = dt.getDay();
    dowCounts[dow] = (dowCounts[dow] || 0) + 1;
    list.push({ date: formatDate(year, month, d), dow, day: d, weekIndex: dowCounts[dow] });
  }
  return list;
}

function generatePin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function scoreCandidate(
  staff: StaffMember,
  date: string,
  dow: number,
  weekIndex: number,
  meetingType: MeetingType,
  assignedCounts: Record<string, number>,
  assignedDates: Record<string, Set<string>>,
  isInRotationList: boolean
): number {
  const pref = staff.preferences;
  if (!staff.active) return -9999;
  if (pref.unavailableDates.includes(date)) return -9999;
  // Exclude types applies ONLY to auto-scheduling (manual scheduling is always allowed!)
  if (pref.excludeTypes.includes(meetingType)) return -9999;
  if (assignedDates[staff.id]?.has(date)) return -5000;

  const currentCount = assignedCounts[staff.id] || 0;
  if (pref.maxPerMonth > 0 && currentCount >= pref.maxPerMonth) return -2000;

  let score = 100 - currentCount * 22;
  if (isInRotationList) score += 30;
  if (pref.preferredTypes.includes(meetingType)) score += 25;
  if (pref.preferredDays.includes(dow)) score += 20;
  if (pref.avoidDays.includes(dow)) score -= 35;

  // Special hospital skill note: e.g. 李明彰偏好第三週星期二早上
  if (pref.notes.includes("第三週") && weekIndex === 3) score += 35;
  if (pref.notes.includes("第二週") && weekIndex === 2) score += 35;

  return score;
}

function pickBestStaff(
  candidates: StaffMember[],
  date: string,
  dow: number,
  weekIndex: number,
  meetingType: MeetingType,
  assignedCounts: Record<string, number>,
  assignedDates: Record<string, Set<string>>,
  rotationSet: Set<string>
): StaffMember | null {
  if (candidates.length === 0) return null;
  const scored = candidates
    .map((s) => ({
      staff: s,
      score: scoreCandidate(
        s,
        date,
        dow,
        weekIndex,
        meetingType,
        assignedCounts,
        assignedDates,
        rotationSet.has(s.name)
      ),
    }))
    .sort((a, b) => b.score - a.score);

  if (scored[0].score <= -9000) return null;
  return scored[0].staff;
}

function shouldRunThisMonth(rule: CourseRule, month: number): boolean {
  if (!rule.enabled) return false;
  if (rule.frequency === "WEEKLY" || rule.frequency === "MONTHLY") return true;
  if (rule.frequency === "QUARTERLY") {
    // 1, 4, 7, 10 月 (or 3, 6, 9, 12 — let's use Q1=1, Q2=4, Q3=7, Q4=10, and also allow 12 for trial visibility!)
    return [1, 4, 7, 10, 12].includes(month);
  }
  if (rule.frequency === "SEMIANNUAL") {
    return [3, 9, 12].includes(month);
  }
  return false;
}

/**
 * Rule-driven Auto-Scheduling Engine:
 * Reads editable `CourseRule` skill definitions + `StaffMember` preferences.
 */
export function generateMonthlySchedule(
  req: AutoScheduleRequest,
  staffList: StaffMember[],
  existingSessions: MeetingSession[],
  courseRules: CourseRule[]
): { created: MeetingSession[]; preservedLocked: number; warnings: string[] } {
  const { year, month } = req;
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const dates = getDatesInMonth(year, month);
  const warnings: string[] = [];

  const lockedSessions = existingSessions.filter(
    (s) => s.date.startsWith(monthPrefix) && s.locked
  );

  const assignedCounts: Record<string, number> = {};
  const assignedDates: Record<string, Set<string>> = {};
  const occupiedSlotKeys = new Set<string>();

  const recordAssignment = (staffId: string | null | undefined, date: string) => {
    if (!staffId) return;
    assignedCounts[staffId] = (assignedCounts[staffId] || 0) + 1;
    if (!assignedDates[staffId]) assignedDates[staffId] = new Set();
    assignedDates[staffId].add(date);
  };

  for (const s of lockedSessions) {
    recordAssignment(s.hostId, s.date);
    recordAssignment(s.presenterId, s.date);
    occupiedSlotKeys.add(`${s.date}|${s.type}`);
  }

  const enabledFilter = req.enabledTypes && req.enabledTypes.length > 0 ? new Set(req.enabledTypes) : null;
  const created: MeetingSession[] = [];

  const activeLearners = staffList.filter(
    (s) => s.active && (s.role === "NP" || s.role === "RESIDENT")
  );

  for (const rule of courseRules) {
    if (enabledFilter && !enabledFilter.has(rule.type)) continue;
    if (!shouldRunThisMonth(rule, month)) continue;

    // Determine target dates in this month for this rule
    const matchingDowDates = dates.filter((d) => d.dow === rule.defaultDayOfWeek);
    let targetDates: typeof dates = [];
    if (rule.frequency === "WEEKLY") {
      targetDates = matchingDowDates;
    } else {
      const idx = Math.max(0, (rule.defaultWeekOfMonth || 1) - 1);
      const chosen = matchingDowDates[idx] || matchingDowDates[matchingDowDates.length - 1];
      if (chosen) targetDates = [chosen];
    }

    const rotationSet = new Set(rule.rotationDoctors);
    // Candidate hosts: prioritize staff listed in rule.rotationDoctors, else staff matching department & preferredTypes
    let hostPool = staffList.filter(
      (s) => s.active && (rotationSet.has(s.name) || s.preferences.preferredTypes.includes(rule.type))
    );
    if (hostPool.length === 0 && rule.workflowModel !== "LECTURE") {
      hostPool = staffList.filter(
        (s) =>
          s.active &&
          (s.role === "VP" || s.role === "VS" || s.role === "CHIEF") &&
          (rule.department === "ALL" || s.department === rule.department)
      );
    }

    const presenterPool = activeLearners.filter(
      (s) => rule.department === "ALL" || s.department === rule.department
    );

    for (const { date, dow, weekIndex } of targetDates) {
      if (occupiedSlotKeys.has(`${date}|${rule.type}`)) continue;

      const host = pickBestStaff(
        hostPool,
        date,
        dow,
        weekIndex,
        rule.type,
        assignedCounts,
        assignedDates,
        rotationSet
      );

      let presenter: StaffMember | null = null;
      if (rule.workflowModel === "JOURNAL" || rule.type === "CHART_WRITING") {
        presenter = pickBestStaff(
          presenterPool.length > 0 ? presenterPool : activeLearners,
          date,
          dow,
          weekIndex,
          rule.type,
          assignedCounts,
          assignedDates,
          new Set()
        );
      }

      if (!host && rule.workflowModel !== "LECTURE") {
        warnings.push(`${date} ${rule.name}：無符合規則與喜好的輪序醫師`);
      }

      recordAssignment(host?.id, date);
      recordAssignment(presenter?.id, date);
      occupiedSlotKeys.add(`${date}|${rule.type}`);

      const isMM = rule.type === "MM_INTERNAL" || rule.type === "MM_SURGERY";

      created.push({
        id: crypto.randomUUID(),
        accessToken: crypto.randomBytes(6).toString("hex"),
        type: rule.type,
        department: rule.department,
        title: rule.name,
        date,
        startTime: rule.defaultStartTime,
        endTime: rule.defaultEndTime,
        location: rule.defaultLocation,
        locked: false,
        status: "SCHEDULED",
        hostId: host?.id ?? null,
        hostName: host?.name ?? (rule.rotationDoctors[0] || "教研部安排（待定）"),
        presenterId: presenter?.id ?? null,
        presenterName: presenter?.name ?? "",
        patientChartNo: "",
        patientBedNo: "",
        patientDiagnosis: "",
        admissionNoteText: "",
        admissionNoteFileName: "",
        admissionNoteFileData: "",
        journalTitle: "",
        articleTitle: "",
        journalDate: "",
        lectureTopic: "",
        speakerAffiliation: "",
        mmCategory: "",
        mmRootCause: "",
        mmImprovement: "",
        isConfidential: isMM,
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
        signInPin: generatePin(),
        signInPinRequired: true,
        signInOpen: true,
        customSignInIds: [...(rule.defaultSignInIds || [])],
        inpatients: [],
        attendances: [],
      });
    }
  }

  return {
    created,
    preservedLocked: lockedSessions.length,
    warnings,
  };
}

/**
 * Validates schedule conflicts (soft warnings for preferences — manual override is always allowed!)
 */
export function validateScheduleConflicts(
  sessions: MeetingSession[],
  staffList: StaffMember[]
): Record<string, ConflictWarning[]> {
  const staffMap = new Map(staffList.map((s) => [s.id, s]));
  const map: Record<string, ConflictWarning[]> = {};

  const push = (sessionId: string, severity: "ERROR" | "WARNING", message: string) => {
    if (!map[sessionId]) map[sessionId] = [];
    map[sessionId].push({ sessionId, severity, message });
  };

  const hostDateMap = new Map<string, string[]>();

  for (const s of sessions) {
    if (!s.hostId) continue;
    const host = staffMap.get(s.hostId);
    if (!host) continue;

    const key = `${s.hostId}|${s.date}`;
    const list = hostDateMap.get(key) || [];
    list.push(s.id);
    hostDateMap.set(key, list);

    const dow = new Date(`${s.date}T00:00:00`).getDay();
    if (host.preferences.unavailableDates.includes(s.date)) {
      push(s.id, "ERROR", `衝突：${host.name} 於 ${s.date} 設定為不可排課/休假`);
    }
    if (host.preferences.excludeTypes.includes(s.type)) {
      push(s.id, "WARNING", `自動排課偏好提醒：${host.name} 設為自動排課排除此類（手動排課仍可保留）`);
    }
    if (host.preferences.avoidDays.includes(dow)) {
      push(s.id, "WARNING", `偏好提醒：${host.name} 偏好避開此星期時段`);
    }
  }

  for (const [, sessionIds] of hostDateMap.entries()) {
    if (sessionIds.length > 1) {
      for (const sid of sessionIds) {
        push(sid, "WARNING", "同日多場：主持醫師於同一天安排了超過一場會議");
      }
    }
  }

  return map;
}
