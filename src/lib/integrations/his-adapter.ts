import { Department, InpatientCandidate } from "@/types/mededu";

/**
 * Hospital HIS Integration Adapter Interface
 * - Phase 1 (Cloud Trial): Uses manual CSV/Excel paste or anonymized mock data.
 * - Phase 2 (Hospital Intranet): Implement `HospitalHisApiAdapter` to fetch directly
 *   from internal HIS REST/HL7/FHIR endpoints or read-only DB views.
 */
export interface HisIntegrationAdapter {
  mode: "CLOUD_TRIAL_MOCK" | "HOSPITAL_HIS_API";
  fetchInpatientList(params: {
    department: Exclude<Department, "ALL">;
    maxAdmitDays?: number;
  }): Promise<Omit<InpatientCandidate, "id" | "sessionId" | "selected">[]>;
}

/**
 * Parse tab-separated or comma-separated lines pasted from HIS/Excel
 * Expected columns: 病歷號, 床號, 科別(內科/外科), 主治醫師, 診斷, 住院天數, 照顧專師
 */
export function parseInpatientText(
  rawText: string,
  defaultDept: Exclude<Department, "ALL"> = "INTERNAL"
): Omit<InpatientCandidate, "id" | "sessionId" | "selected">[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: Omit<InpatientCandidate, "id" | "sessionId" | "selected">[] = [];

  for (const line of lines) {
    // Skip header rows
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

    let department: Exclude<Department, "ALL"> = defaultDept;
    if (deptStr.includes("外") || deptStr.toUpperCase() === "SURGERY") {
      department = "SURGERY";
    } else if (deptStr.includes("內") || deptStr.toUpperCase() === "INTERNAL") {
      department = "INTERNAL";
    }

    const admitDays = Math.max(1, parseInt(daysStr, 10) || 1);

    results.push({
      chartNo: chartNo || `TEST-${Math.floor(1000 + Math.random() * 9000)}`,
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
        attendingName: "林志明",
        diagnosis: "Community-acquired pneumonia with sepsis",
        admitDays: 1,
        caregiverName: "張雅婷 NP",
      },
      {
        chartNo: "DEMO-8805",
        bedNo: "7A-11",
        department: "INTERNAL",
        attendingName: "陳建宏",
        diagnosis: "Acute decompensated heart failure (HFrEF)",
        admitDays: 2,
        caregiverName: "李佳穎 NP",
      },
      {
        chartNo: "DEMO-8812",
        bedNo: "7B-06",
        department: "INTERNAL",
        attendingName: "王淑芬",
        diagnosis: "Upper GI bleeding, peptic ulcer disease",
        admitDays: 3,
        caregiverName: "吳承翰 R2",
      },
      {
        chartNo: "DEMO-8790",
        bedNo: "7B-15",
        department: "INTERNAL",
        attendingName: "黃國強",
        diagnosis: "Diabetic ketoacidosis (DKA) with AKI",
        admitDays: 5,
        caregiverName: "張雅婷 NP",
      },
    ];

    const sampleSurgery: Omit<InpatientCandidate, "id" | "sessionId" | "selected">[] = [
      {
        chartNo: "DEMO-9102",
        bedNo: "8A-03",
        department: "SURGERY",
        attendingName: "許家豪",
        diagnosis: "Acute calculous cholecystitis s/p laparoscopic cholecystectomy",
        admitDays: 1,
        caregiverName: "周佩珊 NP",
      },
      {
        chartNo: "DEMO-9108",
        bedNo: "8A-14",
        department: "SURGERY",
        attendingName: "蔡明哲",
        diagnosis: "Perforated appendicitis with localized peritonitis",
        admitDays: 2,
        caregiverName: "鄭宇軒 R3",
      },
      {
        chartNo: "DEMO-9115",
        bedNo: "8B-08",
        department: "SURGERY",
        attendingName: "謝文彬",
        diagnosis: "Colon cancer with partial bowel obstruction",
        admitDays: 4,
        caregiverName: "周佩珊 NP",
      },
    ];

    const pool = department === "SURGERY" ? sampleSurgery : sampleInternal;
    return maxAdmitDays ? pool.filter((p) => p.admitDays <= maxAdmitDays) : pool;
  },
};
