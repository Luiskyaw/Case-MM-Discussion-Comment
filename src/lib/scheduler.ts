import crypto from "crypto";
import {
  Department,
  MEETING_TYPES,
  MeetingSession,
  MeetingType,
  StaffMember,
} from "@/types/mededu";

export interface AutoScheduleRequest {
  year: number;
  month: number; // 1-12
  enabledTypes?: MeetingType[];
  defaultRooms?: Partial<Record<MeetingType, string>>;
}

export interface ConflictWarning {
  sessionId: string;
  severity: "ERROR" | "WARNING";
  message: string;
}

function formatDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function getDatesInMonth(year: number, month: number): { date: string; dow: number; day: number }[] {
  const daysInMonth = new Date(year, month, 0).getDate();
  const list: { date: string; dow: number; day: number }[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, month - 1, d);
    list.push({ date: formatDate(year, month, d), dow: dt.getDay(), day: d });
  }
  return list;
}

function scoreCandidate(
  staff: StaffMember,
  date: string,
  dow: number,
  meetingType: MeetingType,
  assignedCounts: Record<string, number>,
  assignedDates: Record<string, Set<string>>
): number {
  const pref = staff.preferences;
  // Hard exclusions
  if (!staff.active) return -9999;
  if (pref.unavailableDates.includes(date)) return -9999;
  if (pref.excludeTypes.includes(meetingType)) return -9999;
  if (assignedDates[staff.id]?.has(date)) return -5000;

  const currentCount = assignedCounts[staff.id] || 0;
  if (pref.maxPerMonth > 0 && currentCount >= pref.maxPerMonth) return -2000;

  // Fairness: lower count gets higher score
  let score = 100 - currentCount * 25;

  if (pref.preferredDays.includes(dow)) score += 20;
  if (pref.avoidDays.includes(dow)) score -= 35;
  if (pref.preferredTypes.includes(meetingType)) score += 15;

  return score;
}

function pickBestStaff(
  candidates: StaffMember[],
  date: string,
  dow: number,
  meetingType: MeetingType,
  assignedCounts: Record<string, number>,
  assignedDates: Record<string, Set<string>>
): StaffMember | null {
  if (candidates.length === 0) return null;
  const scored = candidates
    .map((s) => ({
      staff: s,
      score: scoreCandidate(s, date, dow, meetingType, assignedCounts, assignedDates),
    }))
    .sort((a, b) => b.score - a.score);

  if (scored[0].score <= -9000) return null;
  return scored[0].staff;
}

/**
 * Generates an optimized monthly schedule for all 7 hospital meeting types.
 * Preserves locked sessions and balances physician workload fairly.
 */
