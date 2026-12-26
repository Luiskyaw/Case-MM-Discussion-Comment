export type StaffRole = "CHIEF" | "VS" | "NP" | "RESIDENT" | "GUEST";
export type Department = "INTERNAL" | "SURGERY" | "OTHER" | "ALL";

export type MeetingType =
  | "MORNING_INTERNAL"
  | "MORNING_SURGERY"
  | "CASE_CONFERENCE"
  | "JOURNAL_CLUB"
  | "MM_CONFERENCE"
  | "GRAND_ROUND"
  | "HOSPITAL_LECTURE";

export type SessionStatus =
  | "SCHEDULED"
  | "LIST_READY"
  | "CASE_SELECTED"
  | "DISCUSSION_SUBMITTED"
  | "SUMMARY_ATTACHED"
  | "COMPLETED";

export interface StaffPreferences {
  preferredDays: number[]; // 1=Mon ... 5=Fri
  avoidDays: number[];
  unavailableDates: string[]; // YYYY-MM-DD
  preferredTypes: MeetingType[];
  excludeTypes: MeetingType[];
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
  preferences: StaffPreferences;
}

export interface InpatientCandidate {
  id: string;
  sessionId: string;
  chartNo: string;
  bedNo: string;
  department: Exclude<Department, "ALL">;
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
  method: "QR" | "KIOSK" | "ADMIN_MANUAL";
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
  // Discussion / Case Summary / Review
  discussionText: string;
  discussionAuthorId?: string | null;
  discussionAuthorName: string;
  discussionSubmittedAt?: string | null;
  caseSummaryFileName: string;
  caseSummaryFileData: string;
  caseSummaryText: string;
  hostComment: string;
  hostRating: string;
  hostSignatureData: string;
  hostReviewedAt?: string | null;
  inpatients: InpatientCandidate[];
  attendances: AttendanceRecord[];
}

export interface MeetingTypeConfig {
  type: MeetingType;
  label: string;
  shortLabel: string;
  workflowModel: "CASE" | "JOURNAL" | "LECTURE";
  colorBg: string;
  colorText: string;
  colorBorder: string;
  badgeHex: string;
  defaultDayOfWeek: number; // 1=Mon..5=Fri
  defaultStartTime: string;
  defaultEndTime: string;
  defaultLocation: string;
  frequencyLabel: string;
  ruleSummary: string;
}

