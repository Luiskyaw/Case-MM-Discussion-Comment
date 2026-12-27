import fs from "fs";
import path from "path";
import crypto from "crypto";
import { PrismaClient } from "@prisma/client";
import {
  AttendanceRecord,
  CourseRule,
  InpatientCandidate,
  MeetingSession,
  MeetingType,
  StaffMember,
  StaffPreferences,
} from "@/types/mededu";
import { createDaChienStaffList, createDefaultCourseRules, createInitialSeed } from "./seed";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function usePostgres(): boolean {
  return Boolean(process.env.DATABASE_URL) && process.env.USE_LOCAL_STORE !== "true";
}

function getPrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient();
  }
  return globalForPrisma.prisma;
}

const LOCAL_DB_PATH = process.env.VERCEL
  ? path.join("/tmp", "mededu-db-v2.json")
  : path.join(process.cwd(), ".data", "mededu-db-v2.json");

interface LocalDbData {
  courseRules: CourseRule[];
  staff: StaffMember[];
  sessions: MeetingSession[];
}

function readLocalDb(): LocalDbData {
  if (!fs.existsSync(LOCAL_DB_PATH)) {
    const dir = path.dirname(LOCAL_DB_PATH);
    fs.mkdirSync(dir, { recursive: true });
    const seed = createInitialSeed();
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
  try {
    const raw = fs.readFileSync(LOCAL_DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as LocalDbData;
    if (!parsed.courseRules || parsed.courseRules.length === 0) {
      parsed.courseRules = createDefaultCourseRules();
    }
    return parsed;
  } catch {
    const seed = createInitialSeed();
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(seed, null, 2), "utf8");
    return seed;
  }
}

function writeLocalDb(data: LocalDbData): void {
  const dir = path.dirname(LOCAL_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(data, null, 2), "utf8");
}

function defaultPrefs(): StaffPreferences {
  return {
    preferredDays: [],
    avoidDays: [],
    unavailableDates: [],
    preferredTypes: [],
    excludeTypes: [],
    maxPerMonth: 6,
    notes: "",
  };
}

function parseJsonArray<T>(raw: string | null | undefined, fallback: T[] = []): T[] {
  if (!raw) return fallback;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
}

function parsePrefs(jsonStr: string): StaffPreferences {
  try {
    return { ...defaultPrefs(), ...JSON.parse(jsonStr) };
  } catch {
    return defaultPrefs();
  }
}

export function getStorageMode(): "POSTGRES" | "LOCAL_JSON" {
  return usePostgres() ? "POSTGRES" : "LOCAL_JSON";
}

// ==================== COURSE RULES (自動排課 Skill) ====================

function mapPrismaRule(r: any): CourseRule {
  return {
    type: r.type as MeetingType,
    name: r.name,
    shortName: r.shortName || r.name,
    workflowModel: r.workflowModel || "CASE",
    description: r.description || "",
    frequency: r.frequency || "WEEKLY",
    frequencyLabel: r.frequencyLabel || "每週一次",
    department: r.department || "ALL",
    defaultDayOfWeek: r.defaultDayOfWeek ?? 1,
    defaultWeekOfMonth: r.defaultWeekOfMonth ?? 0,
    defaultStartTime: r.defaultStartTime || "07:30",
    defaultEndTime: r.defaultEndTime || "08:30",
    defaultLocation: r.defaultLocation || "第一會議室",
    participantsDesc: r.participantsDesc || "",
    rotationDoctors: parseJsonArray<string>(r.rotationDoctorsJson),
    defaultSignInIds: parseJsonArray<string>(r.defaultSignInIdsJson),
    skillNotes: r.skillNotes || "",
    colorKey: r.colorKey || "sky",
    enabled: r.enabled ?? true,
  };
}

export async function listCourseRules(): Promise<CourseRule[]> {
  if (!usePostgres()) {
    return readLocalDb().courseRules;
  }
  const prisma = getPrisma();
  const rows = await prisma.courseRule.findMany();
  if (rows.length === 0) {
    const defaults = createDefaultCourseRules();
    for (const r of defaults) {
      await saveCourseRule(r);
    }
    return defaults;
  }
  // Keep canonical Excel order
  const order = createDefaultCourseRules().map((r) => r.type);
  const mapped = rows.map(mapPrismaRule);
  return mapped.sort((a, b) => {
    const ia = order.indexOf(a.type);
    const ib = order.indexOf(b.type);
    return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
  });
}

export async function saveCourseRule(rule: CourseRule): Promise<CourseRule> {
  if (!usePostgres()) {
    const db = readLocalDb();
    const idx = db.courseRules.findIndex((r) => r.type === rule.type);
    if (idx >= 0) db.courseRules[idx] = rule;
    else db.courseRules.push(rule);
    writeLocalDb(db);
    return rule;
  }
  const prisma = getPrisma();
  const data = {
    name: rule.name,
    shortName: rule.shortName,
    workflowModel: rule.workflowModel,
    description: rule.description,
    frequency: rule.frequency,
    frequencyLabel: rule.frequencyLabel,
    department: rule.department,
    defaultDayOfWeek: rule.defaultDayOfWeek,
    defaultWeekOfMonth: rule.defaultWeekOfMonth,
    defaultStartTime: rule.defaultStartTime,
    defaultEndTime: rule.defaultEndTime,
    defaultLocation: rule.defaultLocation,
    participantsDesc: rule.participantsDesc,
    rotationDoctorsJson: JSON.stringify(rule.rotationDoctors || []),
    defaultSignInIdsJson: JSON.stringify(rule.defaultSignInIds || []),
    skillNotes: rule.skillNotes || "",
    colorKey: rule.colorKey || "sky",
    enabled: rule.enabled ?? true,
  };
  await prisma.courseRule.upsert({
    where: { type: rule.type },
    update: data,
    create: { type: rule.type, ...data },
  });
  return rule;
}

/**
 * Sync full Da-Chien Hospital 18 course rules & 80+ real staff from Excel into DB
 */
export async function importDaChienPreset(): Promise<{ staffCount: number; rulesCount: number }> {
  const rules = createDefaultCourseRules();
  const staff = createDaChienStaffList();

  if (!usePostgres()) {
    const db = readLocalDb();
    db.courseRules = rules;
    db.staff = staff;
    writeLocalDb(db);
    return { staffCount: staff.length, rulesCount: rules.length };
  }

  for (const r of rules) {
    await saveCourseRule(r);
  }
  const prisma = getPrisma();
  for (const s of staff) {
    await prisma.staff.upsert({
      where: { employeeId: s.employeeId },
      update: {
        name: s.name,
        role: s.role,
        department: s.department,
        subspecialty: s.subspecialty,
        active: s.active,
        preferencesJson: JSON.stringify(s.preferences),
      },
      create: {
        id: s.id,
        employeeId: s.employeeId,
        name: s.name,
        role: s.role,
        department: s.department,
        subspecialty: s.subspecialty,
        email: s.email,
        active: s.active,
        signatureImageUrl: s.signatureImageUrl,
        preferencesJson: JSON.stringify(s.preferences),
      },
    });
  }
  return { staffCount: staff.length, rulesCount: rules.length };
}

// ==================== STAFF ====================

export async function listStaff(): Promise<StaffMember[]> {
  if (!usePostgres()) {
    return readLocalDb().staff;
  }
  const prisma = getPrisma();
  const rows = await prisma.staff.findMany({
    orderBy: [{ department: "asc" }, { role: "asc" }, { employeeId: "asc" }],
  });
  if (rows.length === 0) {
    await importDaChienPreset();
    return createDaChienStaffList();
  }
  return rows.map((r) => ({
    id: r.id,
    employeeId: r.employeeId,
    name: r.name,
    role: r.role as StaffMember["role"],
    department: r.department as StaffMember["department"],
    subspecialty: r.subspecialty,
    email: r.email,
    active: r.active,
    signatureImageUrl: r.signatureImageUrl || "",
    preferences: parsePrefs(r.preferencesJson),
  }));
}

export async function upsertStaff(member: Partial<StaffMember> & { name: string }): Promise<StaffMember> {
  const id = member.id || crypto.randomUUID();
  const full: StaffMember = {
    id,
    employeeId: member.employeeId || `EMP-${Math.floor(1000 + Math.random() * 9000)}`,
    name: member.name,
    role: member.role || "VS",
    department: member.department || "INTERNAL",
    subspecialty: member.subspecialty || "",
    email: member.email || "",
    active: member.active ?? true,
    signatureImageUrl: member.signatureImageUrl || "",
    preferences: { ...defaultPrefs(), ...(member.preferences || {}) },
  };

  if (!usePostgres()) {
    const db = readLocalDb();
    const idx = db.staff.findIndex((s) => s.id === id);
    if (idx >= 0) db.staff[idx] = full;
    else db.staff.push(full);
    writeLocalDb(db);
    return full;
  }

  const prisma = getPrisma();
  const saved = await prisma.staff.upsert({
    where: { id },
    update: {
      employeeId: full.employeeId,
      name: full.name,
      role: full.role,
      department: full.department,
      subspecialty: full.subspecialty,
      email: full.email,
      active: full.active,
      signatureImageUrl: full.signatureImageUrl,
      preferencesJson: JSON.stringify(full.preferences),
    },
    create: {
      id: full.id,
      employeeId: full.employeeId,
      name: full.name,
      role: full.role,
      department: full.department,
      subspecialty: full.subspecialty,
      email: full.email,
      active: full.active,
      signatureImageUrl: full.signatureImageUrl,
      preferencesJson: JSON.stringify(full.preferences),
    },
  });

  return { ...full, id: saved.id };
}

export async function deleteStaff(id: string): Promise<void> {
  if (!usePostgres()) {
    const db = readLocalDb();
    db.staff = db.staff.filter((s) => s.id !== id);
    writeLocalDb(db);
    return;
  }
  await getPrisma().staff.delete({ where: { id } });
}

// ==================== SESSIONS ====================

function mapPrismaSession(r: any): MeetingSession {
  return {
    id: r.id,
    accessToken: r.accessToken,
    type: r.type,
    department: r.department,
    title: r.title,
    date: r.date,
    startTime: r.startTime,
    endTime: r.endTime,
    location: r.location,
    locked: r.locked,
    status: r.status,
    hostId: r.hostId,
    hostName: r.hostName,
    presenterId: r.presenterId,
    presenterName: r.presenterName,
    patientChartNo: r.patientChartNo,
    patientBedNo: r.patientBedNo,
    patientDiagnosis: r.patientDiagnosis,
    admissionNoteText: r.admissionNoteText || "",
    admissionNoteFileName: r.admissionNoteFileName || "",
    admissionNoteFileData: r.admissionNoteFileData || "",
    journalTitle: r.journalTitle,
    articleTitle: r.articleTitle,
    journalDate: r.journalDate,
    lectureTopic: r.lectureTopic,
    speakerAffiliation: r.speakerAffiliation,
    mmCategory: r.mmCategory,
    mmRootCause: r.mmRootCause,
    mmImprovement: r.mmImprovement,
    isConfidential: r.isConfidential,
    discussionText: r.discussionText,
    discussionAuthorId: r.discussionAuthorId,
    discussionAuthorName: r.discussionAuthorName,
    studentSignatureData: r.studentSignatureData || "",
    discussionSubmittedAt: r.discussionSubmittedAt ? new Date(r.discussionSubmittedAt).toISOString() : null,
    caseSummaryFileName: r.caseSummaryFileName,
    caseSummaryFileData: r.caseSummaryFileData,
    caseSummaryText: r.caseSummaryText,
    teacherRevisedText: r.teacherRevisedText || "",
    hostComment: r.hostComment,
    hostRating: r.hostRating,
    hostSignatureData: r.hostSignatureData,
    hostReviewedAt: r.hostReviewedAt ? new Date(r.hostReviewedAt).toISOString() : null,
    chiefReviewerName: r.chiefReviewerName || "",
    chiefComment: r.chiefComment || "",
    chiefSignatureData: r.chiefSignatureData || "",
    chiefReviewedAt: r.chiefReviewedAt ? new Date(r.chiefReviewedAt).toISOString() : null,
    signInPin: r.signInPin || "",
    signInPinRequired: r.signInPinRequired ?? false,
    signInOpen: r.signInOpen ?? true,
    customSignInIds: parseJsonArray<string>(r.customSignInIdsJson),
    inpatients: (r.inpatients || []).map((i: any) => ({
      id: i.id,
      sessionId: i.sessionId,
      chartNo: i.chartNo,
      bedNo: i.bedNo,
      department: i.department,
      attendingName: i.attendingName,
      diagnosis: i.diagnosis,
      admitDays: i.admitDays,
      caregiverName: i.caregiverName,
      selected: i.selected,
    })),
    attendances: (r.attendances || []).map((a: any) => ({
      id: a.id,
      sessionId: a.sessionId,
      staffId: a.staffId,
      name: a.name,
      role: a.role,
      department: a.department,
      signatureData: a.signatureData,
      signedAt: new Date(a.signedAt).toISOString(),
      method: a.method,
      deviceHash: a.deviceHash || "",
      note: a.note,
    })),
  };
}

export async function listSessions(monthPrefix?: string, typeFilter?: string): Promise<MeetingSession[]> {
  if (!usePostgres()) {
    const db = readLocalDb();
    let list = db.sessions;
    if (monthPrefix) list = list.filter((s) => s.date.startsWith(monthPrefix));
    if (typeFilter) list = list.filter((s) => s.type === typeFilter);
    return list.sort((a, b) => `${a.date} ${a.startTime}`.localeCompare(`${b.date} ${b.startTime}`));
  }

  const prisma = getPrisma();
  const where: any = {};
  if (monthPrefix) where.date = { startsWith: monthPrefix };
  if (typeFilter) where.type = typeFilter;

  const rows = await prisma.meetingSession.findMany({
    where: Object.keys(where).length > 0 ? where : undefined,
    include: { inpatients: true, attendances: true },
    orderBy: [{ date: "asc" }, { startTime: "asc" }],
  });
  return rows.map(mapPrismaSession);
}

export async function getSessionByIdOrToken(idOrToken: string): Promise<MeetingSession | null> {
  if (!usePostgres()) {
    const db = readLocalDb();
    return db.sessions.find((s) => s.id === idOrToken || s.accessToken === idOrToken) || null;
  }
  const prisma = getPrisma();
  const row = await prisma.meetingSession.findFirst({
    where: { OR: [{ id: idOrToken }, { accessToken: idOrToken }] },
    include: { inpatients: true, attendances: true },
  });
  return row ? mapPrismaSession(row) : null;
}

export async function saveSession(session: MeetingSession): Promise<MeetingSession> {
  if (!usePostgres()) {
    const db = readLocalDb();
    const idx = db.sessions.findIndex((s) => s.id === session.id);
    if (idx >= 0) db.sessions[idx] = session;
    else db.sessions.push(session);
    writeLocalDb(db);
    return session;
  }

  const prisma = getPrisma();
  const { inpatients, attendances: _att, customSignInIds, ...fields } = session;
  const data = {
    accessToken: fields.accessToken,
    type: fields.type,
    department: fields.department,
    title: fields.title,
    date: fields.date,
    startTime: fields.startTime,
    endTime: fields.endTime,
    location: fields.location,
    locked: fields.locked,
    status: fields.status,
    hostId: fields.hostId || null,
    hostName: fields.hostName,
    presenterId: fields.presenterId || null,
    presenterName: fields.presenterName,
    patientChartNo: fields.patientChartNo,
    patientBedNo: fields.patientBedNo,
    patientDiagnosis: fields.patientDiagnosis,
    admissionNoteText: fields.admissionNoteText || "",
    admissionNoteFileName: fields.admissionNoteFileName || "",
    admissionNoteFileData: fields.admissionNoteFileData || "",
    journalTitle: fields.journalTitle,
    articleTitle: fields.articleTitle,
    journalDate: fields.journalDate,
    lectureTopic: fields.lectureTopic,
    speakerAffiliation: fields.speakerAffiliation,
    mmCategory: fields.mmCategory,
    mmRootCause: fields.mmRootCause,
    mmImprovement: fields.mmImprovement,
    isConfidential: fields.isConfidential,
    discussionText: fields.discussionText,
    discussionAuthorId: fields.discussionAuthorId || null,
    discussionAuthorName: fields.discussionAuthorName,
    studentSignatureData: fields.studentSignatureData || "",
    discussionSubmittedAt: fields.discussionSubmittedAt ? new Date(fields.discussionSubmittedAt) : null,
    caseSummaryFileName: fields.caseSummaryFileName,
    caseSummaryFileData: fields.caseSummaryFileData,
    caseSummaryText: fields.caseSummaryText,
    teacherRevisedText: fields.teacherRevisedText || "",
    hostComment: fields.hostComment,
    hostRating: fields.hostRating,
    hostSignatureData: fields.hostSignatureData,
    hostReviewedAt: fields.hostReviewedAt ? new Date(fields.hostReviewedAt) : null,
    chiefReviewerName: fields.chiefReviewerName || "",
    chiefComment: fields.chiefComment || "",
    chiefSignatureData: fields.chiefSignatureData || "",
    chiefReviewedAt: fields.chiefReviewedAt ? new Date(fields.chiefReviewedAt) : null,
    signInPin: fields.signInPin || "",
    signInPinRequired: fields.signInPinRequired ?? false,
    signInOpen: fields.signInOpen ?? true,
    customSignInIdsJson: JSON.stringify(customSignInIds || []),
  };

  await prisma.meetingSession.upsert({
    where: { id: fields.id },
    update: data,
    create: { id: fields.id, ...data },
  });

  if (inpatients) {
    await prisma.inpatientCandidate.deleteMany({ where: { sessionId: fields.id } });
    if (inpatients.length > 0) {
      await prisma.inpatientCandidate.createMany({
        data: inpatients.map((i) => ({
          id: i.id || crypto.randomUUID(),
          sessionId: fields.id,
          chartNo: i.chartNo,
          bedNo: i.bedNo,
          department: i.department,
          attendingName: i.attendingName,
          diagnosis: i.diagnosis,
          admitDays: i.admitDays,
          caregiverName: i.caregiverName,
          selected: i.selected,
        })),
      });
    }
  }

  return (await getSessionByIdOrToken(fields.id)) || session;
}

export async function replaceUnlockedMonthSessions(
  monthPrefix: string,
  newSessions: MeetingSession[]
): Promise<void> {
  if (!usePostgres()) {
    const db = readLocalDb();
    const kept = db.sessions.filter(
      (s) => !s.date.startsWith(monthPrefix) || s.locked
    );
    db.sessions = [...kept, ...newSessions];
    writeLocalDb(db);
    return;
  }

  const prisma = getPrisma();
  await prisma.meetingSession.deleteMany({
    where: {
      date: { startsWith: monthPrefix },
      locked: false,
    },
  });
  for (const s of newSessions) {
    await saveSession(s);
  }
}

export async function deleteCourseRule(type: string): Promise<void> {
  if (!usePostgres()) {
    const db = readLocalDb();
    db.courseRules = db.courseRules.filter((r) => r.type !== type);
    writeLocalDb(db);
    return;
  }
  await getPrisma().courseRule.delete({ where: { type } });
}

export async function deleteMonthSessions(monthPrefix: string): Promise<number> {
  if (!usePostgres()) {
    const db = readLocalDb();
    const before = db.sessions.length;
    db.sessions = db.sessions.filter((s) => !s.date.startsWith(monthPrefix));
    writeLocalDb(db);
    return before - db.sessions.length;
  }
  const res = await getPrisma().meetingSession.deleteMany({
    where: { date: { startsWith: monthPrefix } },
  });
  return res.count;
}

export async function deleteSession(id: string): Promise<void> {
  if (!usePostgres()) {
    const db = readLocalDb();
    db.sessions = db.sessions.filter((s) => s.id !== id);
    writeLocalDb(db);
    return;
  }
  await getPrisma().meetingSession.delete({ where: { id } });
}

export async function addAttendanceRecord(
  sessionId: string,
  record: Omit<AttendanceRecord, "id" | "sessionId" | "signedAt">
): Promise<AttendanceRecord> {
  const created: AttendanceRecord = {
    id: crypto.randomUUID(),
    sessionId,
    staffId: record.staffId || null,
    name: record.name,
    role: record.role,
    department: record.department,
    signatureData: record.signatureData,
    signedAt: new Date().toISOString(),
    method: record.method,
    deviceHash: record.deviceHash || "",
    note: record.note || "",
  };

  if (!usePostgres()) {
    const db = readLocalDb();
    const session = db.sessions.find((s) => s.id === sessionId);
    if (!session) throw new Error("Session not found");
    const existingIdx = session.attendances.findIndex(
      (a) => (record.staffId && a.staffId === record.staffId) || a.name === record.name
    );
    if (existingIdx >= 0) session.attendances[existingIdx] = created;
    else session.attendances.push(created);
    writeLocalDb(db);
    return created;
  }

  const prisma = getPrisma();
  const existing = await prisma.attendanceRecord.findFirst({
    where: {
      sessionId,
      OR: record.staffId ? [{ staffId: record.staffId }, { name: record.name }] : [{ name: record.name }],
    },
  });
  if (existing) {
    await prisma.attendanceRecord.update({
      where: { id: existing.id },
      data: {
        signatureData: created.signatureData,
        signedAt: new Date(created.signedAt),
        method: created.method,
        deviceHash: created.deviceHash,
        note: created.note,
        role: created.role,
        department: created.department,
      },
    });
    return { ...created, id: existing.id };
  }

  await prisma.attendanceRecord.create({
    data: {
      id: created.id,
      sessionId,
      staffId: created.staffId,
      name: created.name,
      role: created.role,
      department: created.department,
      signatureData: created.signatureData,
      signedAt: new Date(created.signedAt),
      method: created.method,
      deviceHash: created.deviceHash || "",
      note: created.note,
    },
  });
  return created;
}

export async function removeAttendanceRecord(sessionId: string, attendanceId: string): Promise<void> {
  if (!usePostgres()) {
    const db = readLocalDb();
    const session = db.sessions.find((s) => s.id === sessionId);
    if (session) {
      session.attendances = session.attendances.filter((a) => a.id !== attendanceId);
      writeLocalDb(db);
    }
    return;
  }
  await getPrisma().attendanceRecord.delete({ where: { id: attendanceId } });
}

export async function setInpatientsForSession(
  sessionId: string,
  candidates: Omit<InpatientCandidate, "id" | "sessionId" | "selected">[]
): Promise<MeetingSession | null> {
  const session = await getSessionByIdOrToken(sessionId);
  if (!session) return null;
  session.inpatients = candidates.map((c) => ({
    ...c,
    id: crypto.randomUUID(),
    sessionId: session.id,
    selected: false,
  }));
  if (session.status === "SCHEDULED" && session.inpatients.length > 0) {
    session.status = "LIST_READY";
  }
  return saveSession(session);
}
