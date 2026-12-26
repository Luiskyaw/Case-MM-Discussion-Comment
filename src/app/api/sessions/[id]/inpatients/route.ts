import { NextRequest, NextResponse } from "next/server";
import { getSessionByIdOrToken, setInpatientsForSession } from "@/lib/store";
import { cloudTrialHisAdapter, parseInpatientText } from "@/lib/integrations/his-adapter";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const session = await getSessionByIdOrToken(id);
    if (!session) return NextResponse.json({ error: "找不到該場會議" }, { status: 404 });

    const body = (await req.json()) as {
      source: "PASTE" | "MOCK_HIS";
      rawText?: string;
    };

    const dept = session.department === "SURGERY" ? "SURGERY" : "INTERNAL";
    const isMorning =
      session.type === "MORNING_INTERNAL" || session.type === "MORNING_SURGERY";

    let candidates;
    if (body.source === "MOCK_HIS") {
      candidates = await cloudTrialHisAdapter.fetchInpatientList({
        department: dept,
        maxAdmitDays: isMorning ? 3 : undefined,
      });
    } else {
      const parsed = parseInpatientText(body.rawText || "", dept);
      // 大內/大外科晨會自動篩選 3 日內住院名單
      candidates = isMorning ? parsed.filter((p) => p.admitDays <= 3) : parsed;
    }

    const updated = await setInpatientsForSession(session.id, candidates);
    return NextResponse.json({ session: updated, count: candidates.length });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "匯入住院名單失敗" }, { status: 500 });
  }
}
