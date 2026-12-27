import type { Metadata } from "next";
import "./globals.css";
import { SYSTEM_TITLE } from "@/types/mededu";

export const metadata: Metadata = {
  title: SYSTEM_TITLE,
  description: "大千綜合醫院教學研究部 18 類課程自動排課、防代簽電子簽到、紅字批改與科部主任複簽系統",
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
