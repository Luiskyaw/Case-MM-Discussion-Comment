export type StaffRole = "VP" | "CHIEF" | "VS" | "NP" | "RESIDENT" | "NURSE" | "MA" | "GUEST";
export type Department =
  | "INTERNAL"
  | "SURGERY"
  | "RADIOLOGY"
  | "PATHOLOGY"
  | "OBGYN"
  | "PEDS"
  | "ER"
  | "NANSHI"
  | "OTHER"
  | "ALL";

export type BuiltInMeetingType =
  | "MORNING_INTERNAL"
  | "CASE_INTERNAL"
  | "JOURNAL_INTERNAL"
  | "JOURNAL_EBM_INTERNAL"
  | "MM_INTERNAL"
  | "MORNING_SURGERY"
  | "CASE_SURGERY"
  | "JOURNAL_SURGERY"
  | "MM_SURGERY"
  | "GIGS_CONF"
  | "NEURO_CONF"
  | "ER_ICU_CONF"
  | "ORTHO_CONF"
  | "IMAGING_CONF"
  | "CPC_CONF"
  | "CHART_WRITING"
  | "GRAND_ROUND"
  | "HOSPITAL_LECTURE";

export type MeetingType = BuiltInMeetingType | (string & {});

export type CourseFrequency = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "SEMIANNUAL" | "AD_HOC";

export type SessionStatus =
  | "SCHEDULED"
  | "LIST_READY"
  | "CASE_SELECTED"
  | "DISCUSSION_SUBMITTED"
  | "SUMMARY_ATTACHED"
  | "HOST_REVIEWED"
  | "COMPLETED";

export interface StaffPreferences {
  preferredDays: number[]; // 1=Mon ... 5=Fri
  avoidDays: number[];
  unavailableDates: string[]; // YYYY-MM-DD
  preferredTypes: MeetingType[]; // 自動排課優先/該主持的會議類型
  excludeTypes: MeetingType[]; // 自動排課排除主持的會議類型（不影響手動排課）
  maxPerMonth: number;
  notes: string;
}

export interface StaffMember {
  id: string;
  employeeId: string;
  name: string;
  role: Exclude<StaffRole, "GUEST">;
  department: Exclude<Department, "ALL">;
  subspecialty: string;
  email: string;
  active: boolean;
  signatureImageUrl: string; // 未來串接 HIS 主治醫師手繪電子簽名檔
  preferences: StaffPreferences;
}

export interface CourseRule {
  type: MeetingType;
  name: string;
  shortName: string;
  workflowModel: "CASE" | "JOURNAL" | "LECTURE";
  description: string; // 課程規定與說明（可手動修改留存作為自動排課 Skill）
  frequency: CourseFrequency;
  frequencyLabel: string;
  department: Department;
  defaultDayOfWeek: number; // 1=Mon..5=Fri
  defaultWeekOfMonth: number; // 0=每週或彈性, 1..4=第N週
  defaultStartTime: string;
  defaultEndTime: string;
  defaultLocation: string;
  participantsDesc: string;
  rotationDoctors: string[]; // 輪序醫師姓名清單
  defaultSignInIds: string[]; // 該課程預設簽到表人員 ID（若為空則依科別自動帶入）
  skillNotes: string; // 自動排課 Skill 補充規則
  colorKey: string;
  enabled: boolean;
}

export interface InpatientCandidate {
  id: string;
  sessionId: string;
  chartNo: string;
  bedNo: string;
  department: string;
  attendingName: string;
  diagnosis: string;
  admitDays: number;
  caregiverName: string;
  selected: boolean;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string;
  staffId?: string | null;
  name: string;
  role: StaffRole;
  department: string;
  signatureData: string;
  signedAt: string;
  method: "QR" | "KIOSK" | "ADMIN_MANUAL" | "AUTO_VS";
  deviceHash?: string;
  note: string;
}

