import fs from "fs";
import path from "path";
import ExcelJS from "exceljs";
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import PptxGenJS from "pptxgenjs";
import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {
  DEPARTMENT_LABELS,
  MEETING_TYPES,
  MeetingSession,
  ROLE_LABELS,
  STATUS_LABELS,
  StaffMember,
} from "@/types/mededu";

function dataUrlToBuffer(dataUrl: string): Buffer | null {
  if (!dataUrl || !dataUrl.includes(",")) return null;
  try {
    const base64 = dataUrl.split(",")[1];
    return Buffer.from(base64, "base64");
  } catch {
    return null;
  }
}

function getTopicSummary(s: MeetingSession): string {
  if (s.type === "JOURNAL_CLUB") {
    return [s.journalTitle, s.articleTitle].filter(Boolean).join(" - ") || "（待選定期刊）";
  }
  if (s.type === "GRAND_ROUND" || s.type === "HOSPITAL_LECTURE") {
    return s.lectureTopic || "（待確認講題）";
  }
  const parts = [];
  if (s.patientChartNo) parts.push(`病歷號:${s.patientChartNo}`);
  if (s.patientBedNo) parts.push(`床號:${s.patientBedNo}`);
  if (s.patientDiagnosis) parts.push(s.patientDiagnosis);
  return parts.join(" | ") || "（待選案）";
}

// ==================== 1. EXCEL (.xlsx) ====================
export async function exportToExcel(
  sessions: MeetingSession[],
  staffList: StaffMember[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "教研部課程排課與作業系統";
  wb.created = new Date();

  // Sheet 1: 排課總表
  const ws1 = wb.addWorksheet("排課與作業總表");
  ws1.columns = [
    { header: "日期", key: "date", width: 13 },
    { header: "時段", key: "time", width: 14 },
    { header: "會議類別", key: "type", width: 22 },
    { header: "科別", key: "dept", width: 10 },
    { header: "會議名稱", key: "title", width: 22 },
    { header: "地點", key: "location", width: 16 },
    { header: "主持醫師/講者", key: "host", width: 16 },
    { header: "報告/照顧者", key: "presenter", width: 15 },
    { header: "個案/期刊/講題摘要", key: "topic", width: 38 },
    { header: "狀態", key: "status", width: 15 },
    { header: "簽到人數", key: "attCount", width: 11 },
    { header: "評核", key: "rating", width: 10 },
  ];

  ws1.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws1.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0369A1" },
  };

  for (const s of sessions) {
    ws1.addRow({
      date: s.date,
      time: `${s.startTime}-${s.endTime}`,
      type: MEETING_TYPES[s.type]?.label || s.type,
      dept: DEPARTMENT_LABELS[s.department] || s.department,
      title: s.title,
      location: s.location,
      host: s.hostName,
      presenter: s.presenterName || "-",
      topic: getTopicSummary(s),
      status: STATUS_LABELS[s.status]?.label || s.status,
      attCount: s.attendances.length,
      rating: s.hostRating || "-",
    });
  }

  // Sheet 2: 醫師與學員統計
  const ws2 = wb.addWorksheet("人員主持與出席統計");
  ws2.columns = [
    { header: "員編", key: "empId", width: 12 },
    { header: "姓名", key: "name", width: 14 },
    { header: "職級", key: "role", width: 16 },
    { header: "科別", key: "dept", width: 12 },
    { header: "次專科", key: "sub", width: 16 },
    { header: "主持次數", key: "hosted", width: 12 },
    { header: "報告/負責次數", key: "presented", width: 15 },
    { header: "簽到出席次數", key: "attended", width: 15 },
  ];
  ws2.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws2.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0F766E" },
  };

  for (const st of staffList) {
    const hosted = sessions.filter((s) => s.hostId === st.id || s.hostName === st.name).length;
    const presented = sessions.filter((s) => s.presenterId === st.id || s.presenterName === st.name).length;
    const attended = sessions.filter((s) =>
      s.attendances.some((a) => a.staffId === st.id || a.name === st.name)
    ).length;
    ws2.addRow({
      empId: st.employeeId,
      name: st.name,
      role: ROLE_LABELS[st.role],
      dept: DEPARTMENT_LABELS[st.department],
      sub: st.subspecialty,
      hosted,
      presented,
      attended,
    });
  }

  // Sheet 3: 電子簽到明細
  const ws3 = wb.addWorksheet("電子簽到明細");
  ws3.columns = [
    { header: "日期", key: "date", width: 13 },
    { header: "會議名稱", key: "title", width: 22 },
    { header: "簽到人", key: "name", width: 14 },
    { header: "身分別", key: "role", width: 16 },
    { header: "科別", key: "dept", width: 12 },
    { header: "簽到方式", key: "method", width: 14 },
    { header: "簽到時間", key: "signedAt", width: 22 },
    { header: "備註", key: "note", width: 20 },
  ];
  ws3.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws3.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF4338CA" },
  };

  for (const s of sessions) {
    for (const a of s.attendances) {
      ws3.addRow({
        date: s.date,
        title: s.title,
        name: a.name,
        role: ROLE_LABELS[a.role] || a.role,
        dept: DEPARTMENT_LABELS[a.department as keyof typeof DEPARTMENT_LABELS] || a.department,
        method: a.method === "QR" ? "QR自助簽到" : a.method === "KIOSK" ? "平板傳閱" : "管理員補登",
        signedAt: new Date(a.signedAt).toLocaleString("zh-TW"),
        note: a.note,
      });
    }
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

// ==================== 2. WORD (.docx) ====================
function cell(text: string, bold = false, shadingFill?: string): TableCell {
  return new TableCell({
    shading: shadingFill ? { fill: shadingFill } : undefined,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold, size: 22, font: "Microsoft JhengHei" })],
      }),
    ],
  });
}

