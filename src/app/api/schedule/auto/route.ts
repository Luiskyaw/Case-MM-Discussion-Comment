import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import {
  listCourseRules,
  listSessions,
  listStaff,
  replaceUnlockedMonthSessions,
} from "@/lib/store";
import { AutoScheduleRequest, generateMonthlySchedule } from "@/lib/scheduler";

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as AutoScheduleRequest;
    const year = Number(body.year) || new Date().getFullYear();
    const month = Number(body.month) || new Date().getMonth() + 1;
    const monthPrefix = `${year}-${String(month).padStart(2, "0")}`;

    const [staff, existing, rules] = await Promise.all([
      listStaff(),
      listSessions(monthPrefix),
      listCourseRules(),
    ]);

    const result = generateMonthlySchedule(
      { year, month, enabledTypes: body.enabledTypes },
      staff,
      existing,
      rules
    );

    await replaceUnlockedMonthSessions(monthPrefix, result.created);
    const updatedSessions = await listSessions(monthPrefix);

    return NextResponse.json({
      ok: true,
      createdCount: result.created.length,
      preservedLocked: result.preservedLocked,
      warnings: result.warnings,
      sessions: updatedSessions,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "自動排課失敗" }, { status: 500 });
  }
}
