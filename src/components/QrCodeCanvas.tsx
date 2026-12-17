"use client";

import { Download } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";

interface QrCodeCanvasProps {
  value: string;
  size?: number;
  downloadName?: string;
}

export function QrCodeCanvas({
  value,
  size = 220,
  downloadName
}: QrCodeCanvasProps) {
  const [dataUrl, setDataUrl] = useState<string>("");
  const [error, setError] = useState<string>("");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 2,
      color: {
        dark: "#04151E",
        light: "#FFFFFF"
      },
      errorCorrectionLevel: "M"
    })
      .then((url) => {
        if (active) {
          setDataUrl(url);
          setError("");
        }
      })
      .catch(() => {
        if (active) {
          setError("Could not generate QR code.");
        }
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 text-rose-700 text-sm">
        {error}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-2.5">
      <div
        className="bg-white p-3 rounded-xl border border-paper-200 shadow-sm flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt={`QR code for ${value}`}
            className="w-full h-full object-contain"
          />
        ) : (
          <div className="w-full h-full bg-paper-100 rounded-lg animate-pulse" />
        )}
      </div>

      {downloadName && dataUrl && (
        <a
          href={dataUrl}
          download={downloadName}
          className="no-print inline-flex items-center gap-1.5 text-sm font-medium text-track-700 hover:text-petroleum-900 transition-colors duration-150"
        >
          <Download className="w-4 h-4" />
          Save QR image
        </a>
      )}
    </div>
  );
}
