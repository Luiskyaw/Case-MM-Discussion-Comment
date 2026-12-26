# 教研部課程「自動排課」與「作業生成及繳交」系統

醫院教學研究部專用全端系統，將現行紙本排課、簽到單與作業批改全面電子化，涵蓋 7 大教學會議，支援 **雲端快速試用（GitHub + Vercel + Supabase）** 與 **院內機房 Docker 離線部署（串接 HIS / 院內 AI）**。

## 涵蓋 7 大會議與自動排課規則
1. **大內科晨會**：每週一次，由內科主任主持，前一日匯入 3 日內住院名單、當天選案。
2. **大外科晨會**：每週一次，由外科主任主持，前一日匯入 3 日內住院名單、當天選案。
3. **內外科個案討論會**：每週一次，**自動排除科主任**，由該科主治醫師輪流主持。
4. **內外科雜誌研讀會**：每週一次，主治醫師輪流主持並挑選近半年～一年期刊、指派專師報告。
5. **死亡併發症討論會 (M&M)**：含事件分類（死亡/併發症）、原因分析、改善對策與機密標記。
6. **Grand Round Meeting**：教研部指定日期與演講者。
7. **全院演講**：教研部指定日期與演講者，開放全院跨科電子簽到。

## 本機快速啟動（免設定資料庫即可試用）
```bash
npm install
npm run dev
```
開啟瀏覽器前往 `http://localhost:3000`：
- 預設教研部管理員帳號：`admin`
- 預設密碼：`mededu2026`

## 第一階段：部署至 GitHub + Vercel + Supabase
1. 將本專案推送至 GitHub。
2. 於 [Supabase](https://supabase.com/) 建立免費 PostgreSQL 專案，取得 `DATABASE_URL` 與 `DIRECT_URL`。
3. 於 [Vercel](https://vercel.com/) 匯入 GitHub Repo，填入 `.env.example` 內環境變數。
4. 執行 `npx prisma db push` 建立資料表即可上線試用。
   > **提醒**：若要在 Vercel Linux 環境讓下載的 PDF 支援完整繁體中文，可將開源字型 `NotoSansTC-Regular.ttf` 放入 `public/fonts/NotoSansTC-Regular.ttf`；本機 Windows 則會自動偵測系統字型，亦可使用每場會議內建的「A4 列印簽到單」另存 PDF。

## 第二階段：部署至醫院院內機房（Docker + HIS / AI）
```bash
docker compose up -d --build
```
- **HIS 串接介面**：`src/lib/integrations/his-adapter.ts`
- **院內 AI 串接介面**：`src/lib/integrations/ai-adapter.ts`
