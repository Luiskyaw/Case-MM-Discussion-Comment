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
  getMeetingConfig,
  HOSPITAL_NAME,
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
  const cfg = getMeetingConfig(s.type);
  if (cfg.workflowModel === "JOURNAL") {
    return [s.journalTitle, s.articleTitle].filter(Boolean).join(" - ") || "（待選定期刊）";
  }
  if (cfg.workflowModel === "LECTURE") {
    return s.lectureTopic || "（待確認講題）";
  }
  const parts = [];
  if (s.patientChartNo) parts.push(`病歷號:${s.patientChartNo}`);
  if (s.patientBedNo) parts.push(`床號:${s.patientBedNo}`);
  if (s.patientDiagnosis) parts.push(s.patientDiagnosis);
  return parts.join(" | ") || "（待選案）";
}

function filterSessionRoster(session: MeetingSession, staffList: StaffMember[]): StaffMember[] {
  return staffList.filter((s) => {
    if (!s.active) return false;
    if (session.customSignInIds && session.customSignInIds.length > 0) {
      return session.customSignInIds.includes(s.id);
    }
    return session.department === "ALL" || s.department === session.department;
  });
}

// ==================== 1. EXCEL (.xlsx) ====================
export async function exportToExcel(
  sessions: MeetingSession[],
  staffList: StaffMember[]
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = HOSPITAL_NAME;
  wb.created = new Date();

  const ws1 = wb.addWorksheet("排課與簽核總表");
  ws1.columns = [
    { header: "日期", key: "date", width: 13 },
    { header: "時段", key: "time", width: 14 },
    { header: "會議類別", key: "type", width: 24 },
    { header: "科別", key: "dept", width: 12 },
    { header: "會議名稱", key: "title", width: 24 },
    { header: "地點", key: "location", width: 16 },
    { header: "主持醫師/講者", key: "host", width: 16 },
    { header: "報告/照顧者", key: "presenter", width: 15 },
    { header: "個案/期刊/講題摘要", key: "topic", width: 38 },
    { header: "狀態", key: "status", width: 16 },
    { header: "簽到人數", key: "attCount", width: 11 },
    { header: "評核", key: "rating", width: 10 },
    { header: "科部主任複簽", key: "chief", width: 16 },
  ];

  ws1.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws1.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0369A1" } };

  for (const s of sessions) {
    ws1.addRow({
      date: s.date,
      time: `${s.startTime}-${s.endTime}`,
      type: getMeetingConfig(s.type).label,
      dept: DEPARTMENT_LABELS[s.department] || s.department,
      title: s.title,
      location: s.location,
      host: s.hostName,
      presenter: s.presenterName || "-",
      topic: getTopicSummary(s),
      status: STATUS_LABELS[s.status]?.label || s.status,
      attCount: s.attendances.length,
      rating: s.hostRating || "-",
      chief: s.chiefReviewerName || "-",
    });
  }

  const ws2 = wb.addWorksheet("人員主持與出席統計");
  ws2.columns = [
    { header: "員編", key: "empId", width: 10 },
    { header: "姓名", key: "name", width: 14 },
    { header: "職級", key: "role", width: 16 },
    { header: "科系", key: "dept", width: 12 },
    { header: "科別/職稱", key: "sub", width: 16 },
    { header: "主持次數", key: "hosted", width: 12 },
    { header: "報告次數", key: "presented", width: 12 },
    { header: "簽到次數", key: "attended", width: 12 },
  ];
  ws2.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws2.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };

  for (const st of staffList) {
    ws2.addRow({
      empId: st.employeeId,
      name: st.name,
      role: ROLE_LABELS[st.role],
      dept: DEPARTMENT_LABELS[st.department],
      sub: st.subspecialty,
      hosted: sessions.filter((s) => s.hostId === st.id || s.hostName === st.name).length,
      presented: sessions.filter((s) => s.presenterId === st.id || s.presenterName === st.name).length,
      attended: sessions.filter((s) => s.attendances.some((a) => a.staffId === st.id || a.name === st.name)).length,
    });
  }

  const ws3 = wb.addWorksheet("電子簽到明細");
  ws3.columns = [
    { header: "日期", key: "date", width: 13 },
    { header: "會議名稱", key: "title", width: 24 },
    { header: "簽到人", key: "name", width: 14 },
    { header: "身分別", key: "role", width: 16 },
    { header: "科別", key: "dept", width: 12 },
    { header: "簽到方式", key: "method", width: 16 },
    { header: "簽到時間", key: "signedAt", width: 22 },
    { header: "備註", key: "note", width: 22 },
  ];
  ws3.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  ws3.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4338CA" } };

  for (const s of sessions) {
    for (const a of s.attendances) {
      ws3.addRow({
        date: s.date,
        title: s.title,
        name: a.name,
        role: ROLE_LABELS[a.role] || a.role,
        dept: DEPARTMENT_LABELS[a.department as keyof typeof DEPARTMENT_LABELS] || a.department,
        method:
          a.method === "QR"
            ? "QR現場簽到"
            : a.method === "KIOSK"
            ? "平板傳閱"
            : a.method === "AUTO_VS"
            ? "課後一鍵補簽VS"
            : "管理員補登",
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
            new ImageRun({ data: buf, transformation: { width: 110, height: 36 }, type: "png" }),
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
  const cfg = getMeetingConfig(session.type);
  const roster = filterSessionRoster(session, staffList);
  const attByStaffId = new Map(session.attendances.filter((a) => a.staffId).map((a) => [a.staffId!, a]));
  const attByName = new Map(session.attendances.map((a) => [a.name, a]));

  const deptDoctors = roster.filter((st) => st.role === "VP" || st.role === "CHIEF" || st.role === "VS");
  const deptLearners = roster.filter(
    (st) => st.role === "NP" || st.role === "RESIDENT" || st.role === "NURSE" || st.role === "MA"
  );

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
        cell(cfg.workflowModel === "LECTURE" ? "演講者" : "主持醫師", true, "E0F2FE"),
        cell(session.hostName || "未指定"),
        cell(cfg.workflowModel === "LECTURE" ? "講師單位" : "報告/照顧者", true, "E0F2FE"),
        cell(cfg.workflowModel === "LECTURE" ? session.speakerAffiliation || "-" : session.presenterName || "-"),
      ],
    }),
  ];

  if (cfg.workflowModel === "JOURNAL") {
    infoRows.push(
      new TableRow({
        children: [
          cell("期刊名稱", true, "FEF3C7"),
          cell(`${session.journalTitle || "-"} (${session.journalDate || ""})`),
          cell("論文標題", true, "FEF3C7"),
          cell(session.articleTitle || "-"),
        ],
      })
    );
  } else if (cfg.workflowModel === "LECTURE") {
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

  const buildSignTable = (title: string, members: StaffMember[]) => {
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
    for (const m of members) {
      const att = attByStaffId.get(m.id) || attByName.get(m.name);
      rows.push(
        new TableRow({
          children: [
            cell(m.name),
            cell(`${ROLE_LABELS[m.role]} / ${m.subspecialty || DEPARTMENT_LABELS[m.department]}`),
            att ? signatureCell(att.signatureData, "✓ 電子簽到") : cell(""),
            cell(att ? new Date(att.signedAt).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit" }) : ""),
          ],
        })
      );
    }
    return [
      new Paragraph({ text: title, heading: HeadingLevel.HEADING_3, spacing: { before: 220, after: 80 } }),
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

  const finalDiscussion = session.teacherRevisedText || session.discussionText || "（尚未繳交 Discussion）";

  const children: any[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `${HOSPITAL_NAME} 教學會議紀錄與簽到單 — ${session.title}`,
          bold: true,
          size: 30,
          font: "Microsoft JhengHei",
        }),
      ],
      spacing: { after: 120 },
    }),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: infoRows }),
    ...buildSignTable("一、主治醫師簽名區", deptDoctors),
    ...buildSignTable("二、專科護理師、臨床護理師與學員簽名區", deptLearners),
  ];

  if (session.admissionNoteText) {
    children.push(
      new Paragraph({ text: "三、HIS 個案 Admission Note", heading: HeadingLevel.HEADING_2, spacing: { before: 260, after: 80 } }),
      ...session.admissionNoteText.split("\n").map((l) => new Paragraph({ children: [new TextRun({ text: l, size: 21 })] }))
    );
  }

  children.push(
    new Paragraph({
      text: `四、學員討論內容 (Discussion) — 撰寫者：${session.discussionAuthorName || "-"}`,
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 80 },
    }),
    ...finalDiscussion.split("\n").map((l) => new Paragraph({ children: [new TextRun({ text: l, size: 22 })] }))
  );

  const studentSigBuf = dataUrlToBuffer(session.studentSignatureData);
  if (studentSigBuf) {
    children.push(
      new Paragraph({
        spacing: { before: 120 },
        children: [
          new TextRun({ text: "學員簽名：", bold: true, size: 22 }),
          new ImageRun({ data: studentSigBuf, transformation: { width: 120, height: 40 }, type: "png" }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      text: `五、主治醫師講評 (Comment) — 評核：${session.hostRating || "待批改"}`,
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 80 },
    }),
    new Paragraph({ children: [new TextRun({ text: session.hostComment || "（尚未填寫 Comment）", size: 22 })] })
  );

  const hostSigBuf = dataUrlToBuffer(session.hostSignatureData);
  if (hostSigBuf) {
    children.push(
      new Paragraph({
        spacing: { before: 100 },
        children: [
          new TextRun({ text: `主治醫師核章（${session.hostName}）：`, bold: true, size: 22 }),
          new ImageRun({ data: hostSigBuf, transformation: { width: 120, height: 40 }, type: "png" }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      text: `六、科部主任複簽（${session.chiefReviewerName || "待複簽"}）`,
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 260, after: 80 },
    }),
    new Paragraph({ children: [new TextRun({ text: session.chiefComment || "（待科部主任複簽）", size: 22 })] })
  );

  const chiefSigBuf = dataUrlToBuffer(session.chiefSignatureData);
  if (chiefSigBuf) {
    children.push(
      new Paragraph({
        spacing: { before: 100 },
        children: [
          new TextRun({ text: "科部主任核章：", bold: true, size: 22 }),
          new ImageRun({ data: chiefSigBuf, transformation: { width: 120, height: 40 }, type: "png" }),
        ],
      })
    );
  }

  const doc = new Document({ sections: [{ children }] });
  return Buffer.from(await Packer.toBuffer(doc));
}

// ==================== 3. POWERPOINT (.pptx) ====================
export async function exportSessionToPptx(session: MeetingSession): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.author = HOSPITAL_NAME;
  pptx.title = session.title;

  const cfg = getMeetingConfig(session.type);
  const accent = cfg.badgeHex.replace("#", "");

  const s1 = pptx.addSlide();
  s1.background = { color: "F8FAFC" };
  s1.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 1.4, fill: { color: accent } });
  s1.addText(`${HOSPITAL_NAME} 教學會議簡報`, {
    x: 0.6, y: 0.35, w: 12, h: 0.6, fontSize: 22, bold: true, color: "FFFFFF",
  });
  s1.addText(session.title, {
    x: 0.6, y: 2.0, w: 12, h: 1.0, fontSize: 34, bold: true, color: "0F172A",
  });
  s1.addText(
    [
      `日期時間：${session.date}  ${session.startTime} - ${session.endTime}`,
      `會議地點：${session.location}`,
      `主持醫師／講者：${session.hostName}`,
      session.presenterName ? `報告／專師：${session.presenterName}` : "",
      `簽到人數：${session.attendances.length} 人`,
    ].filter(Boolean).join("\n"),
    { x: 0.6, y: 3.5, w: 11.5, h: 2.8, fontSize: 18, color: "334155", lineSpacingMultiple: 1.4 }
  );

  const s2 = pptx.addSlide();
  s2.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: accent } });
  s2.addText("個案／主題與 Admission Note", {
    x: 0.5, y: 0.2, w: 12, h: 0.5, fontSize: 22, bold: true, color: "FFFFFF",
  });
  s2.addText(
    [getTopicSummary(session), session.admissionNoteText ? `\n${session.admissionNoteText}` : ""].join("\n"),
    { x: 0.6, y: 1.25, w: 12.1, h: 5.7, fontSize: 15, color: "1E293B", valign: "top" }
  );

  const s3 = pptx.addSlide();
  s3.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: accent } });
  s3.addText(`Discussion 討論（撰寫：${session.discussionAuthorName || "-"}）`, {
    x: 0.5, y: 0.2, w: 12, h: 0.5, fontSize: 20, bold: true, color: "FFFFFF",
  });
  s3.addText(session.teacherRevisedText || session.discussionText || "（尚未繳交）", {
    x: 0.6, y: 1.25, w: 12.1, h: 5.7, fontSize: 15, color: "1E293B", valign: "top",
  });

  const s4 = pptx.addSlide();
  s4.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.33, h: 0.9, fill: { color: "0F766E" } });
  s4.addText("主治醫師講評 (Comment) 與科部主任複簽", {
    x: 0.5, y: 0.2, w: 12, h: 0.5, fontSize: 20, bold: true, color: "FFFFFF",
  });
  s4.addText(
    `主治醫師：${session.hostName}（評核：${session.hostRating || "待批改"}）\n${session.hostComment || "（未填）"}\n\n科部主任複簽：${session.chiefReviewerName || "待複簽"}\n${session.chiefComment || ""}`,
    { x: 0.6, y: 1.3, w: 12, h: 5.5, fontSize: 17, color: "1E293B", valign: "top" }
  );

  const out = await pptx.write({ outputType: "nodebuffer" });
  return Buffer.from(out as Uint8Array);
}

