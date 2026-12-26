import { NextRequest, NextResponse } from "next/server";
import {
  addAttendanceRecord,
  getSessionByIdOrToken,
  removeAttendanceRecord,
} from "@/lib/store";
import { StaffRole } from "@/types/mededu";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getSessionByIdOrToken(id);
    if (!session) return NextResponse.json({ error: "找不到該場會議" }, { status: 404 });

    const body = (await req.json()) as {
      staffId?: string;
      name: string;
      role: StaffRole;
      department?: string;
      signatureData?: string;
      method?: "QR" | "KIOSK" | "ADMIN_MANUAL";
      note?: string;
    };

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "請選擇或輸入姓名" }, { status: 400 });
    }

    const record = await addAttendanceRecord(session.id, {
      staffId: body.staffId || null,
      name: body.name.trim(),
      role: body.role || "VS",
      department: body.department || "",
      signatureData: body.signatureData || "",
      method: body.method || "QR",
      note: body.note || "",
    });

    const updated = await getSessionByIdOrToken(session.id);
    return NextResponse.json({ record, session: updated });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "簽到失敗" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(req.url);
    const attendanceId = searchParams.get("attendanceId");
    if (!attendanceId) {
      return NextResponse.json({ error: "缺少 attendanceId" }, { status: 400 });
    }
    await removeAttendanceRecord(id, attendanceId);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "移除簽到失敗" }, { status: 500 });
  }
}