export function generateMonthlySchedule(
  req: AutoScheduleRequest,
  staffList: StaffMember[],
  existingSessions: MeetingSession[]
): { created: MeetingSession[]; preservedLocked: number; warnings: string[] } {
  const { year, month } = req;
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;
  const dates = getDatesInMonth(year, month);
  const warnings: string[] = [];

  const lockedSessions = existingSessions.filter(
    (s) => s.date.startsWith(monthPrefix) && s.locked
  );

  // Track counts & occupied dates starting from locked sessions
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
    occupiedSlotKeys.add(`${s.date}|${s.type}|${s.department}`);
  }

  const enabled = new Set<MeetingType>(
    req.enabledTypes && req.enabledTypes.length > 0
      ? req.enabledTypes
      : (Object.keys(MEETING_TYPES) as MeetingType[])
  );

  const created: MeetingSession[] = [];

  const createSessionObj = (params: {
    type: MeetingType;
    department: Department;
    title: string;
    date: string;
    startTime: string;
    endTime: string;
    location: string;
    host?: StaffMember | null;
    hostNameFallback?: string;
    presenter?: StaffMember | null;
    isConfidential?: boolean;
  }): MeetingSession => {
    recordAssignment(params.host?.id, params.date);
    recordAssignment(params.presenter?.id, params.date);
    return {
      id: crypto.randomUUID(),
      accessToken: crypto.randomBytes(6).toString("hex"),
      type: params.type,
      department: params.department,
      title: params.title,
      date: params.date,
      startTime: params.startTime,
      endTime: params.endTime,
      location: params.location,
      locked: false,
      status: "SCHEDULED",
      hostId: params.host?.id ?? null,
      hostName: params.host?.name ?? params.hostNameFallback ?? "待教研部指定",
      presenterId: params.presenter?.id ?? null,
      presenterName: params.presenter?.name ?? "",
      patientChartNo: "",
      patientBedNo: "",
      patientDiagnosis: "",
      journalTitle: "",
      articleTitle: "",
      journalDate: "",
      lectureTopic: "",
      speakerAffiliation: "",
      mmCategory: "",
      mmRootCause: "",
      mmImprovement: "",
      isConfidential: params.isConfidential ?? params.type === "MM_CONFERENCE",
      discussionText: "",
      discussionAuthorId: null,
      discussionAuthorName: "",
      discussionSubmittedAt: null,
      caseSummaryFileName: "",
      caseSummaryFileData: "",
      caseSummaryText: "",
      hostComment: "",
      hostRating: "",
      hostSignatureData: "",
      hostReviewedAt: null,
      inpatients: [],
      attendances: [],
    };
  };

  const internalChiefs = staffList.filter((s) => s.active && s.role === "CHIEF" && s.department === "INTERNAL");
  const surgeryChiefs = staffList.filter((s) => s.active && s.role === "CHIEF" && s.department === "SURGERY");
  // 個案討論會排除科主任，僅由主治醫師 (VS) 輪值
  const internalVS = staffList.filter((s) => s.active && s.role === "VS" && s.department === "INTERNAL");
  const surgeryVS = staffList.filter((s) => s.active && s.role === "VS" && s.department === "SURGERY");
  const allVS = staffList.filter((s) => s.active && (s.role === "VS" || s.role === "CHIEF"));
  const internalNPs = staffList.filter((s) => s.active && (s.role === "NP" || s.role === "RESIDENT") && s.department === "INTERNAL");
  const surgeryNPs = staffList.filter((s) => s.active && (s.role === "NP" || s.role === "RESIDENT") && s.department === "SURGERY");

  // Weekly Meetings
  for (const { date, dow } of dates) {
    // 1. 大內科晨會 (Every Monday 07:30, 內科主任)
    if (dow === 1 && enabled.has("MORNING_INTERNAL") && !occupiedSlotKeys.has(`${date}|MORNING_INTERNAL|INTERNAL`)) {
      const host = pickBestStaff(internalChiefs, date, dow, "MORNING_INTERNAL", assignedCounts, assignedDates);
      if (!host) warnings.push(`${date} 大內科晨會：找不到可排班的內科主任`);
      created.push(
        createSessionObj({
          type: "MORNING_INTERNAL",
          department: "INTERNAL",
          title: "大內科晨會",
          date,
          startTime: "07:30",
          endTime: "08:30",
          location: req.defaultRooms?.MORNING_INTERNAL || MEETING_TYPES.MORNING_INTERNAL.defaultLocation,
          host,
        })
      );
    }

    // 2. 大外科晨會 (Every Tuesday 07:30, 外科主任)
    if (dow === 2 && enabled.has("MORNING_SURGERY") && !occupiedSlotKeys.has(`${date}|MORNING_SURGERY|SURGERY`)) {
      const host = pickBestStaff(surgeryChiefs, date, dow, "MORNING_SURGERY", assignedCounts, assignedDates);
      if (!host) warnings.push(`${date} 大外科晨會：找不到可排班的外科主任`);
      created.push(
        createSessionObj({
          type: "MORNING_SURGERY",
          department: "SURGERY",
          title: "大外科晨會",
          date,
          startTime: "07:30",
          endTime: "08:30",
          location: req.defaultRooms?.MORNING_SURGERY || MEETING_TYPES.MORNING_SURGERY.defaultLocation,
          host,
        })
      );
    }

    // 3a. 內科個案討論會 (Every Wednesday 07:30, 排除科主任)
    if (dow === 3 && enabled.has("CASE_CONFERENCE") && !occupiedSlotKeys.has(`${date}|CASE_CONFERENCE|INTERNAL`)) {
      const host = pickBestStaff(internalVS, date, dow, "CASE_CONFERENCE", assignedCounts, assignedDates);
      if (!host) warnings.push(`${date} 內科個案討論會：無可用主治醫師（已依規排除科主任）`);
      created.push(
        createSessionObj({
          type: "CASE_CONFERENCE",
          department: "INTERNAL",
          title: "內科個案討論會",
          date,
          startTime: "07:30",
          endTime: "08:30",
          location: req.defaultRooms?.CASE_CONFERENCE || "第三會議室",
          host,
        })
      );
    }

    // 3b. 外科個案討論會 (Every Thursday 07:30, 排除科主任)
    if (dow === 4 && enabled.has("CASE_CONFERENCE") && !occupiedSlotKeys.has(`${date}|CASE_CONFERENCE|SURGERY`)) {
      const host = pickBestStaff(surgeryVS, date, dow, "CASE_CONFERENCE", assignedCounts, assignedDates);
      if (!host) warnings.push(`${date} 外科個案討論會：無可用主治醫師（已依規排除科主任）`);
      created.push(
        createSessionObj({
          type: "CASE_CONFERENCE",
          department: "SURGERY",
          title: "外科個案討論會",
          date,
          startTime: "07:30",
          endTime: "08:30",
          location: req.defaultRooms?.CASE_CONFERENCE || "第二會議室",
          host,
        })
      );
    }

    // 4a. 內科雜誌研讀會 (Every Friday 07:30, 內科醫師輪主持 + 指派專師)
    if (dow === 5 && enabled.has("JOURNAL_CLUB") && !occupiedSlotKeys.has(`${date}|JOURNAL_CLUB|INTERNAL`)) {
      const host = pickBestStaff([...internalVS, ...internalChiefs], date, dow, "JOURNAL_CLUB", assignedCounts, assignedDates);
      const presenter = pickBestStaff(internalNPs, date, dow, "JOURNAL_CLUB", assignedCounts, assignedDates);
      created.push(
        createSessionObj({
          type: "JOURNAL_CLUB",
          department: "INTERNAL",
          title: "內科雜誌研讀會",
          date,
          startTime: "07:30",
          endTime: "08:30",
          location: req.defaultRooms?.JOURNAL_CLUB || "教研討論室 A",
          host,
          presenter,
        })
      );
    }

    // 4b. 外科雜誌研讀會 (Every Friday 12:30, 外科醫師輪主持 + 指派專師)
    if (dow === 5 && enabled.has("JOURNAL_CLUB") && !occupiedSlotKeys.has(`${date}|JOURNAL_CLUB|SURGERY`)) {
      const host = pickBestStaff([...surgeryVS, ...surgeryChiefs], date, dow, "JOURNAL_CLUB", assignedCounts, assignedDates);
      const presenter = pickBestStaff(surgeryNPs, date, dow, "JOURNAL_CLUB", assignedCounts, assignedDates);
      created.push(
        createSessionObj({
          type: "JOURNAL_CLUB",
          department: "SURGERY",
          title: "外科雜誌研讀會",
          date,
          startTime: "12:30",
          endTime: "13:30",
          location: req.defaultRooms?.JOURNAL_CLUB || "教研討論室 B",
          host,
          presenter,
        })
      );
    }
  }

  // Monthly Meetings
  const wednesdays = dates.filter((d) => d.dow === 3);
  const thursdays = dates.filter((d) => d.dow === 4);
  const fridays = dates.filter((d) => d.dow === 5);

  // 5. 死亡併發症討論會 M&M (2nd Wednesday 12:30)
  if (enabled.has("MM_CONFERENCE") && wednesdays[1]) {
    const { date, dow } = wednesdays[1];
    if (!occupiedSlotKeys.has(`${date}|MM_CONFERENCE|ALL`)) {
      const host = pickBestStaff(allVS, date, dow, "MM_CONFERENCE", assignedCounts, assignedDates);
      created.push(
        createSessionObj({
          type: "MM_CONFERENCE",
          department: "ALL",
          title: "死亡併發症討論會 (M&M)",
          date,
          startTime: "12:30",
          endTime: "13:30",
          location: req.defaultRooms?.MM_CONFERENCE || MEETING_TYPES.MM_CONFERENCE.defaultLocation,
          host,
          isConfidential: true,
        })
      );
    }
  }

  // 6. Grand Round Meeting (3rd Thursday 12:30)
  if (enabled.has("GRAND_ROUND") && thursdays[2]) {
    const { date } = thursdays[2];
    if (!occupiedSlotKeys.has(`${date}|GRAND_ROUND|ALL`)) {
      created.push(
        createSessionObj({
          type: "GRAND_ROUND",
          department: "ALL",
          title: "Grand Round Meeting",
          date,
          startTime: "12:30",
          endTime: "13:30",
          location: req.defaultRooms?.GRAND_ROUND || MEETING_TYPES.GRAND_ROUND.defaultLocation,
          hostNameFallback: "教研部特邀講師（待定）",
        })
      );
    }
  }

  // 7. 全院演講 (4th Friday 14:00, or last Friday)
  const lectureFri = fridays[3] || fridays[fridays.length - 1];
  if (enabled.has("HOSPITAL_LECTURE") && lectureFri) {
    const { date } = lectureFri;
    if (!occupiedSlotKeys.has(`${date}|HOSPITAL_LECTURE|ALL`)) {
      created.push(
        createSessionObj({
          type: "HOSPITAL_LECTURE",
          department: "ALL",
          title: "全院專題演講",
          date,
          startTime: "14:00",
          endTime: "15:30",
          location: req.defaultRooms?.HOSPITAL_LECTURE || MEETING_TYPES.HOSPITAL_LECTURE.defaultLocation,
          hostNameFallback: "教研部特邀講者（待定）",
        })
      );
    }
  }

  return {
    created,
    preservedLocked: lockedSessions.length,
    warnings,
  };
}