export interface MeetingSession {
  id: string;
  accessToken: string;
  type: MeetingType;
  department: Department;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  location: string;
  locked: boolean;
  status: SessionStatus;
  hostId?: string | null;
  hostName: string;
  presenterId?: string | null;
  presenterName: string;
  // Case / Morning / M&M
  patientChartNo: string;
  patientBedNo: string;
  patientDiagnosis: string;
  // Admission Note (HIS)
  admissionNoteText: string;
  admissionNoteFileName: string;
  admissionNoteFileData: string;
  // Journal Club
  journalTitle: string;
  articleTitle: string;
  journalDate: string;
  // Grand Round / Hospital Lecture
  lectureTopic: string;
  speakerAffiliation: string;
  // M&M
  mmCategory: "" | "MORTALITY" | "MORBIDITY";
  mmRootCause: string;
  mmImprovement: string;
  isConfidential: boolean;
  // Student Discussion & Signature
  discussionText: string;
  discussionAuthorId?: string | null;
  discussionAuthorName: string;
  studentSignatureData: string;
  discussionSubmittedAt?: string | null;
  // Case Summary
  caseSummaryFileName: string;
  caseSummaryFileData: string;
  caseSummaryText: string;
  // Teacher Revision, Comment & Signature
  teacherRevisedText: string;
  hostComment: string;
  hostRating: string;
  hostSignatureData: string;
  hostReviewedAt?: string | null;
  // Department Chief Counter-Signature
  chiefReviewerName: string;
  chiefComment: string;
  chiefSignatureData: string;
  chiefReviewedAt?: string | null;
  // Anti-proxy Sign-in & Custom Roster
  signInPin: string;
  signInPinRequired: boolean;
  signInOpen: boolean;
  customSignInIds: string[];
  inpatients: InpatientCandidate[];
  attendances: AttendanceRecord[];
}

export interface ColorTheme {
  bg: string;
  text: string;
  border: string;
  hex: string;
}

export const COLOR_THEMES: Record<string, ColorTheme> = {
  sky: { bg: "bg-sky-50", text: "text-sky-800", border: "border-sky-300", hex: "#0284c7" },
  indigo: { bg: "bg-indigo-50", text: "text-indigo-800", border: "border-indigo-300", hex: "#4f46e5" },
  amber: { bg: "bg-amber-50", text: "text-amber-800", border: "border-amber-300", hex: "#d97706" },
  orange: { bg: "bg-orange-50", text: "text-orange-800", border: "border-orange-300", hex: "#ea580c" },
  rose: { bg: "bg-rose-50", text: "text-rose-800", border: "border-rose-300", hex: "#e11d48" },
  teal: { bg: "bg-teal-50", text: "text-teal-800", border: "border-teal-300", hex: "#0d9488" },
  cyan: { bg: "bg-cyan-50", text: "text-cyan-800", border: "border-cyan-300", hex: "#0891b2" },
  emerald: { bg: "bg-emerald-50", text: "text-emerald-800", border: "border-emerald-300", hex: "#059669" },
  purple: { bg: "bg-purple-50", text: "text-purple-800", border: "border-purple-300", hex: "#7c3aed" },
  violet: { bg: "bg-violet-50", text: "text-violet-800", border: "border-violet-300", hex: "#6d28d9" },
  fuchsia: { bg: "bg-fuchsia-50", text: "text-fuchsia-800", border: "border-fuchsia-300", hex: "#c026d3" },
  pink: { bg: "bg-pink-50", text: "text-pink-800", border: "border-pink-300", hex: "#db2777" },
  lime: { bg: "bg-lime-50", text: "text-lime-800", border: "border-lime-300", hex: "#65a30d" },
  slate: { bg: "bg-slate-100", text: "text-slate-800", border: "border-slate-300", hex: "#475569" },
};

export interface MeetingTypeConfig {
  type: MeetingType;
  label: string;
  shortLabel: string;
  workflowModel: "CASE" | "JOURNAL" | "LECTURE";
  colorBg: string;
  colorText: string;
  colorBorder: string;
  badgeHex: string;
  defaultDayOfWeek: number;
  defaultStartTime: string;
  defaultEndTime: string;
  defaultLocation: string;
  frequencyLabel: string;
  ruleSummary: string;
}

