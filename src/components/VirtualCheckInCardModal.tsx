"use client";

import {
  Camera,
  CheckCircle2,
  Download,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X
} from "lucide-react";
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

interface SpotlightSubmissionState {
  id: string;
  card_type?: "sendoff" | "checkin";
  status: "pending" | "featured" | "revoked";
  social_handle: string | null;
  consent_version: string;
  consent_given_at: string;
  featured_at: string | null;
  revoked_at: string | null;
  has_image: boolean;
}

const MAX_SPOTLIGHT_WIDTH = 1080;
const MAX_SPOTLIGHT_BYTES = 500 * 1024;

async function encodeSpotlightBlob(
  source: HTMLCanvasElement
): Promise<{ blob: Blob; ext: "webp" | "jpg" } | null> {
  const scale =
    source.width > MAX_SPOTLIGHT_WIDTH ? MAX_SPOTLIGHT_WIDTH / source.width : 1;
  const targetW = Math.round(source.width * scale);
  const targetH = Math.round(source.height * scale);

  const offscreen = document.createElement("canvas");
  offscreen.width = targetW;
  offscreen.height = targetH;
  const octx = offscreen.getContext("2d");
  if (!octx) return null;
  octx.drawImage(source, 0, 0, targetW, targetH);

  const tryEncode = (
    mime: "image/webp" | "image/jpeg",
    quality: number
  ): Promise<Blob | null> =>
    new Promise((resolve) => offscreen.toBlob((b) => resolve(b), mime, quality));

  const webp = await tryEncode("image/webp", 0.82);
  if (webp && webp.type === "image/webp" && webp.size <= MAX_SPOTLIGHT_BYTES) {
    return { blob: webp, ext: "webp" };
  }
  const jpg = await tryEncode("image/jpeg", 0.82);
  if (jpg && jpg.size <= MAX_SPOTLIGHT_BYTES) {
    return { blob: jpg, ext: "jpg" };
  }
  const jpgCompact = await tryEncode("image/jpeg", 0.68);
  if (jpgCompact && jpgCompact.size <= MAX_SPOTLIGHT_BYTES) {
    return { blob: jpgCompact, ext: "jpg" };
  }
  return null;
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
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [exportItem, setExportItem] = useState<CanvasExportItem | null>(null);
  const [loadedBadges, setLoadedBadges] = useState<LoadedBadge[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Optional RA 10173 Spotlight opt-in state (never gates Download PNG)
  const [spotlightLoading, setSpotlightLoading] = useState(false);
  const [spotlightIsMinor, setSpotlightIsMinor] = useState(false);
  const [spotlightSubmission, setSpotlightSubmission] =
    useState<SpotlightSubmissionState | null>(null);
  const [spotlightConsent, setSpotlightConsent] = useState(false);
  const [socialHandle, setSocialHandle] = useState("");
  const [spotlightBusy, setSpotlightBusy] = useState<
    "submit" | "revoke" | null
  >(null);
  const [spotlightError, setSpotlightError] = useState("");
  const [spotlightMessage, setSpotlightMessage] = useState("");

  useEffect(() => {
    if (!open || !pass.registration_code || pass.registration_code.includes("•")) {
      return;
    }
    let cancelled = false;
    setSpotlightLoading(true);
    setSpotlightError("");
    setSpotlightMessage("");
    fetch(
      `/api/virtual/spotlight?code=${encodeURIComponent(pass.registration_code)}&card_type=checkin`,
      { cache: "no-store" }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          json: {
            ok?: boolean;
            is_minor?: boolean;
            submission?: SpotlightSubmissionState | null;
          } | null
        ) => {
          if (cancelled || !json?.ok) return;
          setSpotlightIsMinor(Boolean(json.is_minor));
          setSpotlightSubmission(json.submission ?? null);
          if (json.submission?.social_handle) {
            setSocialHandle(json.submission.social_handle);
          }
        }
      )
      .catch(() => {
        // Non-blocking: Download PNG still works normally
      })
      .finally(() => {
        if (!cancelled) setSpotlightLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, pass.registration_code]);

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
    if (!file.type.startsWith("image/")) {
      setPhotoError("Please select a valid photo (JPG, PNG, or WebP).");
      return;
    }
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    const nextUrl = URL.createObjectURL(file);
    setPhotoUrl(nextUrl);
    setPhotoLoading(true);
    setPhotoError("");
    setSpotlightError("");
    const img = new Image();
    img.onload = () => {
      setPhotoEl(img);
      setPhotoLoading(false);
    };
    img.onerror = () => {
      setPhotoEl(null);
      setPhotoLoading(false);
      setPhotoError(
        "Could not read that photo on this browser. Please try a JPG or PNG image."
      );
    };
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
        `${verifiedKm.toFixed(2)} / ${targetKm} km verified  ·  ${pct}%`,
        W / 2,
        barY + 68,
        safeW
      );

      const isPending = runLog?.status === "pending";
      const metaParts = [
        runLog?.run_date ? `Run Date: ${runLog.run_date}` : "",
        isPending ? "Pending review" : ""
      ].filter(Boolean);
      if (metaParts.length > 0) {
        ctx.fillStyle = "#94A3B8";
        ctx.font = "600 24px system-ui, -apple-system, sans-serif";
        ctx.fillText(metaParts.join("  ·  "), W / 2, barY + 112, safeW);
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

  const finisherNeedsPhoto = mode === "finisher" && (!photoEl || photoLoading);

  const handleDownload = async () => {
    if (finisherNeedsPhoto) {
      setStatusMsg("Please add your photo first to create your Finisher Card.");
      return;
    }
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
    if (finisherNeedsPhoto) {
      setStatusMsg("Please add your photo first to create your Finisher Card.");
      return;
    }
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

  const handleSubmitSpotlight = async () => {
    if (!canvasRef.current) return;
    if (!photoEl || photoLoading) {
      setSpotlightError(
        "Please add your photo first before submitting for Spotlight."
      );
      return;
    }
    if (!spotlightConsent) {
      setSpotlightError("Please check the consent box first.");
      return;
    }
    setSpotlightBusy("submit");
    setSpotlightError("");
    setSpotlightMessage("");
    try {
      const encoded = await encodeSpotlightBlob(canvasRef.current);
      if (!encoded) {
        throw new Error(
          "Could not compress card under 500 KB. Try a simpler photo or format."
        );
      }
      const fd = new FormData();
      fd.append("registration_code", pass.registration_code);
      fd.append("card_type", "checkin");
      fd.append("consent", "true");
      if (socialHandle.trim()) {
        fd.append("social_handle", socialHandle.trim().slice(0, 60));
      }
      fd.append(
        "file",
        new File([encoded.blob], `checkin-spotlight.${encoded.ext}`, {
          type: encoded.ext === "webp" ? "image/webp" : "image/jpeg"
        })
      );
      const res = await fetch("/api/virtual/spotlight", {
        method: "POST",
        body: fd
      });
      const json = (await res.json()) as {
        ok?: boolean;
        submission?: SpotlightSubmissionState;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.submission) {
        throw new Error(json.error || "Could not submit progress photo.");
      }
      setSpotlightSubmission(json.submission);
      setSpotlightConsent(false);
      setSpotlightMessage(
        "Submitted! Our team will review your progress photo for an official spotlight post."
      );
    } catch (err) {
      setSpotlightError(
        err instanceof Error ? err.message : "Could not submit progress photo."
      );
    } finally {
      setSpotlightBusy(null);
    }
  };

  const handleRevokeSpotlight = async () => {
    setSpotlightBusy("revoke");
    setSpotlightError("");
    setSpotlightMessage("");
    try {
      const res = await fetch("/api/virtual/spotlight", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registration_code: pass.registration_code,
          card_type: "checkin"
        })
      });
      const json = (await res.json()) as {
        ok?: boolean;
        revoked_at?: string;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not withdraw consent.");
      }
      setSpotlightSubmission((prev) =>
        prev
          ? {
              ...prev,
              status: "revoked",
              revoked_at: json.revoked_at ?? new Date().toISOString(),
              has_image: false
            }
          : null
      );
      setSpotlightConsent(false);
      setSpotlightMessage(
        "Consent withdrawn and your stored progress photo has been deleted."
      );
    } catch (err) {
      setSpotlightError(
        err instanceof Error ? err.message : "Could not withdraw consent."
      );
    } finally {
      setSpotlightBusy(null);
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
            {photoLoading
              ? "Loading photo..."
              : photoEl
                ? "Change Photo"
                : mode === "finisher"
                  ? "Add Your Photo (Required)"
                  : "Add Your Photo (Optional)"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                handleSelectPhoto(e.target.files?.[0]);
                e.target.value = "";
              }}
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

        {finisherNeedsPhoto && !photoLoading && (
          <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-center">
            Add your photo above to unlock Share and Download PNG for your Finisher Card.
          </p>
        )}

        {statusMsg && (
          <p className="text-xs font-semibold text-emerald-700 text-center">
            {statusMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy || finisherNeedsPhoto}
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-paper-100 text-slate-800 text-xs font-bold disabled:opacity-50"
          >
            <Share2 className="w-4 h-4" />
            Share
          </button>
          <button
            type="button"
            disabled={busy || finisherNeedsPhoto}
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {busy ? "Preparing..." : "Download PNG"}
          </button>
        </div>

        {/* Optional RA 10173 Spotlight Opt-In (never gates Download PNG) */}
        {!pass.registration_code.includes("•") && (
          <div className="rounded-xl border border-slate-200 bg-paper-50 p-3.5 space-y-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              Feature My Progress Photo (Optional)
            </div>

            {spotlightLoading ? (
              <p className="text-[11px] text-slate-500">
                Checking spotlight eligibility…
              </p>
            ) : spotlightIsMinor ? (
              <p className="text-[11px] text-slate-600 leading-relaxed">
                Spotlight submissions are disabled for participants under 18 without written parent/guardian consent.
              </p>
            ) : spotlightSubmission && spotlightSubmission.status === "pending" ? (
              <div className="space-y-2">
                <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-2 text-[11px] text-emerald-900">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      Submitted for Spotlight Review (replaces on re-submit)
                    </p>
                    {spotlightSubmission.social_handle && (
                      <p className="text-emerald-800">
                        Tag: {spotlightSubmission.social_handle}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={spotlightBusy !== null}
                  onClick={handleRevokeSpotlight}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {spotlightBusy === "revoke"
                    ? "Removing..."
                    : "Remove / Withdraw Consent"}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {spotlightSubmission?.status === "featured" && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-teal-50 border border-teal-200 px-2.5 py-1.5 text-[11px] text-teal-900">
                    <span className="font-bold">
                      Featured! Stored copy already deleted.
                    </span>
                    <button
                      type="button"
                      disabled={spotlightBusy !== null}
                      onClick={handleRevokeSpotlight}
                      className="underline font-semibold text-rose-700 shrink-0"
                    >
                      Withdraw
                    </button>
                  </div>
                )}

                <label className="flex items-start gap-2 text-[11px] text-slate-700 leading-relaxed cursor-pointer">
                  <input
                    type="checkbox"
                    checked={spotlightConsent}
                    onChange={(e) => {
                      setSpotlightConsent(e.target.checked);
                      if (spotlightError) setSpotlightError("");
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-emerald-600 shrink-0"
                  />
                  <span>
                    Allow GEN-X RUNNING to feature this progress photo on its official Facebook/Instagram pages for this event (optional — withdraw anytime via hello@genxrunning.com or on /pass).
                  </span>
                </label>

                {spotlightConsent && (
                  <div className="space-y-2 pl-6">
                    {!photoEl && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-2 space-y-1.5">
                        <p className="text-[11px] font-semibold text-amber-900">
                          {mode === "finisher"
                            ? "Please add your photo before submitting for Spotlight or downloading your Finisher Card."
                            : "Please add your photo before submitting for Spotlight (Download PNG still works without a photo)."}
                        </p>
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 text-[11px] font-bold cursor-pointer hover:bg-amber-100">
                          <Camera className="w-3.5 h-3.5" />
                          {photoLoading ? "Loading photo..." : "Add Your Photo"}
                          <input
                            type="file"
                            accept="image/*"
                            className="sr-only"
                            onChange={(e) => {
                              handleSelectPhoto(e.target.files?.[0]);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      </div>
                    )}
                    <input
                      type="text"
                      maxLength={60}
                      value={socialHandle}
                      onChange={(e) => setSocialHandle(e.target.value)}
                      placeholder="FB / IG handle (optional, for tagging)"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      disabled={spotlightBusy !== null || !photoEl || photoLoading}
                      onClick={handleSubmitSpotlight}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors disabled:opacity-50"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {spotlightBusy === "submit"
                        ? "Compressing & Submitting..."
                        : "Submit for Spotlight"}
                    </button>
                  </div>
                )}
              </div>
            )}

            {spotlightError && (
              <p className="text-[11px] font-semibold text-rose-700">
                {spotlightError}
              </p>
            )}
            {spotlightMessage && (
              <p className="text-[11px] font-semibold text-emerald-700">
                {spotlightMessage}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
    <CanvasExportModal
      item={exportItem}
      onClose={() => setExportItem(null)}
    />
    </>
  );
}