/**
 * Validates a schedule for hospital rules & physician preferences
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

  // Same-day double booking check
  const hostDateMap = new Map<string, string[]>();

  for (const s of sessions) {
    if (!s.hostId) continue;
    const host = staffMap.get(s.hostId);
    if (!host) continue;

    const key = `${s.hostId}|${s.date}`;
    const list = hostDateMap.get(key) || [];
    list.push(s.id);
    hostDateMap.set(key, list);

    // Rule: 個案討論會排除科主任
    if (s.type === "CASE_CONFERENCE" && host.role === "CHIEF") {
      push(s.id, "ERROR", `違反規則：個案討論會應排除科主任（${host.name}）主持`);
    }
    // Rule: 大內/大外科晨會應由科主任主持
    if ((s.type === "MORNING_INTERNAL" || s.type === "MORNING_SURGERY") && host.role !== "CHIEF") {
      push(s.id, "WARNING", `提醒：大內/大外科晨會通常由科主任主持（目前為 ${host.name}）`);
    }

    const dow = new Date(`${s.date}T00:00:00`).getDay();
    if (host.preferences.unavailableDates.includes(s.date)) {
      push(s.id, "ERROR", `衝突：${host.name} 於 ${s.date} 設定為不可排課/休假`);
    }
    if (host.preferences.excludeTypes.includes(s.type)) {
      push(s.id, "WARNING", `偏好衝突：${host.name} 設定排除此類會議`);
    }
    if (host.preferences.avoidDays.includes(dow)) {
      push(s.id, "WARNING", `偏好提醒：${host.name} 偏好避開此星期時段`);
    }
  }

  for (const [, sessionIds] of hostDateMap.entries()) {
    if (sessionIds.length > 1) {
      for (const sid of sessionIds) {
        push(sid, "ERROR", "同日重複排班：主持醫師於同一天被安排多場會議");
      }
    }
  }

  return map;
}
