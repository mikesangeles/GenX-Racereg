"use client";

import { Check, Copy, Download, QrCode } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { formatEventDate } from "@/lib/format";

interface EventQrCardProps {
  slug: string;
  title: string;
  eventDate: string;
  city: string;
  organizerName?: string;
  variant?: "light" | "dark";
  audience?: "organizer" | "runner";
  isVirtual?: boolean;
}

function getCanonicalEventUrl(slug: string): string {
  if (typeof window !== "undefined") {
    const { origin, hostname } = window.location;
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return `${origin}/r/${slug}`;
    }
    if (hostname.endsWith("genxrunning.com")) {
      return `${origin}/r/${slug}`;
    }
  }
  return `https://reg.genxrunning.com/r/${slug}`;
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  weight = "800",
  minSize = 22
): number {
  let px = startSize;
  while (px > minSize) {
    ctx.font = `${weight} ${px}px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return px;
    px -= 2;
  }
  return minSize;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function EventQrCard({
  slug,
  title,
  eventDate,
  city,
  organizerName,
  variant = "light",
  audience = "organizer",
  isVirtual = false
}: EventQrCardProps) {
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [buildingPoster, setBuildingPoster] = useState(false);

  const eventUrl = getCanonicalEventUrl(slug);
  const displayUrl = eventUrl.replace(/^https?:\/\//, "");

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(eventUrl, {
      width: 1024,
      margin: 2,
      errorCorrectionLevel: "H",
      color: {
        dark: "#04151E",
        light: "#FFFFFF"
      }
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl("");
      });
    return () => {
      active = false;
    };
  }, [eventUrl]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(eventUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleDownloadPosterCard = async () => {
    if (!qrDataUrl) return;
    setBuildingPoster(true);
    try {
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Could not load QR image."));
        img.src = qrDataUrl;
      });

      const W = 1080;
      const H = 1350;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#04151E");
      bg.addColorStop(0.55, "#0B3544");
      bg.addColorStop(1, "#04151E");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Accent top & bottom bars
      ctx.fillStyle = "#4AE3E8";
      ctx.fillRect(0, 0, W, 16);
      ctx.fillRect(0, H - 16, W, 16);

      ctx.textAlign = "center";

      // Pill badge
      ctx.fillStyle = "#4AE3E8";
      roundRect(ctx, W / 2 - 220, 74, 440, 64, 32);
      ctx.fill();
      ctx.fillStyle = "#04151E";
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = "middle";
      ctx.fillText("SCAN TO REGISTER", W / 2, 107);
      ctx.textBaseline = "alphabetic";

      // Event title
      ctx.fillStyle = "#FFFFFF";
      const titlePx = fitText(ctx, title, W - 120, 62, "800", 30);
      ctx.font = `800 ${titlePx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(title, W / 2, 232);

      // Date & city
      ctx.fillStyle = "#CBD5E1";
      ctx.font = '600 30px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${formatEventDate(eventDate)}  |  ${city}`, W / 2, 286);

      // White card holding crisp QR
      const cardSize = 680;
      const cardX = (W - cardSize) / 2;
      const cardY = 346;
      ctx.fillStyle = "#FFFFFF";
      roundRect(ctx, cardX, cardY, cardSize, cardSize, 40);
      ctx.fill();
      ctx.drawImage(qrImg, cardX + 44, cardY + 44, cardSize - 88, cardSize - 88);

      // Short URL
      ctx.fillStyle = "#4AE3E8";
      const urlPx = fitText(ctx, displayUrl, W - 120, 32, "700", 20);
      ctx.font = `700 ${urlPx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(displayUrl, W / 2, 1106);

      ctx.fillStyle = "#E2E8F0";
      ctx.font = '600 28px system-ui, -apple-system, sans-serif';
      ctx.fillText("Register online via GCash · Instant QR Race Pass", W / 2, 1166);

      ctx.fillStyle = "#94A3B8";
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        organizerName
          ? `Hosted by ${organizerName}  ·  GenX-Racereg`
          : "Powered by GenX-Racereg · GEN-X RUNNING",
        W / 2,
        1256
      );

      canvas.toBlob((blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${slug}-register-qr-card.png`;
        a.click();
        URL.revokeObjectURL(url);
      }, "image/png");
    } finally {
      setBuildingPoster(false);
    }
  };

  const isDark = variant === "dark";
  const isRunner = audience === "runner";

  return (
    <section
      className={
        isDark
          ? "rounded-xl bg-petroleum-900 border border-petroleum-700 p-4 flex flex-col sm:flex-row items-center gap-4"
          : "rounded-2xl bg-white border border-paper-200 p-5 flex flex-col sm:flex-row items-center gap-5"
      }
    >
      <div className="bg-white p-2.5 rounded-xl border border-paper-200 shadow-sm shrink-0">
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`Registration QR code for ${title}`}
            className="w-28 h-28 sm:w-32 sm:h-32 object-contain"
          />
        ) : (
          <div className="w-28 h-28 sm:w-32 sm:h-32 bg-paper-100 rounded-lg animate-pulse" />
        )}
      </div>

      <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
        <div className="flex items-center justify-center sm:justify-start gap-2">
          <QrCode
            className={`w-4 h-4 shrink-0 ${
              isDark ? "text-track-300" : "text-track-700"
            }`}
          />
          <h3
            className={`font-display font-bold text-base sm:text-lg ${
              isDark ? "text-white" : "text-slate-900"
            }`}
          >
            {isRunner ? "Share This Event" : "Event Registration QR Code"}
          </h3>
        </div>
        <p
          className={`text-xs ${
            isDark ? "text-slate-300" : "text-slate-600"
          }`}
        >
          {isRunner
            ? "Scan or share this QR code to invite friends and running buddies to register."
            : isVirtual
              ? "High-resolution (1024px) QR ready for event posters, social media, and online sharing."
              : "High-resolution (1024px) QR ready for event posters, tarpaulins, flyers, and booth displays."}
        </p>
        <p
          className={`font-mono text-[11px] truncate ${
            isDark ? "text-track-300" : "text-slate-500"
          }`}
        >
          {displayUrl}
        </p>

        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
          {!isRunner && qrDataUrl && (
            <a
              href={qrDataUrl}
              download={`${slug}-register-qr.png`}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors duration-150 ${
                isDark
                  ? "bg-track-400 hover:bg-track-300 text-abyss"
                  : "bg-abyss hover:bg-petroleum-900 text-white"
              }`}
            >
              <Download className="w-3.5 h-3.5" />
              Plain QR PNG
            </a>
          )}

          <button
            type="button"
            disabled={!qrDataUrl || buildingPoster}
            onClick={handleDownloadPosterCard}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors duration-150 disabled:opacity-50 ${
              isDark
                ? "bg-petroleum-800 hover:bg-petroleum-700 text-white border border-petroleum-600"
                : "bg-track-400 hover:bg-track-300 text-abyss"
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            {buildingPoster
              ? "Generating..."
              : isRunner
                ? "Save Share Card"
                : "Scan-to-Register Card"}
          </button>

          <button
            type="button"
            onClick={handleCopyLink}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors duration-150 ${
              isDark
                ? "bg-petroleum-800 hover:bg-petroleum-700 text-slate-200"
                : "bg-paper-100 hover:bg-paper-200 text-slate-800"
            }`}
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copied ? "Copied!" : "Copy Link"}
          </button>
        </div>
      </div>
    </section>
  );
}
