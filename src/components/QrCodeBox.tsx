"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Check, Copy, ExternalLink } from "lucide-react";

interface QrCodeBoxProps {
  path: string;
  title: string;
  subtitle?: string;
}

export default function QrCodeBox({ path, title, subtitle }: QrCodeBoxProps) {
  const [fullUrl, setFullUrl] = useState(path);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const url = `${window.location.origin}${path}`;
    setFullUrl(url);
    QRCode.toDataURL(url, { width: 180, margin: 1 })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [path]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-4 text-center shadow-sm">
      <div className="text-sm font-semibold text-slate-800">{title}</div>
      {subtitle && <div className="mt-0.5 text-xs text-slate-500">{subtitle}</div>}
      <div className="my-3 flex h-[156px] w-[156px] items-center justify-center rounded-lg border border-slate-100 bg-slate-50">
        {qrDataUrl ? (
          <img src={qrDataUrl} alt={title} className="h-[148px] w-[148px]" />
        ) : (
          <span className="text-xs text-slate-400">產生 QR 中...</span>
        )}
      </div>
      <div className="flex w-full items-center gap-1.5">
        <button
          type="button"
          onClick={copyLink}
          className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "已複製連結" : "複製連結"}
        </button>
        <a
          href={path}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center justify-center rounded-lg bg-sky-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-sky-700"
          title="開啟頁面"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </div>
  );
}