function signatureCell(signatureData: string, fallbackText: string): TableCell {
  const buf = dataUrlToBuffer(signatureData);
  if (buf) {
    return new TableCell({
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [
        new Paragraph({
          children: [
            new ImageRun({
              data: buf,
              transformation: { width: 110, height: 36 },
              type: "png",
            }),
          ],
        }),
      ],
    });
  }
  return cell(fallbackText);
}

export async function exportSessionToWord(
  session: MeetingSession,
  staffList: StaffMember[]
): Promise<Buffer> {
  const isJournal = session.type === "JOURNAL_CLUB";
  const isLecture = session.type === "GRAND_ROUND" || session.type === "HOSPITAL_LECTURE";

  // Build cover metadata rows
  const infoRows: TableRow[] = [
    new TableRow({
      children: [
        cell("日期與時間", true, "E0F2FE"),
        cell(`${session.date}  ${session.startTime} - ${session.endTime}`),
        cell("會議地點", true, "E0F2FE"),
        cell(session.location),
      ],
    }),
    new TableRow({
      children: [
        cell(isLecture ? "演講者" : "主持醫師", true, "E0F2FE"),
        cell(session.hostName || "未指定"),
        cell(isLecture ? "講師單位" : "報告/照顧者", true, "E0F2FE"),
        cell(isLecture ? session.speakerAffiliation || "-" : session.presenterName || "-"),
      ],
    }),
  ];

  if (isJournal) {
    infoRows.push(
      new TableRow({
        children: [
          cell("期刊雜誌名稱", true, "FEF3C7"),
          cell(`${session.journalTitle || "-"} (${session.journalDate || ""})`),
          cell("論文標題", true, "FEF3C7"),
          cell(session.articleTitle || "-"),
        ],
      })
    );
  } else if (isLecture) {
    infoRows.push(
      new TableRow({
        children: [
          cell("演講主題", true, "EDE9FE"),
          new TableCell({
            columnSpan: 3,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [new Paragraph({ children: [new TextRun({ text: session.lectureTopic || "-", size: 22 })] })],
          }),
        ],
      })
    );
  } else {
    infoRows.push(
      new TableRow({
        children: [
          cell("病人病歷號", true, "E0F2FE"),
          cell(session.patientChartNo || "（未填）"),
          cell("床號", true, "E0F2FE"),
          cell(session.patientBedNo || "（未填）"),
        ],
      }),
      new TableRow({
        children: [
          cell("主要診斷", true, "E0F2FE"),
          new TableCell({
            columnSpan: 3,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            children: [new Paragraph({ children: [new TextRun({ text: session.patientDiagnosis || "（未填）", size: 22 })] })],
          }),
        ],
      })
    );
  }

  // Separate signatures into VS/CHIEF and NP/RESIDENT
  const deptFilter = (dept: string) =>
    session.department === "ALL" || dept === session.department;

  const attByStaffId = new Map(session.attendances.filter((a) => a.staffId).map((a) => [a.staffId!, a]));
  const attByName = new Map(session.attendances.map((a) => [a.name, a]));

  const deptDoctors = staffList.filter(
    (st) => st.active && (st.role === "CHIEF" || st.role === "VS") && deptFilter(st.department)
  );
  const deptLearners = staffList.filter(
    (st) => st.active && (st.role === "NP" || st.role === "RESIDENT") && deptFilter(st.department)
  );

  const buildSignTable = (title: string, members: StaffMember[], extraRole: "DOC" | "LEARNER") => {
    const rows: TableRow[] = [
      new TableRow({
        children: [
          cell("姓名", true, "F1F5F9"),
          cell("職級 / 科別", true, "F1F5F9"),
          cell("簽名", true, "F1F5F9"),
          cell("簽到時間", true, "F1F5F9"),
        ],
      }),
    ];

    const usedNames = new Set<string>();
    for (const m of members) {
      const att = attByStaffId.get(m.id) || attByName.get(m.name);
      usedNames.add(m.name);
      rows.push(
        new TableRow({
          children: [
            cell(m.name),
            cell(`${ROLE_LABELS[m.role]} / ${m.subspecialty || DEPARTMENT_LABELS[m.department]}`),
            att ? signatureCell(att.signatureData, "✓ 已電子簽到") : cell(""),
            cell(att ? new Date(att.signedAt).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" }) : ""),
          ],
        })
      );
    }

    // Add ad-hoc / cross-department attendees
    for (const att of session.attendances) {
      if (usedNames.has(att.name)) continue;
      const isDoc = att.role === "CHIEF" || att.role === "VS";
      if ((extraRole === "DOC" && isDoc) || (extraRole === "LEARNER" && !isDoc)) {
        rows.push(
          new TableRow({
            children: [
              cell(att.name),
              cell(`${ROLE_LABELS[att.role]} / ${att.department}`),
              signatureCell(att.signatureData, "✓ 已電子簽到"),
              cell(new Date(att.signedAt).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" })),
            ],
          })
        );
      }
    }

    return [
      new Paragraph({
        text: title,
        heading: HeadingLevel.HEADING_3,
        spacing: { before: 240, after: 100 },
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
          bottom: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
          left: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
          right: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
          insideHorizontal: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
          insideVertical: { style: BorderStyle.SINGLE, size: 1, color: "CBD5E1" },
        },
        rows,
      }),
    ];
  };

  const children: any[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `教研部教學會議紀錄與簽到單 — ${session.title}`,
          bold: true,
          size: 32,
          font: "Microsoft JhengHei",
        }),
      ],
      spacing: { after: 120 },
    }),
  ];

  if (session.isConfidential) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: "【機密文件 CONFIDENTIAL — 限院內醫療品質改善討論使用】",
            bold: true,
            color: "BE123C",
            size: 22,
          }),
        ],
        spacing: { after: 160 },
      })
    );
  }

  children.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: infoRows,
    }),
    ...buildSignTable("一、主治醫師簽名區", deptDoctors, "DOC"),
    ...buildSignTable("二、專科護理師與住院醫師簽名區", deptLearners, "LEARNER"),
    new Paragraph({
      text: "三、學員討論內容 (Discussion)",
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 320, after: 100 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `撰寫者：${session.discussionAuthorName || session.presenterName || "未填"}`,
          italics: true,
          size: 20,
          color: "475569",
        }),
      ],
      spacing: { after: 80 },
    }),
    ...((session.discussionText || "（尚未繳交 Discussion）").split("\n").map(
      (line) =>
        new Paragraph({
          children: [new TextRun({ text: line, size: 22 })],
          spacing: { after: 60 },
        })
    ))
  );

  if (session.caseSummaryText || session.caseSummaryFileName) {
    children.push(
      new Paragraph({
        text: "四、教研部附加病歷摘要",
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 280, after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: session.caseSummaryText || `已附加 PDF 檔案：${session.caseSummaryFileName}`,
            size: 22,
          }),
        ],
      })
    );
  }

  if (session.type === "MM_CONFERENCE") {
    children.push(
      new Paragraph({
        text: "M&M 檢討與改善對策",
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 280, after: 100 },
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: `事件分類：${session.mmCategory === "MORTALITY" ? "死亡個案 (Mortality)" : session.mmCategory === "MORBIDITY" ? "併發症個案 (Morbidity)" : "未分類"}`,
            bold: true,
            size: 22,
          }),
        ],
      }),
      new Paragraph({
        children: [new TextRun({ text: `原因分析：${session.mmRootCause || "（未填）"}`, size: 22 })],
      }),
      new Paragraph({
        children: [new TextRun({ text: `改善對策：${session.mmImprovement || "（未填）"}`, size: 22 })],
      })
    );
  }

  children.push(
    new Paragraph({
      text: "五、主持醫師講評與批改 (Comment)",
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 280, after: 100 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `評核等第：${session.hostRating || "待批改"}`,
          bold: true,
          size: 22,
        }),
      ],
      spacing: { after: 80 },
    }),
    new Paragraph({
      children: [new TextRun({ text: session.hostComment || "（主持醫師尚未填寫 Comment）", size: 22 })],
      spacing: { after: 120 },
    })
  );

  const hostSigBuf = dataUrlToBuffer(session.hostSignatureData);
  if (hostSigBuf) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: "主持醫師核章：", bold: true, size: 22 }),
          new ImageRun({
            data: hostSigBuf,
            transformation: { width: 130, height: 44 },
            type: "png",
          }),
        ],
      })
    );
  }

  const doc = new Document({
    sections: [{ children }],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

// ==================== 3. POWERPOINT (.pptx) ====================
export async function exportSessionToPptx(session: MeetingSession): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = "教研部課程排課與作業系統";
  pptx.title = session.title;

  const accent = (MEETING_TYPES[session.type]?.badgeHex || "#0284c7").replace("#", "");

  // Slide 1: Cover
  const s1 = pptx.addSlide();
  s1.background = { color: "F8FAFC" };
  s1.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 1.4, fill: { color: accent } });
  s1.addText("醫院教學研究部 教學會議簡報", {
    x: 0.6,
    y: 0.35,
    w: 12,
    h: 0.6,
    fontSize: 22,
    bold: true,
    color: "FFFFFF",
  });
  s1.addText(session.title, {
    x: 0.6,
    y: 2.0,
    w: 12,
    h: 1.0,
    fontSize: 36,
    bold: true,
    color: "0F172A",
  });
  if (session.isConfidential) {
    s1.addText("CONFIDENTIAL — 機密品質改善討論", {
      x: 0.6,
      y: 3.0,
      w: 6,
      h: 0.45,
      fontSize: 14,
      bold: true,
      color: "BE123C",
      fill: { color: "FFE4E6" },
    });
  }
  s1.addText(
    [
      `日期時間：${session.date}  ${session.startTime} - ${session.endTime}`,
      `會議地點：${session.location}`,
      `主持醫師／講者：${session.hostName}`,
      session.presenterName ? `報告／照顧者：${session.presenterName}` : "",
      `簽到出席人數：${session.attendances.length} 人`,
    ]
      .filter(Boolean)
      .join("\n"),
    {
      x: 0.6,
      y: 3.8,
      w: 11.5,
      h: 2.5,
      fontSize: 18,
      color: "334155",
      lineSpacingMultiple: 1.4,
    }
  );

  // Slide 2: Case / Journal / Lecture Details
  const s2 = pptx.addSlide();
  s2.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: accent } });
  s2.addText("會議主題與基本資料", {
    x: 0.5,
    y: 0.2,
    w: 12,
    h: 0.5,
    fontSize: 22,
    bold: true,
    color: "FFFFFF",
  });

  const detailLines: string[] = [];
  if (session.type === "JOURNAL_CLUB") {
    detailLines.push(`期刊名稱：${session.journalTitle || "待填"}`);
    detailLines.push(`出版年月：${session.journalDate || "待填"}`);
    detailLines.push(`論文標題：${session.articleTitle || "待填"}`);
  } else if (session.type === "GRAND_ROUND" || session.type === "HOSPITAL_LECTURE") {
    detailLines.push(`演講主題：${session.lectureTopic || "待填"}`);
    detailLines.push(`演講者：${session.hostName} (${session.speakerAffiliation || "院內外講師"})`);
  } else {
    detailLines.push(`病人病歷號（去識別化）：${session.patientChartNo || "待選案"}`);
    detailLines.push(`床號：${session.patientBedNo || "待選案"}`);
    detailLines.push(`臨床診斷：${session.patientDiagnosis || "待選案"}`);
    if (session.caseSummaryText) {
      detailLines.push(`\n病歷摘要：\n${session.caseSummaryText}`);
    }
  }
  s2.addText(detailLines.join("\n"), {
    x: 0.6,
    y: 1.3,
    w: 12,
    h: 5.5,
    fontSize: 18,
    color: "1E293B",
    valign: "top",
    lineSpacingMultiple: 1.35,
  });

  // Slide 3: Discussion
  const s3 = pptx.addSlide();
  s3.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: accent } });
  s3.addText(`Discussion 討論重點（撰寫者：${session.discussionAuthorName || session.presenterName || "-"}）`, {
    x: 0.5,
    y: 0.2,
    w: 12,
    h: 0.5,
    fontSize: 20,
    bold: true,
    color: "FFFFFF",
  });
  s3.addText(session.discussionText || "（尚未繳交 Discussion）", {
    x: 0.6,
    y: 1.25,
    w: 12.1,
    h: 5.7,
    fontSize: 15,
    color: "1E293B",
    valign: "top",
    lineSpacingMultiple: 1.25,
  });

  // Slide 4 (M&M): Root Cause & Improvement
  if (session.type === "MM_CONFERENCE") {
    const sMM = pptx.addSlide();
    sMM.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: "BE123C" } });
    sMM.addText("M&M 原因分析與品質改善對策", {
      x: 0.5,
      y: 0.2,
      w: 12,
      h: 0.5,
      fontSize: 20,
      bold: true,
      color: "FFFFFF",
    });
    sMM.addText(
      `【事件分類】${session.mmCategory || "未分類"}\n\n【原因分析】\n${session.mmRootCause || "（未填）"}\n\n【改善對策與追蹤】\n${session.mmImprovement || "（未填）"}`,
      {
        x: 0.6,
        y: 1.3,
        w: 12,
        h: 5.5,
        fontSize: 16,
        color: "1E293B",
        valign: "top",
        lineSpacingMultiple: 1.35,
      }
    );
  }

  // Final Slide: Host Comment
  const sLast = pptx.addSlide();
  sLast.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: "0F766E" } });
  sLast.addText("主持醫師講評與批改 (Comment)", {
    x: 0.5,
    y: 0.2,
    w: 12,
    h: 0.5,
    fontSize: 20,
    bold: true,
    color: "FFFFFF",
  });
  sLast.addText(
    `主持醫師：${session.hostName}\n評核等第：${session.hostRating || "待批改"}\n\n${session.hostComment || "（尚未填寫 Comment）"}`,
    {
      x: 0.6,
      y: 1.3,
      w: 12,
      h: 5.5,
      fontSize: 17,
      color: "1E293B",
      valign: "top",
      lineSpacingMultiple: 1.4,
    }
  );

  const out = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.from(out as Uint8Array);
}

