import { InpatientCandidate } from "@/types/mededu";

/**
 * Hospital HIS Integration Adapter Interface (大千綜合醫院 HIS 預留介面)
 * - Phase 1 (Cloud Trial): Uses manual CSV/Excel paste or anonymized mock data.
 * - Phase 2 (Hospital Intranet): Implement `HospitalHisApiAdapter` to fetch directly
 *   from internal HIS REST/HL7/FHIR endpoints or read-only DB views:
 *   1. fetchInpatientList() -> 住院名單（3日內 / 該科系）
 *   2. fetchAdmissionNote() -> 該個案之 HIS Admission Note
 *   3. fetchPhysicianSignatureUrl() -> 主治醫師於 HIS 之手繪電子簽名連結
 */
export interface HisIntegrationAdapter {
  mode: "CLOUD_TRIAL_MOCK" | "HOSPITAL_HIS_API";
  fetchInpatientList(params: {
    department: string;
    maxAdmitDays?: number;
  }): Promise<Omit<InpatientCandidate, "id" | "sessionId" | "selected">[]>;
  fetchAdmissionNote(params: {
    chartNo: string;
    diagnosis?: string;
    bedNo?: string;
  }): Promise<{ text: string; source: string }>;
}

export function parseInpatientText(
  rawText: string,
  defaultDept = "INTERNAL"
): Omit<InpatientCandidate, "id" | "sessionId" | "selected">[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: Omit<InpatientCandidate, "id" | "sessionId" | "selected">[] = [];

  for (const line of lines) {
    if (line.includes("病歷號") || line.toLowerCase().includes("chart")) continue;
    const cols = line.includes("\t") ? line.split("\t") : line.split(",");
    const [
      chartNo = "",
      bedNo = "",
      deptStr = "",
      attendingName = "",
      diagnosis = "",
      daysStr = "1",
      caregiverName = "",
    ] = cols.map((c) => c.trim());

    if (!chartNo && !bedNo) continue;

    let department = defaultDept;
    if (deptStr.includes("外") || deptStr.toUpperCase() === "SURGERY") {
      department = "SURGERY";
    } else if (deptStr.includes("內") || deptStr.toUpperCase() === "INTERNAL") {
      department = "INTERNAL";
    }

    const admitDays = Math.max(1, parseInt(daysStr, 10) || 1);

    results.push({
      chartNo: chartNo || `DEMO-${Math.floor(1000 + Math.random() * 9000)}`,
      bedNo: bedNo || "未填床號",
      department,
      attendingName: attendingName || "待指定",
      diagnosis: diagnosis || "待確認診斷",
      admitDays,
      caregiverName,
    });
  }

  return results;
}

export const cloudTrialHisAdapter: HisIntegrationAdapter = {
  mode: "CLOUD_TRIAL_MOCK",
  async fetchInpatientList({ department, maxAdmitDays }) {
    const sampleInternal: Omit<InpatientCandidate, "id" | "sessionId" | "selected">[] = [
      {
        chartNo: "DEMO-8801",
        bedNo: "7A-02",
        department: "INTERNAL",
        attendingName: "李明彰",
        diagnosis: "Community-acquired pneumonia with sepsis",
        admitDays: 1,
        caregiverName: "謝欣萍",
      },
      {
        chartNo: "DEMO-8805",
        bedNo: "7A-11",
        department: "INTERNAL",
        attendingName: "陳孟財",
        diagnosis: "Acute decompensated heart failure (HFrEF)",
        admitDays: 2,
        caregiverName: "鍾惠芳",
      },
      {
        chartNo: "DEMO-8812",
        bedNo: "7B-06",
        department: "INTERNAL",
        attendingName: "洪吉來",
        diagnosis: "Upper GI bleeding, peptic ulcer disease",
        admitDays: 3,
        caregiverName: "邱香君",
      },
      {
        chartNo: "DEMO-8790",
        bedNo: "7B-15",
        department: "INTERNAL",
        attendingName: "林智偉",
        diagnosis: "NSTEMI s/p PCI, AKI stage 2",
        admitDays: 5,
        caregiverName: "趙志峰",
      },
    ];

    const sampleSurgery: Omit<InpatientCandidate, "id" | "sessionId" | "selected">[] = [
      {
        chartNo: "DEMO-9102",
        bedNo: "8A-03",
        department: "SURGERY",
        attendingName: "馮啟彥",
        diagnosis: "Acute calculous cholecystitis s/p laparoscopic cholecystectomy",
        admitDays: 1,
        caregiverName: "賴秀鈴",
      },
      {
        chartNo: "DEMO-9108",
        bedNo: "8A-14",
        department: "SURGERY",
        attendingName: "劉信誠",
        diagnosis: "Perforated appendicitis with localized peritonitis",
        admitDays: 2,
        caregiverName: "劉欣怡",
      },
      {
        chartNo: "DEMO-9115",
        bedNo: "8B-08",
        department: "SURGERY",
        attendingName: "范姜治澐",
        diagnosis: "Right intertrochanteric fracture s/p ORIF",
        admitDays: 4,
        caregiverName: "吳安福",
      },
    ];

    const pool = department === "SURGERY" ? sampleSurgery : sampleInternal;
    return maxAdmitDays ? pool.filter((p) => p.admitDays <= maxAdmitDays) : pool;
  },

  async fetchAdmissionNote({ chartNo, diagnosis, bedNo }) {
    return {
      source: "HIS_MOCK_ADAPTER (院內部署後改接真實 HIS Admission Note API)",
      text: [
        `【Admission Note — 病歷號：${chartNo || "DEMO"} / 床號：${bedNo || "-"}】`,
        `1. Chief Complaint: 入院主訴摘要（去識別化範例）`,
        `2. Present Illness: 病人因「${diagnosis || "臨床診斷"}」由急診收治住院，生命徵象與理學檢查記錄於入院病歷。`,
        `3. Past History & Medication: HTN / DM under regular control; no known drug allergy.`,
        `4. Laboratory & Imaging Summary: CBC/DC, Biochemistry, CXR/CT 重點異常數值。`,
        `5. Assessment & Plan: 初步診斷「${diagnosis || "待確認"}」，已啟動標準臨床處置與照護計畫。`,
      ].join("\n"),
    };
  },
};
