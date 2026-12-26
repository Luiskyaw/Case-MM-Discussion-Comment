import { NextRequest, NextResponse } from "next/server";
import { getSessionByIdOrToken, listSessions, listStaff } from "@/lib/store";
import {
  exportSessionToPdf,
  exportSessionToPptx,
  exportSessionToWord,
  exportToExcel,
} from "@/lib/exporters";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const format = (searchParams.get("format") || "pdf").toLowerCase();
    const sessionId = searchParams.get("sessionId");
    const month = searchParams.get("month") || undefined;

    const staffList = await listStaff();

    if (format === "xlsx" || format === "excel") {
      const sessions = sessionId
        ? [await getSessionByIdOrToken(sessionId)].filter(Boolean) as any[]
        : await listSessions(month);
      const buf = await exportToExcel(sessions, staffList);
      const filename = encodeURIComponent(
        sessionId ? `教研部會議紀錄_${sessionId.slice(0, 8)}.xlsx` : `教研部排課與出席總表_${month || "全部"}.xlsx`
      );
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        },
      });
    }

    if (!sessionId) {
      return NextResponse.json({ error: "此格式匯出需指定 sessionId" }, { status: 400 });
    }

    const session = await getSessionByIdOrToken(sessionId);
    if (!session) {
      return NextResponse.json({ error: "找不到該場會議" }, { status: 404 });
    }

    const baseName = `${session.date}_${session.title}`;

    if (format === "docx" || format === "word") {
      const buf = await exportSessionToWord(session, staffList);
      const filename = encodeURIComponent(`${baseName}.docx`);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        },
      });
    }

    if (format === "pptx" || format === "ppt") {
      const buf = await exportSessionToPptx(session);
      const filename = encodeURIComponent(`${baseName}.pptx`);
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
        },
      });
    }

    // Default: PDF (merged with uploaded case summary PDF!)
    const buf = await exportSessionToPdf(session, staffList);
    const filename = encodeURIComponent(`${baseName}.pdf`);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename*=UTF-8''${filename}`,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "檔案匯出失敗" }, { status: 500 });
  }
}
