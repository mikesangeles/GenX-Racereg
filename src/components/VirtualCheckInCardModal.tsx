"use client";

import { Camera, Download, Share2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  drawBadgeCornerStrip,
  preloadEarnedBadgeImages,
  type LoadedBadge
} from "@/lib/canvas-badges";
import {
  canvasToPngBlob,
  isMobileOrTabletBrowser,
  shareImageBlob,
  triggerBlobDownload
} from "@/lib/download-canvas";
import { CanvasExportModal, type CanvasExportItem } from "./CanvasExportModal";
import type { RacePassRecord, VirtualRunLogRecord } from "@/lib/types";
import {
  formatPace,
  formatPublicRunnerName,
  formatSecondsToHms,
  type TrophyBadge
} from "@/lib/virtual";

interface VirtualCheckInCardModalProps {
  open: boolean;
  onClose: () => void;
  mode: "checkin" | "finisher";
  pass: RacePassRecord;
  verifiedKm: number;
  targetKm: number;
  runLog?: VirtualRunLogRecord | null;
  totalElapsedSeconds?: number;
  earnedBadges?: TrophyBadge[];
}

function drawCoverPhoto(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = width / height;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startPx: number,
  minPx: number,
  weight = "800"
): number {
  let px = startPx;
  while (px > minPx) {
    ctx.font = `${weight} ${px}px system-ui, -apple-system, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) return px;
    px -= 2;
  }
  return minPx;
}

export function VirtualCheckInCardModal({
  open,
  onClose,
  mode,
  pass,
  verifiedKm,
  targetKm,
  runLog,
  totalElapsedSeconds = 0,
  earnedBadges = []
}: VirtualCheckInCardModalProps) {
  const [format, setFormat] = useState<"story" | "square">("story");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoEl, setPhotoEl] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [exportItem, setExportItem] = useState<CanvasExportItem | null>(null);
  const [loadedBadges, setLoadedBadges] = useState<LoadedBadge[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || earnedBadges.length === 0) {
      setLoadedBadges([]);
      return;
    }
    let cancelled = false;
    preloadEarnedBadgeImages(earnedBadges).then((items) => {
      if (!cancelled) setLoadedBadges(items);
    });
    return () => {
      cancelled = true;
    };
  }, [open, earnedBadges]);

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const handleSelectPhoto = (file?: File | null) => {
    if (!file) return;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    const nextUrl = URL.createObjectURL(file);
    setPhotoUrl(nextUrl);
    const img = new Image();
    img.onload = () => setPhotoEl(img);
    img.src = nextUrl;
  };

  const displayName =
    pass.display_nickname?.trim() ||
    formatPublicRunnerName(
      pass.full_name,
      pass.display_nickname,
      pass.leaderboard_visibility
    );

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const W = 1080;
    const H = format === "story" ? 1920 : 1080;
    const isStory = format === "story";
    canvas.width = W;
    canvas.height = H;

    // Background: local photo OR dark-teal athletic gradient
    if (photoEl) {
      drawCoverPhoto(ctx, photoEl, W, H);
      const overlay = ctx.createLinearGradient(0, 0, 0, H);
      overlay.addColorStop(0, "rgba(4, 21, 30, 0.72)");
      overlay.addColorStop(0.45, "rgba(4, 21, 30, 0.28)");
      overlay.addColorStop(0.75, "rgba(4, 21, 30, 0.80)");
      overlay.addColorStop(1, "rgba(4, 21, 30, 0.96)");
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, W, H);
    } else {
      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#04151E");
      grad.addColorStop(0.5, "#0B2F3D");
      grad.addColorStop(1, "#04151E");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      // Subtle aqua-cyan glow orbs
      const glow = ctx.createRadialGradient(W * 0.82, H * 0.18, 20, W * 0.82, H * 0.18, 420);
      glow.addColorStop(0, "rgba(74, 227, 232, 0.22)");
      glow.addColorStop(1, "rgba(74, 227, 232, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);
    }

    // Crisp outer border accent
    ctx.strokeStyle = "rgba(74, 227, 232, 0.35)";
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, W - 72, H - 72);

    const pad = 80;
    const safeW = W - pad * 2;

    // Top badge + Event Title
    ctx.textAlign = "center";
    ctx.fillStyle = mode === "finisher" ? "#34D399" : "#4AE3E8";
    ctx.font = "800 28px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      mode === "finisher" ? "VERIFIED FINISHER" : "VIRTUAL RUN CHECK-IN",
      W / 2,
      isStory ? 140 : 108
    );

    const titlePx = fitFontSize(ctx, pass.event_title, safeW, isStory ? 54 : 42, 26);
    ctx.font = `800 ${titlePx}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(pass.event_title, W / 2, isStory ? 215 : 164, safeW);

    // Middle Hero Stat
    const centerY = isStory ? H * 0.62 : H * 0.56;
    if (mode === "finisher") {
      ctx.fillStyle = "rgba(52, 211, 153, 0.18)";
      ctx.strokeStyle = "#34D399";
      ctx.lineWidth = 5;
      const stampW = 460;
      const stampH = 88;
      ctx.beginPath();
      ctx.roundRect(W / 2 - stampW / 2, centerY - 210, stampW, stampH, 44);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#6EE7B7";
      ctx.font = "900 44px system-ui, -apple-system, sans-serif";
      ctx.fillText("FINISHER", W / 2, centerY - 150);

      const namePx = fitFontSize(ctx, displayName, safeW, isStory ? 72 : 56, 32);
      ctx.font = `800 ${namePx}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(displayName, W / 2, centerY - 40, safeW);

      ctx.fillStyle = "#94E7EC";
      ctx.font = "700 32px system-ui, -apple-system, sans-serif";
      ctx.fillText(pass.category_name, W / 2, centerY + 18, safeW);

      const totalKmText = `${verifiedKm.toFixed(2)} km`;
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `900 ${isStory ? 96 : 74}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(totalKmText, W / 2, centerY + (isStory ? 135 : 108));

      const avgPace =
        verifiedKm > 0 && totalElapsedSeconds > 0
          ? formatPace(totalElapsedSeconds / verifiedKm)
          : "—";
      const statsLine =
        totalElapsedSeconds > 0
          ? `Time: ${formatSecondsToHms(totalElapsedSeconds)}  ·  Avg Pace: ${avgPace}`
          : `Target: ${targetKm} km Verified`;
      ctx.fillStyle = "#CBD5E1";
      ctx.font = "600 30px system-ui, -apple-system, sans-serif";
      ctx.fillText(statsLine, W / 2, centerY + (isStory ? 195 : 160), safeW);
    } else {
      const runKm = Number(runLog?.distance_km ?? 0);
      const runTime = formatSecondsToHms(Number(runLog?.elapsed_seconds ?? 0));
      const runPace = formatPace(Number(runLog?.pace_seconds_per_km ?? 0));
      const pct = Math.min(100, Math.round((verifiedKm / Math.max(1, targetKm)) * 100));

      ctx.fillStyle = "#4AE3E8";
      ctx.font = `900 ${isStory ? 108 : 82}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(`+${runKm.toFixed(2)} km`, W / 2, centerY - (isStory ? 90 : 72));

      ctx.fillStyle = "#CBD5E1";
      ctx.font = "700 30px system-ui, -apple-system, sans-serif";
      ctx.fillText("LOGGED", W / 2, centerY - (isStory ? 40 : 28));

      const namePx = fitFontSize(ctx, displayName, safeW, isStory ? 64 : 50, 30);
      ctx.font = `800 ${namePx}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(displayName, W / 2, centerY + (isStory ? 42 : 34), safeW);

      ctx.fillStyle = "#E2E8F0";
      ctx.font = "600 30px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        `Time: ${runTime}  ·  Pace: ${runPace}`,
        W / 2,
        centerY + (isStory ? 102 : 84),
        safeW
      );

      // Progress bar
      const barW = Math.min(760, safeW);
      const barX = (W - barW) / 2;
      const barY = centerY + (isStory ? 150 : 124);
      const barH = 26;
      ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, barH, 13);
      ctx.fill();
      ctx.fillStyle = "#4AE3E8";
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(barH, (barW * pct) / 100), barH, 13);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "700 28px system-ui, -apple-system, sans-serif";
      ctx.fillText(
        `${verifiedKm.toFixed(2)} / ${targetKm} km  ·  ${pct}%`,
        W / 2,
        barY + 68
      );

      if (runLog?.run_date) {
        ctx.fillStyle = "#94A3B8";
        ctx.font = "600 24px system-ui, -apple-system, sans-serif";
        ctx.fillText(`Run Date: ${runLog.run_date}`, W / 2, barY + 112);
      }
    }

    // Subtle earned badges pill in free bottom-right corner (only when >=1 earned)
    if (loadedBadges.length > 0) {
      drawBadgeCornerStrip(ctx, loadedBadges, {
        rightX: W - 64,
        bottomY: H - (isStory ? 128 : 104),
        iconSize: isStory ? 66 : 54,
        gap: 10,
        maxVisible: 4
      });
    }

    // Subtle bottom watermark
    ctx.fillStyle = "rgba(226, 232, 240, 0.72)";
    ctx.font = "600 24px system-ui, -apple-system, sans-serif";
    ctx.fillText(
      "Powered by GenX-Racereg · reg.genxrunning.com",
      W / 2,
      H - (isStory ? 84 : 64)
    );
  }, [
    open,
    format,
    mode,
    photoEl,
    pass.event_title,
    pass.category_name,
    displayName,
    verifiedKm,
    targetKm,
    runLog,
    totalElapsedSeconds,
    loadedBadges
  ]);

  if (!open) return null;

  const filename =
    mode === "finisher"
      ? `genx-finisher-card-${format}.png`
      : `genx-checkin-${runLog?.run_date || "run"}-${format}.png`;

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setStatusMsg("");
    try {
      const blob = await canvasToPngBlob(canvas);
      const title =
        mode === "finisher"
          ? `${pass.event_title} — Finisher Card`
          : `${pass.event_title} — Run Check-In`;
      if (isMobileOrTabletBrowser()) {
        setExportItem({ blob, filename, title });
      }
      triggerBlobDownload(blob, filename);
      setStatusMsg(
        isMobileOrTabletBrowser()
          ? "Preview opened — tap Share / Save Image or long-press to save."
          : "Card downloaded!"
      );
    } catch {
      setStatusMsg("Could not export PNG. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setBusy(true);
    setStatusMsg("");
    try {
      const blob = await canvasToPngBlob(canvas);
      const title = `${pass.event_title} — ${mode === "finisher" ? "Finisher Card" : "Run Check-In"}`;
      const result = await shareImageBlob(blob, filename, title);
      if (result === "unsupported") {
        setExportItem({ blob, filename, title });
        setStatusMsg("Tap & hold the preview image to save it to your phone.");
      } else if (result === "shared") {
        setStatusMsg("Shared!");
      }
    } catch {
      setStatusMsg("Could not share card.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white border border-paper-200 shadow-2xl p-4 sm:p-6 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-track-700">
              100% Private · Created on Your Device
            </p>
            <h3 className="font-display font-bold text-2xl text-slate-900">
              {mode === "finisher"
                ? "Create Finisher Card"
                : "Create Run Check-In Card"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card creator"
            className="p-2 rounded-lg text-slate-500 hover:bg-paper-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex p-1 rounded-xl bg-paper-100 border border-paper-200 text-xs font-bold">
            <button
              type="button"
              onClick={() => setFormat("story")}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                format === "story"
                  ? "bg-abyss text-track-300"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Story (9:16)
            </button>
            <button
              type="button"
              onClick={() => setFormat("square")}
              className={`px-3 py-1.5 rounded-lg transition-colors ${
                format === "square"
                  ? "bg-abyss text-track-300"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Square (1:1)
            </button>
          </div>

          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-track-600 bg-track-50 text-track-900 text-xs font-bold cursor-pointer hover:bg-track-100">
            <Camera className="w-4 h-4 text-track-700" />
            {photoEl ? "Change Photo" : "Add Your Photo (Optional)"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => handleSelectPhoto(e.target.files?.[0])}
            />
          </label>
        </div>

        <div className="flex justify-center rounded-xl bg-slate-950 p-3">
          <canvas
            ref={canvasRef}
            className={
              format === "story"
                ? "max-h-[52vh] w-auto rounded-lg shadow-lg"
                : "max-h-[46vh] w-auto rounded-lg shadow-lg"
            }
          />
        </div>

        {statusMsg && (
          <p className="text-xs font-semibold text-emerald-700 text-center">
            {statusMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-paper-100 text-slate-800 text-xs font-bold disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {busy ? "Preparing..." : "Download PNG"}
          </button>
        </div>
      </div>
    </div>
    <CanvasExportModal
      item={exportItem}
      onClose={() => setExportItem(null)}
    />
    </>
  );
}
