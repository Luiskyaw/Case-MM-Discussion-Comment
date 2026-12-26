import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "教研部課程自動排課與作業系統 | MedEdu Scheduler",
  description: "醫院教學研究部 7 大會議自動排課、電子簽到、作業繳交批改與多格式匯出系統",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