function makeConfig(
  type: MeetingType,
  label: string,
  shortLabel: string,
  workflowModel: "CASE" | "JOURNAL" | "LECTURE",
  colorKey: string,
  defaultDayOfWeek: number,
  defaultStartTime: string,
  defaultEndTime: string,
  defaultLocation: string,
  frequencyLabel: string,
  ruleSummary: string
): MeetingTypeConfig {
  const c = COLOR_THEMES[colorKey] || COLOR_THEMES.sky;
  return {
    type,
    label,
    shortLabel,
    workflowModel,
    colorBg: c.bg,
    colorText: c.text,
    colorBorder: c.border,
    badgeHex: c.hex,
    defaultDayOfWeek,
    defaultStartTime,
    defaultEndTime,
    defaultLocation,
    frequencyLabel,
    ruleSummary,
  };
}

export const MEETING_TYPES: Record<BuiltInMeetingType, MeetingTypeConfig> = {
  MORNING_INTERNAL: makeConfig("MORNING_INTERNAL", "大內科晨會", "大內晨會", "CASE", "sky", 2, "07:30", "08:30", "第一會議室", "每週一次", "課前列印、討論三天內住院病人"),
  CASE_INTERNAL: makeConfig("CASE_INTERNAL", "內科個案討論會", "內科個案", "CASE", "indigo", 3, "07:30", "08:30", "第一會議室", "每週一次", "課前列印、討論主持醫師該科住院病人或有醫師會先挑好"),
  JOURNAL_INTERNAL: makeConfig("JOURNAL_INTERNAL", "內科雜誌研讀會", "內科雜誌", "JOURNAL", "amber", 4, "07:30", "08:30", "教研討論室 A", "每週一次", "於一個月前由主持醫師挑選近1年雜誌，最遠不超過2年"),
  JOURNAL_EBM_INTERNAL: makeConfig("JOURNAL_EBM_INTERNAL", "內科雜誌EBM研讀會", "內科EBM", "JOURNAL", "orange", 3, "12:30", "13:30", "教研討論室 A", "每半年一次", "目前是由梁文偉主任上課"),
  MM_INTERNAL: makeConfig("MM_INTERNAL", "內科死亡及併發症研討會", "內科M&M", "CASE", "rose", 3, "12:30", "13:30", "第一會議室（機密）", "每月一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  MORNING_SURGERY: makeConfig("MORNING_SURGERY", "大外科晨會", "大外晨會", "CASE", "teal", 2, "07:30", "08:30", "第二會議室", "每週一次", "課前列印、討論三天內住院病人"),
  CASE_SURGERY: makeConfig("CASE_SURGERY", "外科個案討論會", "外科個案", "CASE", "cyan", 4, "07:30", "08:30", "第二會議室", "每季一次", "課前列印、討論主持醫師該科住院病人"),
  JOURNAL_SURGERY: makeConfig("JOURNAL_SURGERY", "外科雜誌研討會", "外科雜誌", "JOURNAL", "amber", 5, "07:30", "08:30", "教研討論室 B", "每季一次", "於一個月前由主持醫師挑選近1年雜誌，最遠不超過2年"),
  MM_SURGERY: makeConfig("MM_SURGERY", "外科死亡及併發症研討會", "外科M&M", "CASE", "pink", 4, "12:30", "13:30", "第二會議室（機密）", "每季一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  GIGS_CONF: makeConfig("GIGS_CONF", "GIGS放射病理研討會", "GIGS放病", "CASE", "violet", 3, "12:30", "13:30", "第三會議室", "每季一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  NEURO_CONF: makeConfig("NEURO_CONF", "神經內外科研討會", "神經內外", "CASE", "purple", 4, "14:00", "15:00", "第三會議室", "每季一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  ER_ICU_CONF: makeConfig("ER_ICU_CONF", "急重症研討會", "急重症", "CASE", "rose", 4, "12:30", "13:30", "第三會議室", "每季一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  ORTHO_CONF: makeConfig("ORTHO_CONF", "骨科臨床研討會", "骨科研討", "CASE", "lime", 4, "07:30", "08:30", "骨科討論室", "每季一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  IMAGING_CONF: makeConfig("IMAGING_CONF", "影像研討會", "影像研討", "CASE", "slate", 4, "14:00", "15:00", "放射科會議室", "每季一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  CPC_CONF: makeConfig("CPC_CONF", "CPC病理研討會", "CPC病理", "CASE", "fuchsia", 3, "14:00", "15:00", "病理科會議室", "每季一次", "於一個月前由主持醫師挑選供教學討論CASE給負責照護專師準備病人報告"),
  CHART_WRITING: makeConfig("CHART_WRITING", "病歷寫作指導課程", "病歷寫作", "CASE", "cyan", 3, "12:30", "13:30", "教研討論室 A", "每月一次", "每月第二週，由賴賢勇副院長和張青梅主任指導，會於一個月前請輪到專師準備一本病歷，當天現場報告"),
  GRAND_ROUND: makeConfig("GRAND_ROUND", "Grandround會議", "Grandround", "LECTURE", "purple", 3, "14:00", "15:00", "國際會議廳", "每月一次", "由謝為忠副院長安排"),
  HOSPITAL_LECTURE: makeConfig("HOSPITAL_LECTURE", "全院性學術演講", "全院演講", "LECTURE", "emerald", 5, "14:00", "15:30", "大禮堂", "每月至少一次", "依邀請醫師訂定"),
};

export const MEETING_TYPE_LIST: MeetingTypeConfig[] = Object.values(MEETING_TYPES);

export function getMeetingConfig(type: string, rules?: CourseRule[]): MeetingTypeConfig {
  const customRule = rules?.find((r) => r.type === type);
  if (customRule) {
    return makeConfig(
      customRule.type,
      customRule.name,
      customRule.shortName || customRule.name,
      customRule.workflowModel,
      customRule.colorKey || "sky",
      customRule.defaultDayOfWeek,
      customRule.defaultStartTime,
      customRule.defaultEndTime,
      customRule.defaultLocation,
      customRule.frequencyLabel,
      customRule.description
    );
  }
  return (
    MEETING_TYPES[type as BuiltInMeetingType] ||
    makeConfig(
      type,
      type,
      type,
      "CASE",
      "sky",
      3,
      "07:30",
      "08:30",
      "第一會議室",
      "每月一次",
      ""
    )
  );
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  VP: "副院長",
  CHIEF: "主任",
  VS: "主治醫師 (VS)",
  NP: "專科護理師 (NP)",
  RESIDENT: "住院醫師 (R)",
  NURSE: "臨床護理師",
  MA: "醫務助理 (MA)",
  GUEST: "院外/其他人員",
};

export function isDoctorRole(role: string): boolean {
  return role === "VP" || role === "CHIEF" || role === "VS";
}

export const DEPARTMENT_LABELS: Record<Department, string> = {
  INTERNAL: "內科部",
  SURGERY: "外科部",
  RADIOLOGY: "放射科",
  PATHOLOGY: "病理科",
  OBGYN: "婦產科 (F棟)",
  PEDS: "兒科 (F棟)",
  ER: "急診",
  NANSHI: "南勢",
  OTHER: "其他科別",
  ALL: "全院",
};

export const STATUS_LABELS: Record<SessionStatus, { label: string; color: string }> = {
  SCHEDULED: { label: "已排課", color: "bg-slate-100 text-slate-700" },
  LIST_READY: { label: "名單/期刊就緒", color: "bg-blue-100 text-blue-700" },
  CASE_SELECTED: { label: "已選案待繳作業", color: "bg-amber-100 text-amber-800" },
  DISCUSSION_SUBMITTED: { label: "已繳交待附摘要", color: "bg-indigo-100 text-indigo-800" },
  SUMMARY_ATTACHED: { label: "待主治醫師批改", color: "bg-purple-100 text-purple-800" },
  HOST_REVIEWED: { label: "待科部主任複簽", color: "bg-orange-100 text-orange-800" },
  COMPLETED: { label: "已完成複簽結案", color: "bg-emerald-100 text-emerald-800" },
};

export const WEEKDAY_LABELS: Record<number, string> = {
  1: "週一",
  2: "週二",
  3: "週三",
  4: "週四",
  5: "週五",
  6: "週六",
  0: "週日",
};

export const SYSTEM_TITLE = "大千綜合醫院教研部課程「自動排課」與「作業簽核」控制台";
export const HOSPITAL_NAME = "大千綜合醫院教學研究部";
