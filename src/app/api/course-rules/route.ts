import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/auth";
import { importDaChienPreset, listCourseRules, saveCourseRule } from "@/lib/store";
import { CourseRule } from "@/types/mededu";

export async function GET() {
  try {
    const rules = await listCourseRules();
    return NextResponse.json({ rules });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "讀取課程規則失敗" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as { rule: CourseRule };
    if (!body.rule?.type) {
      return NextResponse.json({ error: "缺少課程類型" }, { status: 400 });
    }
    const saved = await saveCourseRule(body.rule);
    return NextResponse.json({ rule: saved });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "儲存課程規則失敗" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as { action?: string };
    if (body.action === "IMPORT_DACHIEN") {
      const result = await importDaChienPreset();
      return NextResponse.json({ ok: true, ...result });
    }
    return NextResponse.json({ error: "未知操作" }, { status: 400 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "匯入失敗" }, { status: 500 });
  }
}
