/**
 * Hospital Internal AI System Adapter Interface
 * - Phase 1 (Cloud Trial): Provides structured medical discussion templates locally (no external patient data sent).
 * - Phase 2 (Hospital Intranet): Connects to hospital on-premise LLM / AI server to assist
 *   with case summarization, literature key-points, and M&M root-cause structuring.
 */
export interface HospitalAiAdapter {
  mode: "LOCAL_TEMPLATE" | "HOSPITAL_INTERNAL_LLM";
  generateDiscussionTemplate(params: {
    meetingType: string;
    diagnosis?: string;
    journalTitle?: string;
  }): string;
}

export const hospitalAiAdapter: HospitalAiAdapter = {
  mode: "LOCAL_TEMPLATE",
  generateDiscussionTemplate({ meetingType, diagnosis, journalTitle }) {
    if (meetingType === "JOURNAL_CLUB") {
      return [
        `【期刊背景與研究目的】`,
        `期刊／論文：${journalTitle || "（請填入期刊與論文名稱）"}`,
        `研究問題（PICO）：`,
        ``,
        `【研究方法與主要結果】`,
        `- 研究設計與收案條件：`,
        `- 主要結局指標（Primary Outcome）：`,
        ``,
        `【臨床應用與限制討論】`,
        `- 對本院臨床照護之啟發：`,
        `- 研究限制與可能偏誤：`,
      ].join("\n");
    }

    if (meetingType === "MM_CONFERENCE") {
      return [
        `【個案摘要與臨床經過】`,
        `診斷：${diagnosis || "（請填入診斷）"}`,
        `事件時間軸：`,
        ``,
        `【文獻回顧與併發症機轉】`,
        `- 發生率與危險因子：`,
        ``,
        `【系統面與臨床面檢討】`,
        `- 可改善之關鍵決策點：`,
      ].join("\n");
    }

    return [
      `【個案背景與臨床表現】`,
      `主要診斷：${diagnosis || "（請填入主要診斷）"}`,
      `- 主訴與現病史摘要：`,
      `- 關鍵檢查與影像異常：`,
      ``,
      `【鑑別診斷與治療決策討論】`,
      `- 鑑別診斷重點：`,
      `- 現行指引（Guideline）建議與本案處置比較：`,
      ``,
      `【照護重點與學習心得】`,
      `- 後續追蹤計畫與注意事項：`,
    ].join("\n");
  },
};
