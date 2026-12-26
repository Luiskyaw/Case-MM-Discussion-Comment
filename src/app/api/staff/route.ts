import { NextRequest, NextResponse } from "next/server";
import { deleteStaff, listStaff, upsertStaff } from "@/lib/store";
import { isAdminAuthenticated } from "@/lib/auth";
import { StaffMember } from "@/types/mededu";

export async function GET() {
  try {
    const staff = await listStaff();
    return NextResponse.json({ staff });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "無法讀取人員名單" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as Partial<StaffMember> & { name: string };
    if (!body.name?.trim()) {
      return NextResponse.json({ error: "姓名不可為空" }, { status: 400 });
    }
    const saved = await upsertStaff(body);
    return NextResponse.json({ staff: saved });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "儲存失敗" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const body = (await req.json()) as { items: (Partial<StaffMember> & { name: string })[] };
    const results: StaffMember[] = [];
    for (const item of body.items || []) {
      if (!item.name?.trim()) continue;
      results.push(await upsertStaff(item));
    }
    return NextResponse.json({ staff: results });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "批次儲存失敗" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "需要教研部管理員權限" }, { status: 401 });
  }
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "缺少 id" }, { status: 400 });
    await deleteStaff(id);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "刪除失敗" }, { status: 500 });
  }
}
