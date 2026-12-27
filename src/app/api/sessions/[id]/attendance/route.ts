import { NextRequest, NextResponse } from "next/server";
import {
  addAttendanceRecord,
  getSessionByIdOrToken,
  listStaff,
  removeAttendanceRecord,
} from "@/lib/store";
import { isAdminAuthenticated } from "@/lib/auth";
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
      action?: "AUTO_SIGN_MISSING_VS";
      staffId?: string;
      name?: string;
      role?: StaffRole;
      department?: string;
      signatureData?: string;
      method?: "QR" | "KIOSK" | "ADMIN_MANUAL" | "AUTO_VS";
      pin?: string;
      deviceHash?: string;
      note?: string;
    };

    // #11 One-click auto-sign all missing attending physicians (VS / CHIEF)
    if (body.action === "AUTO_SIGN_MISSING_VS") {
      if (!(await isAdminAuthenticated())) {
        return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
      }
      const allStaff = await listStaff();
      const customSet =
        session.customSignInIds && session.customSignInIds.length > 0
          ? new Set(session.customSignInIds)
          : null;

      const targetDoctors = allStaff.filter((s) => {
        if (!s.active) return false;
        if (s.role !== "VP" && s.role !== "CHIEF" && s.role !== "VS") return false;
        if (customSet) return customSet.has(s.id);
        return session.department === "ALL" || s.department === session.department;
      });

      const alreadySignedIds = new Set(session.attendances.map((a) => a.staffId).filter(Boolean));
      const alreadySignedNames = new Set(session.attendances.map((a) => a.name));

      let addedCount = 0;
      for (const doc of targetDoctors) {
        if (alreadySignedIds.has(doc.id) || alreadySignedNames.has(doc.name)) continue;
        await addAttendanceRecord(session.id, {
          staffId: doc.id,
          name: doc.name,
          role: doc.role,
          department: doc.department,
          // Use future HIS hand-drawn signature URL/data if configured; otherwise digital sign-in stamp
          signatureData: doc.signatureImageUrl || "",
          method: "AUTO_VS",
          note: doc.signatureImageUrl ? "HIS電子手繪簽名自動帶入" : "課後一鍵補簽主治醫師（電子簽到）",
        });
        addedCount++;
      }

      const updated = await getSessionByIdOrToken(session.id);
      return NextResponse.json({ ok: true, addedCount, session: updated });
    }

    const method = body.method || "QR";

    // #10 Anti-proxy checks for QR self-sign-in
    if (method === "QR") {
      if (!session.signInOpen) {
        return NextResponse.json(
          { error: "本場會議目前未開放簽到或已截止，請洽現場教研部人員。" },
          { status: 403 }
        );
      }
      if (session.signInPinRequired && session.signInPin) {
        if ((body.pin || "").trim() !== session.signInPin.trim()) {
          return NextResponse.json(
            { error: "現場簽到驗證碼錯誤！請查看會議室現場投影之 4 碼驗證碼。" },
            { status: 403 }
          );
        }
      }
      if (body.deviceHash) {
        const sameDeviceOtherPerson = session.attendances.find(
          (a) =>
            a.method === "QR" &&
            a.deviceHash &&
            a.deviceHash === body.deviceHash &&
            a.name !== body.name?.trim()
        );
        if (sameDeviceOtherPerson) {
          return NextResponse.json(
            {
              error: `防代簽限制：此手機裝置已為「${sameDeviceOtherPerson.name}」完成簽到，同一支手機不可重複幫他人代簽。`,
            },
            { status: 403 }
          );
        }
      }
    }

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "請選擇或輸入姓名" }, { status: 400 });
    }

    const record = await addAttendanceRecord(session.id, {
      staffId: body.staffId || null,
      name: body.name.trim(),
      role: body.role || "VS",
      department: body.department || "",
      signatureData: body.signatureData || "",
      method,
      deviceHash: body.deviceHash || "",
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
