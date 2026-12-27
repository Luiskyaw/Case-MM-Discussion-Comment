import Link from "next/link";

export default function LegacyWorkRedirectNotice() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h1 className="text-lg font-bold text-slate-900">作業與批改連結已獨立分流</h1>
        <p className="mt-2 text-sm text-slate-600">
          為確保老師與學員權限完全隔離，請向大千綜合醫院教研部索取您專屬的「學員作業連結」、「主治醫師批改連結」或「科部主任複簽連結」。
        </p>
        <Link
          href="/"
          className="mt-4 inline-block rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white"
        >
          返回教研部控制台
        </Link>
      </div>
    </div>
  );
}