export const MEETING_TYPES: Record<MeetingType, MeetingTypeConfig> = {
  MORNING_INTERNAL: {
    type: "MORNING_INTERNAL",
    label: "大內科晨會",
    shortLabel: "大內晨會",
    workflowModel: "CASE",
    colorBg: "bg-sky-50",
    colorText: "text-sky-800",
    colorBorder: "border-sky-300",
    badgeHex: "#0284c7",
    defaultDayOfWeek: 1,
    defaultStartTime: "07:30",
    defaultEndTime: "08:30",
    defaultLocation: "第一會議室",
    frequencyLabel: "每週一次",
    ruleSummary: "由內科主任主持；前一日匯入3日內住院名單，當天早上選案",
  },
  MORNING_SURGERY: {
    type: "MORNING_SURGERY",
    label: "大外科晨會",
    shortLabel: "大外晨會",
    workflowModel: "CASE",
    colorBg: "bg-teal-50",
    colorText: "text-teal-800",
    colorBorder: "border-teal-300",
    badgeHex: "#0d9488",
    defaultDayOfWeek: 2,
    defaultStartTime: "07:30",
    defaultEndTime: "08:30",
    defaultLocation: "第二會議室",
    frequencyLabel: "每週一次",
    ruleSummary: "由外科主任主持；前一日匯入3日內住院名單，當天早上選案",
  },
  CASE_CONFERENCE: {
    type: "CASE_CONFERENCE",
    label: "內外科個案討論會",
    shortLabel: "個案討論",
    workflowModel: "CASE",
    colorBg: "bg-indigo-50",
    colorText: "text-indigo-800",
    colorBorder: "border-indigo-300",
    badgeHex: "#4f46e5",
    defaultDayOfWeek: 3,
    defaultStartTime: "07:30",
    defaultEndTime: "08:30",
    defaultLocation: "第三會議室",
    frequencyLabel: "每週一次",
    ruleSummary: "排除科主任，由該科主治醫師輪流主持；討論該科系住院名單",
  },
  JOURNAL_CLUB: {
    type: "JOURNAL_CLUB",
    label: "內外科雜誌研讀會",
    shortLabel: "雜誌研讀",
    workflowModel: "JOURNAL",
    colorBg: "bg-amber-50",
    colorText: "text-amber-800",
    colorBorder: "border-amber-300",
    badgeHex: "#d97706",
    defaultDayOfWeek: 5,
    defaultStartTime: "07:30",
    defaultEndTime: "08:30",
    defaultLocation: "教研討論室 A",
    frequencyLabel: "每週一次",
    ruleSummary: "主治醫師輪流主持，挑選近半年至一年期刊並指派專師報告與寫作",
  },
  MM_CONFERENCE: {
    type: "MM_CONFERENCE",
    label: "死亡併發症討論會 (M&M)",
    shortLabel: "M&M 討論會",
    workflowModel: "CASE",
    colorBg: "bg-rose-50",
    colorText: "text-rose-800",
    colorBorder: "border-rose-300",
    badgeHex: "#e11d48",
    defaultDayOfWeek: 3,
    defaultStartTime: "12:30",
    defaultEndTime: "13:30",
    defaultLocation: "第一會議室（機密）",
    frequencyLabel: "每月一次",
    ruleSummary: "品質改善與檢討會議，含事件分類、原因分析、改善對策與保密標記",
  },
  GRAND_ROUND: {
    type: "GRAND_ROUND",
    label: "Grand Round Meeting",
    shortLabel: "Grand Round",
    workflowModel: "LECTURE",
    colorBg: "bg-purple-50",
    colorText: "text-purple-800",
    colorBorder: "border-purple-300",
    badgeHex: "#7c3aed",
    defaultDayOfWeek: 4,
    defaultStartTime: "12:30",
    defaultEndTime: "13:30",
    defaultLocation: "國際會議廳",
    frequencyLabel: "每月一次",
    ruleSummary: "由教研部每月定日期與演講者",
  },
  HOSPITAL_LECTURE: {
    type: "HOSPITAL_LECTURE",
    label: "全院演講",
    shortLabel: "全院演講",
    workflowModel: "LECTURE",
    colorBg: "bg-emerald-50",
    colorText: "text-emerald-800",
    colorBorder: "border-emerald-300",
    badgeHex: "#059669",
    defaultDayOfWeek: 5,
    defaultStartTime: "14:00",
    defaultEndTime: "15:30",
    defaultLocation: "大禮堂",
    frequencyLabel: "每月/不定期",
    ruleSummary: "由教研部定日期與演講者，開放全院跨科別線上簽到",
  },
};

export const MEETING_TYPE_LIST: MeetingTypeConfig[] = Object.values(MEETING_TYPES);

export const ROLE_LABELS: Record<StaffRole, string> = {
  CHIEF: "科主任",
  VS: "主治醫師 (VS)",
  NP: "專科護理師 (NP)",
  RESIDENT: "住院醫師 (R)",
  GUEST: "院外/其他人員",
};

export const DEPARTMENT_LABELS: Record<Department, string> = {
  INTERNAL: "內科系",
  SURGERY: "外科系",
  OTHER: "其他科別",
  ALL: "全院",
};

export const STATUS_LABELS: Record<SessionStatus, { label: string; color: string }> = {
  SCHEDULED: { label: "已排課", color: "bg-slate-100 text-slate-700" },
  LIST_READY: { label: "名單/期刊就緒", color: "bg-blue-100 text-blue-700" },
  CASE_SELECTED: { label: "已選案待繳作業", color: "bg-amber-100 text-amber-800" },
  DISCUSSION_SUBMITTED: { label: "已繳交待附摘要", color: "bg-indigo-100 text-indigo-800" },
  SUMMARY_ATTACHED: { label: "待主持醫師批改", color: "bg-purple-100 text-purple-800" },
  COMPLETED: { label: "已批改結案", color: "bg-emerald-100 text-emerald-800" },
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