// ==================== 4. PDF (.pdf) WITH MERGED CASE SUMMARY ====================
function findCjkFontBytes(): Uint8Array | null {
  const candidates: string[] = [
    path.join(process.cwd(), "public", "fonts", "NotoSansTC-Regular.ttf"),
    path.join(process.cwd(), "public", "fonts", "kaiu.ttf"),
  ];
  if (process.platform === "win32" && process.env.WINDIR) {
    const winFonts = path.join(process.env.WINDIR, "Fonts");
    candidates.push(path.join(winFonts, "kaiu.ttf"), path.join(winFonts, "simhei.ttf"));
  }
  for (const p of candidates) {
    try {
      if (fs.existsSync(p) && (p.endsWith(".ttf") || p.endsWith(".otf"))) {
        return new Uint8Array(fs.readFileSync(p));
      }
    } catch {
      // ignore
    }
  }
  return null;
}

function wrapText(text: string, maxCharsPerLine = 42): string[] {
  const lines: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    if (rawLine.length <= maxCharsPerLine) {
      lines.push(rawLine);
    } else {
      for (let i = 0; i < rawLine.length; i += maxCharsPerLine) {
        lines.push(rawLine.slice(i, i + maxCharsPerLine));
      }
    }
  }
  return lines;
}

export async function exportSessionToPdf(
  session: MeetingSession,
  staffList: StaffMember[]
): Promise<Buffer> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.registerFontkit(fontkit);

  const cjkBytes = findCjkFontBytes();
  const hasCjk = Boolean(cjkBytes);
  const font = cjkBytes
    ? await pdfDoc.embedFont(cjkBytes, { subset: true })
    : await pdfDoc.embedFont(StandardFonts.Helvetica);

  const safeText = (txt: string) =>
    hasCjk ? txt : txt.replace(/[^\x20-\x7E]/g, "?");

  // Page 1: Official Cover & Sign-in Sheet
  let page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();
  let y = height - 48;

  const drawText = (txt: string, x: number, size = 11, color = rgb(0.08, 0.12, 0.18)) => {
    if (y < 56) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = height - 48;
    }
    page.drawText(safeText(txt), { x, y, size, font, color });
  };

  // Header Banner
  page.drawRectangle({ x: 36, y: height - 76, width: width - 72, height: 42, color: rgb(0.01, 0.41, 0.63) });
  page.drawText(safeText(`教研部會議紀錄與簽到單 — ${session.title}`), {
    x: 48,
    y: height - 60,
    size: 16,
    font,
    color: rgb(1, 1, 1),
  });
  y = height - 96;

  if (session.isConfidential) {
    drawText("【機密文件 CONFIDENTIAL — 限院內醫療品質改善討論使用】", 42, 11, rgb(0.75, 0.07, 0.23));
    y -= 18;
  }

  drawText(`日期時間：${session.date}  ${session.startTime} - ${session.endTime}    地點：${session.location}`, 42, 11);
  y -= 18;
  drawText(`主持醫師／講者：${session.hostName}    報告／照顧者：${session.presenterName || "-"}`, 42, 11);
  y -= 18;

  if (session.type === "JOURNAL_CLUB") {
    drawText(`期刊名稱：${session.journalTitle || "-"} (${session.journalDate || ""})`, 42, 11);
    y -= 18;
    drawText(`論文標題：${session.articleTitle || "-"}`, 42, 11);
    y -= 20;
  } else if (session.type === "GRAND_ROUND" || session.type === "HOSPITAL_LECTURE") {
    drawText(`演講主題：${session.lectureTopic || "-"}`, 42, 11);
    y -= 20;
  } else {
    drawText(
      `病歷號（去識別化）：${session.patientChartNo || "未填"}    床號：${session.patientBedNo || "未填"}`,
      42,
      11
    );
    y -= 18;
    drawText(`臨床診斷：${session.patientDiagnosis || "未填"}`, 42, 11);
    y -= 20;
  }

  // Divider
  page.drawLine({ start: { x: 36, y: y + 6 }, end: { x: width - 36, y: y + 6 }, thickness: 1, color: rgb(0.8, 0.85, 0.9) });
  y -= 14;

  // Sign-in Sections
  const drawSignSection = async (heading: string, roleFilter: (r: string) => boolean) => {
    drawText(heading, 42, 12, rgb(0.01, 0.41, 0.63));
    y -= 20;

    const deptMatch = (d: string) => session.department === "ALL" || d === session.department;
    const roster = staffList.filter((s) => s.active && roleFilter(s.role) && deptMatch(s.department));
    const attByStaff = new Map(session.attendances.filter((a) => a.staffId).map((a) => [a.staffId!, a]));
    const attByName = new Map(session.attendances.map((a) => [a.name, a]));

    const rows: { name: string; sub: string; sig?: string; signed?: boolean }[] = roster.map((m) => {
      const att = attByStaff.get(m.id) || attByName.get(m.name);
      return {
        name: m.name,
        sub: m.subspecialty || ROLE_LABELS[m.role],
        sig: att?.signatureData,
        signed: Boolean(att),
      };
    });

    // Include ad-hoc attendees
    for (const att of session.attendances) {
      if (roleFilter(att.role) && !rows.some((r) => r.name === att.name)) {
        rows.push({ name: att.name, sub: att.department || ROLE_LABELS[att.role], sig: att.signatureData, signed: true });
      }
    }

    for (let i = 0; i < rows.length; i += 2) {
      if (y < 76) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = height - 48;
      }
      const pair = [rows[i], rows[i + 1]];
      for (let col = 0; col < 2; col++) {
        const item = pair[col];
        if (!item) continue;
        const x = col === 0 ? 42 : 308;
        page.drawRectangle({
          x,
          y: y - 22,
          width: 248,
          height: 28,
          borderColor: rgb(0.8, 0.85, 0.9),
          borderWidth: 0.7,
        });
        page.drawText(safeText(`${item.name} (${item.sub})`), { x: x + 6, y: y - 12, size: 9.5, font });
        if (item.sig) {
          const buf = dataUrlToBuffer(item.sig);
          if (buf) {
            try {
              const img = await pdfDoc.embedPng(buf);
              page.drawImage(img, { x: x + 150, y: y - 20, width: 88, height: 24 });
            } catch {
              page.drawText(safeText("[已簽]"), { x: x + 190, y: y - 12, size: 9, font });
            }
          }
        } else if (item.signed) {
          page.drawText(safeText("[已簽到]"), { x: x + 188, y: y - 12, size: 9, font, color: rgb(0.05, 0.5, 0.3) });
        }
      }
      y -= 32;
    }
    y -= 10;
  };

  await drawSignSection("一、主治醫師簽名區", (r) => r === "CHIEF" || r === "VS");
  await drawSignSection("二、專科護理師與住院醫師簽名區", (r) => r === "NP" || r === "RESIDENT" || r === "GUEST");

  // Page 2: Discussion & Host Comment
  page = pdfDoc.addPage([595.28, 841.89]);
  y = height - 48;

  drawText(`三、學員討論內容 (Discussion) — 撰寫者：${session.discussionAuthorName || session.presenterName || "-"}`, 42, 13, rgb(0.01, 0.41, 0.63));
  y -= 22;
  for (const line of wrapText(session.discussionText || "（尚未繳交 Discussion）", 44)) {
    drawText(line, 42, 10.5);
    y -= 16;
  }

  if (session.caseSummaryText) {
    y -= 14;
    drawText("四、教研部病歷摘要備註", 42, 13, rgb(0.01, 0.41, 0.63));
    y -= 20;
    for (const line of wrapText(session.caseSummaryText, 44)) {
      drawText(line, 42, 10.5);
      y -= 16;
    }
  }

  if (session.type === "MM_CONFERENCE") {
    y -= 14;
    drawText("M&M 檢討與改善對策", 42, 13, rgb(0.75, 0.07, 0.23));
    y -= 20;
    for (const line of wrapText(`原因分析：${session.mmRootCause || "（未填）"}\n改善對策：${session.mmImprovement || "（未填）"}`, 44)) {
      drawText(line, 42, 10.5);
      y -= 16;
    }
  }

  y -= 16;
  drawText(`五、主持醫師講評與批改 (Comment) — 評核：${session.hostRating || "待批改"}`, 42, 13, rgb(0.05, 0.46, 0.43));
  y -= 20;
  for (const line of wrapText(session.hostComment || "（主持醫師尚未填寫 Comment）", 44)) {
    drawText(line, 42, 10.5);
    y -= 16;
  }

  if (session.hostSignatureData) {
    const buf = dataUrlToBuffer(session.hostSignatureData);
    if (buf) {
      try {
        if (y < 90) {
          page = pdfDoc.addPage([595.28, 841.89]);
          y = height - 48;
        }
        drawText("主持醫師核章：", 42, 11);
        const img = await pdfDoc.embedPng(buf);
        page.drawImage(img, { x: 130, y: y - 16, width: 120, height: 38 });
      } catch {
        // ignore invalid png
      }
    }
  }

  // Merge uploaded Case Summary PDF pages right into the final PDF!
  if (session.caseSummaryFileData) {
    const pdfBuf = dataUrlToBuffer(session.caseSummaryFileData);
    if (pdfBuf) {
      try {
        const attachedPdf = await PDFDocument.load(pdfBuf);
        const copiedPages = await pdfDoc.copyPages(attachedPdf, attachedPdf.getPageIndices());
        for (const p of copiedPages) {
          pdfDoc.addPage(p);
        }
      } catch {
        // Non-PDF attachment or corrupted PDF; ignore gracefully
      }
    }
  }

  return Buffer.from(await pdfDoc.save());
}