// ==================== 4. PDF (.pdf) ====================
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

function wrapText(text: string, maxChars = 42): string[] {
  const lines: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    if (raw.length <= maxChars) lines.push(raw);
    else {
      for (let i = 0; i < raw.length; i += maxChars) lines.push(raw.slice(i, i + maxChars));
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

  const safeText = (txt: string) => (hasCjk ? txt : txt.replace(/[^\x20-\x7E]/g, "?"));

  let page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  let y = height - 48;

  const drawText = (txt: string, x: number, size = 11, color = rgb(0.08, 0.12, 0.18)) => {
    if (y < 56) {
      page = pdfDoc.addPage([595.28, 841.89]);
      y = height - 48;
    }
    page.drawText(safeText(txt), { x, y, size, font, color });
  };

  page.drawRectangle({ x: 36, y: height - 76, width: width - 72, height: 42, color: rgb(0.01, 0.41, 0.63) });
  page.drawText(safeText(`${HOSPITAL_NAME} — ${session.title}`), {
    x: 48, y: height - 60, size: 15, font, color: rgb(1, 1, 1),
  });
  y = height - 96;

  drawText(`日期時間：${session.date}  ${session.startTime} - ${session.endTime}    地點：${session.location}`, 42, 11);
  y -= 18;
  drawText(`主持醫師／講者：${session.hostName}    報告／專師：${session.presenterName || "-"}`, 42, 11);
  y -= 18;
  drawText(`主題／個案：${getTopicSummary(session)}`, 42, 11);
  y -= 24;

  const roster = filterSessionRoster(session, staffList);
  const attByStaff = new Map(session.attendances.filter((a) => a.staffId).map((a) => [a.staffId!, a]));
  const attByName = new Map(session.attendances.map((a) => [a.name, a]));

  const drawSignSection = async (heading: string, members: StaffMember[]) => {
    drawText(heading, 42, 12, rgb(0.01, 0.41, 0.63));
    y -= 20;
    for (let i = 0; i < members.length; i += 2) {
      if (y < 76) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = height - 48;
      }
      for (let col = 0; col < 2; col++) {
        const m = members[i + col];
        if (!m) continue;
        const att = attByStaff.get(m.id) || attByName.get(m.name);
        const x = col === 0 ? 42 : 308;
        page.drawRectangle({ x, y: y - 22, width: 248, height: 28, borderColor: rgb(0.8, 0.85, 0.9), borderWidth: 0.7 });
        page.drawText(safeText(`${m.name} (${m.subspecialty || ROLE_LABELS[m.role]})`), { x: x + 6, y: y - 12, size: 9, font });
        if (att?.signatureData) {
          const buf = dataUrlToBuffer(att.signatureData);
          if (buf) {
            try {
              const img = await pdfDoc.embedPng(buf);
              page.drawImage(img, { x: x + 150, y: y - 20, width: 88, height: 24 });
            } catch {
              page.drawText(safeText("[電子簽到]"), { x: x + 185, y: y - 12, size: 9, font });
            }
          }
        } else if (att) {
          page.drawText(safeText("[電子簽章✓]"), { x: x + 178, y: y - 12, size: 9, font, color: rgb(0.05, 0.5, 0.3) });
        }
      }
      y -= 32;
    }
    y -= 10;
  };

  await drawSignSection("一、主治醫師簽名區", roster.filter((s) => s.role === "VP" || s.role === "CHIEF" || s.role === "VS"));
  await drawSignSection("二、專師與學員簽名區", roster.filter((s) => s.role !== "VP" && s.role !== "CHIEF" && s.role !== "VS"));

  page = pdfDoc.addPage([595.28, 841.89]);
  y = height - 48;

  if (session.admissionNoteText) {
    drawText("三、HIS 個案 Admission Note", 42, 12, rgb(0.01, 0.41, 0.63));
    y -= 18;
    for (const line of wrapText(session.admissionNoteText, 44)) {
      drawText(line, 42, 10);
      y -= 15;
    }
    y -= 12;
  }

  drawText(`四、學員討論內容 (Discussion) — ${session.discussionAuthorName || "-"}`, 42, 12, rgb(0.01, 0.41, 0.63));
  y -= 18;
  for (const line of wrapText(session.teacherRevisedText || session.discussionText || "（未繳交）", 44)) {
    drawText(line, 42, 10);
    y -= 15;
  }
  y -= 12;

  drawText(`五、主治醫師講評 (Comment) — 評核：${session.hostRating || "待批改"}`, 42, 12, rgb(0.05, 0.46, 0.43));
  y -= 18;
  for (const line of wrapText(session.hostComment || "（尚未批改）", 44)) {
    drawText(line, 42, 10);
    y -= 15;
  }
  y -= 14;

  drawText(`六、科部主任複簽（${session.chiefReviewerName || "待複簽"}）：${session.chiefComment || ""}`, 42, 12, rgb(0.76, 0.25, 0.05));

  if (session.caseSummaryFileData) {
    const pdfBuf = dataUrlToBuffer(session.caseSummaryFileData);
    if (pdfBuf) {
      try {
        const attachedPdf = await PDFDocument.load(pdfBuf);
        const copiedPages = await pdfDoc.copyPages(attachedPdf, attachedPdf.getPageIndices());
        for (const p of copiedPages) pdfDoc.addPage(p);
      } catch {
        // ignore
      }
    }
  }

  return Buffer.from(await pdfDoc.save());
}
