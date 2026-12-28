"use client";

import { Award, Camera, Download, Printer, Share2, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
  drawBadgeFooterRow,
  preloadEarnedBadgeImages
} from "@/lib/canvas-badges";
import {
  drawCertificateToCanvas,
  loadCertificateImage,
  normalizeCertificateLayout
} from "@/lib/certificate";
import { getEventBySlug } from "@/lib/data-service";
import {
  canvasToPngBlob,
  isMobileOrTabletBrowser,
  triggerBlobDownload
} from "@/lib/download-canvas";
import type { RacePassRecord } from "@/lib/types";
import type { TrophyBadge } from "@/lib/virtual";
import { CanvasExportModal, type CanvasExportItem } from "./CanvasExportModal";

interface VirtualFinisherCardProps {
  pass: RacePassRecord;
  verifiedKm: number;
  targetKm: number;
  elapsedTime?: string;
  avgPace?: string;
  completionDate?: string;
  earnedBadges?: TrophyBadge[];
}

export function VirtualFinisherCard({
  pass,
  verifiedKm,
  targetKm,
  elapsedTime = "—",
  avgPace = "—",
  completionDate = "",
  earnedBadges = []
}: VirtualFinisherCardProps) {
  const [busy, setBusy] = useState<"cert" | "share" | "print" | null>(null);
  const [certError, setCertError] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [exportItem, setExportItem] = useState<CanvasExportItem | null>(null);

  const parsedLayout = normalizeCertificateLayout(pass.certificate_layout);
  const photoEnabled = Boolean(
    pass.certificate_template_url && parsedLayout.runner_photo?.enabled
  );

  useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const handleSelectPhoto = (file: File | null) => {
    if (!file) return;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(URL.createObjectURL(file));
    setCertError("");
  };

  const handleRemovePhoto = () => {
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
  };

  const safeId = (pass.bib_number || pass.registration_code || "finisher")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "");

  const downloadCanvas = async (
    canvas: HTMLCanvasElement,
    filename: string,
    title: string
  ) => {
    const blob = await canvasToPngBlob(canvas);
    if (isMobileOrTabletBrowser()) {
      setExportItem({ blob, filename, title });
    }
    triggerBlobDownload(blob, filename);
  };

  const renderCertificateCanvas = async (): Promise<HTMLCanvasElement | null> => {
    const canvas = document.createElement("canvas");

    if (pass.certificate_template_url) {
      const loaded = await loadCertificateImage(pass.certificate_template_url);
      let runnerPhotoEl: HTMLImageElement | null = null;
      if (photoUrl && photoEnabled) {
        try {
          runnerPhotoEl = await new Promise<HTMLImageElement>(
            (resolve, reject) => {
              const el = new Image();
              el.onload = () => resolve(el);
              el.onerror = reject;
              el.src = photoUrl;
            }
          );
        } catch {
          runnerPhotoEl = null;
        }
      }
      try {
        const origin =
          typeof window !== "undefined"
            ? window.location.origin
            : "https://reg.genxrunning.com";
        const bibPart = pass.bib_number
          ? `${pass.bib_number} · ${pass.registration_code}`
          : pass.registration_code;
        await drawCertificateToCanvas({
          canvas,
          templateImage: loaded.img,
          layout: parsedLayout,
          data: {
            runner_name: pass.display_nickname?.trim() || pass.full_name,
            category_distance: `${pass.category_name} · ${verifiedKm.toFixed(2)} km`,
            elapsed_time: elapsedTime,
            avg_pace: avgPace,
            completion_date: completionDate,
            bib_code: bibPart
          },
          qrUrl: `${origin}/r/${pass.event_slug}/leaderboard`,
          runnerPhoto: runnerPhotoEl
        });
        if (earnedBadges.length > 0) {
          const badgeImgs = await preloadEarnedBadgeImages(earnedBadges);
          const ctxCustom = canvas.getContext("2d");
          if (ctxCustom && badgeImgs.length > 0) {
            const baseSz = Math.max(36, Math.round(canvas.width * 0.036));
            drawBadgeFooterRow(ctxCustom, badgeImgs, {
              centerX: canvas.width / 2,
              centerY: canvas.height - Math.round(baseSz * 1.15),
              baseSize: baseSz,
              leadScale: 1.24,
              gap: Math.round(baseSz * 0.25),
              maxWidth: Math.round(canvas.width * 0.72)
            });
          }
        }
        return canvas;
      } finally {
        loaded.revoke?.();
      }
    }

    // Default built-in e-certificate fallback (when no custom template is set)
    canvas.width = 1200;
    canvas.height = 800;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    if (typeof document !== "undefined" && document.fonts?.ready) {
      try {
        await document.fonts.ready;
      } catch {
        // ignore
      }
    }

    const grad = ctx.createLinearGradient(0, 0, 1200, 800);
    grad.addColorStop(0, "#04131C");
    grad.addColorStop(1, "#0B2A3C");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1200, 800);

    // Subtle blurred event poster backdrop (falls back cleanly to GenX gradient)
    try {
      const ev = await getEventBySlug(pass.event_slug);
      if (ev?.poster_url) {
        const loadedPoster = await loadCertificateImage(ev.poster_url);
        try {
          const pImg = loadedPoster.img;
          const iw = pImg.naturalWidth || pImg.width;
          const ih = pImg.naturalHeight || pImg.height;
          if (iw && ih) {
            const scale = Math.max(1248 / iw, 848 / ih);
            const sw = 1248 / scale;
            const sh = 848 / scale;
            const sx = (iw - sw) / 2;
            const sy = (ih - sh) / 2;
            ctx.save();
            ctx.globalAlpha = 0.34;
            ctx.filter = "blur(14px)";
            ctx.drawImage(pImg, sx, sy, sw, sh, -24, -24, 1248, 848);
            ctx.restore();

            const overlay = ctx.createLinearGradient(0, 0, 1200, 800);
            overlay.addColorStop(0, "rgba(4, 19, 28, 0.78)");
            overlay.addColorStop(1, "rgba(11, 42, 60, 0.86)");
            ctx.fillStyle = overlay;
            ctx.fillRect(0, 0, 1200, 800);
          }
        } finally {
          loadedPoster.revoke?.();
        }
      }
    } catch {
      // Keep clean GenX gradient fallback
    }

    ctx.strokeStyle = "#5CE1E6";
    ctx.lineWidth = 6;
    ctx.strokeRect(42, 42, 1116, 716);
    ctx.strokeStyle = "rgba(92, 225, 230, 0.35)";
    ctx.lineWidth = 2;
    ctx.strokeRect(58, 58, 1084, 684);

    ctx.textAlign = "center";
    ctx.fillStyle = "#5CE1E6";
    ctx.font = "bold 22px system-ui, sans-serif";
    ctx.fillText("OFFICIAL VIRTUAL RUN E-CERTIFICATE", 600, 145);

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 46px system-ui, sans-serif";
    ctx.fillText(pass.event_title, 600, 220, 980);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "24px system-ui, sans-serif";
    ctx.fillText("THIS CERTIFIES THAT", 600, 315, 980);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "bold 62px system-ui, sans-serif";
    ctx.fillText(
      (pass.display_nickname?.trim() || pass.full_name).toUpperCase(),
      600,
      395,
      980
    );

    ctx.fillStyle = "#CBD5E1";
    ctx.font = "26px system-ui, sans-serif";
    ctx.fillText(
      `has successfully completed ${verifiedKm.toFixed(2)} km (Target: ${targetKm} km)`,
      600,
      465,
      980
    );

    ctx.fillStyle = "#34D399";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.fillText(`${pass.category_name} · VERIFIED FINISHER`, 600, 525, 980);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "20px system-ui, sans-serif";
    ctx.fillText(
      `Registration Code: ${pass.registration_code}  •  Organizer: ${pass.organizer_name}`,
      600,
      earnedBadges.length > 0 ? 592 : 625,
      980
    );

    if (earnedBadges.length > 0) {
      const badgeImgs = await preloadEarnedBadgeImages(earnedBadges);
      if (badgeImgs.length > 0) {
        drawBadgeFooterRow(ctx, badgeImgs, {
          centerX: 600,
          centerY: 642,
          baseSize: 48,
          leadScale: 1.24,
          gap: 14,
          maxWidth: 920
        });
      }
    }

    ctx.fillStyle = "rgba(148, 163, 184, 0.8)";
    ctx.font = "18px system-ui, sans-serif";
    ctx.fillText(
      "Powered by GenX-Racereg · reg.genxrunning.com",
      600,
      earnedBadges.length > 0 ? 706 : 690
    );

    return canvas;
  };

  const handleDownloadCertificate = async () => {
    setBusy("cert");
    setCertError("");
    try {
      const canvas = await renderCertificateCanvas();
      if (!canvas) return;
      await downloadCanvas(
        canvas,
        `genx-certificate-${safeId}.png`,
        "Your E-Certificate"
      );
    } catch (err) {
      setCertError(
        err instanceof Error
          ? err.message
          : "Could not generate e-certificate. Please try again."
      );
    } finally {
      setBusy(null);
    }
  };

  const handlePrintCertificate = async () => {
    setBusy("print");
    setCertError("");
    try {
      const canvas = await renderCertificateCanvas();
      if (!canvas) return;
      const dataUrl = canvas.toDataURL("image/png");
      const win = window.open("", "_blank", "width=1100,height=780");
      if (!win) {
        setCertError("Please allow pop-ups to print or save as PDF.");
        return;
      }
      win.document.write(
        `<!doctype html><html><head><title>E-Certificate - ${pass.registration_code}</title><style>@page{size:landscape;margin:0}body{margin:0;display:flex;align-items:center;justify-content:center;background:#fff;height:100vh}img{max-width:100%;max-height:100%;object-fit:contain}</style></head><body><img src="${dataUrl}" onload="setTimeout(()=>{window.print()},200)"/></body></html>`
      );
      win.document.close();
    } catch (err) {
      setCertError(
        err instanceof Error
          ? err.message
          : "Could not open print preview."
      );
    } finally {
      setBusy(null);
    }
  };

  const handleDownloadShareCard = async () => {
    setBusy("share");
    setCertError("");
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1080;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const grad = ctx.createRadialGradient(850, 180, 40, 540, 540, 900);
      grad.addColorStop(0, "#0F4C5C");
      grad.addColorStop(0.5, "#071E2B");
      grad.addColorStop(1, "#04131C");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 1080);

      ctx.strokeStyle = "#34D399";
      ctx.lineWidth = 8;
      ctx.strokeRect(48, 48, 984, 984);

      const safeMaxW = 860; // 62px inner padding on each side of the border
      const drawFittedText = (
        text: string,
        x: number,
        y: number,
        maxW: number,
        startSize: number,
        minSize: number,
        weight: "bold" | "normal" = "bold"
      ) => {
        let size = startSize;
        ctx.font = `${weight} ${size}px system-ui, sans-serif`;
        while (ctx.measureText(text).width > maxW && size > minSize) {
          size -= 2;
          ctx.font = `${weight} ${size}px system-ui, sans-serif`;
        }
        ctx.fillText(text, x, y, maxW);
      };

      const drawWrappedTitle = (
        text: string,
        centerX: number,
        startY: number,
        maxW: number
      ) => {
        let size = 46;
        let lines: string[] = [text];
        while (size >= 26) {
          ctx.font = `bold ${size}px system-ui, sans-serif`;
          if (ctx.measureText(text).width <= maxW) {
            lines = [text];
            break;
          }
          const words = text.split(/\s+/).filter(Boolean);
          const candidate: string[] = [];
          let current = "";
          for (const word of words) {
            const next = current ? `${current} ${word}` : word;
            if (ctx.measureText(next).width <= maxW) {
              current = next;
            } else {
              if (current) candidate.push(current);
              current = word;
            }
          }
          if (current) candidate.push(current);
          if (
            candidate.length <= 2 &&
            candidate.every((l) => ctx.measureText(l).width <= maxW)
          ) {
            lines = candidate;
            break;
          }
          lines = candidate.slice(0, 2);
          size -= 2;
        }
        const lineHeight = Math.round(size * 1.18);
        lines.forEach((line, idx) => {
          ctx.fillText(
            line,
            centerX,
            startY + idx * lineHeight,
            maxW
          );
        });
      };

      ctx.textAlign = "center";
      ctx.fillStyle = "#34D399";
      drawFittedText("VIRTUAL FINISHER VERIFIED", 540, 175, safeMaxW, 28, 18);

      ctx.fillStyle = "#FFFFFF";
      drawFittedText("I CONQUERED", 540, 285, safeMaxW, 64, 40);

      ctx.fillStyle = "#5CE1E6";
      drawWrappedTitle(pass.event_title, 540, 355, safeMaxW);

      ctx.beginPath();
      ctx.arc(540, 595, 145, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(52, 211, 153, 0.14)";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#34D399";
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      drawFittedText(`${verifiedKm.toFixed(1)}`, 540, 600, 220, 74, 42);
      ctx.fillStyle = "#5CE1E6";
      drawFittedText("VERIFIED KM", 540, 655, 220, 28, 18);

      ctx.fillStyle = "#F8FAFC";
      drawFittedText(
        pass.display_nickname?.trim() || pass.full_name,
        540,
        825,
        safeMaxW,
        40,
        22
      );

      ctx.fillStyle = "#94A3B8";
      drawFittedText(
        `${pass.category_name} · #${pass.registration_code}`,
        540,
        875,
        safeMaxW,
        24,
        16,
        "normal"
      );

      if (earnedBadges.length > 0) {
        const badgeImgs = await preloadEarnedBadgeImages(earnedBadges);
        if (badgeImgs.length > 0) {
          drawBadgeFooterRow(ctx, badgeImgs, {
            centerX: 540,
            centerY: 924,
            baseSize: 48,
            leadScale: 1.24,
            gap: 12,
            maxWidth: 880
          });
        }
      }

      ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
      drawFittedText(
        "Powered by GenX-Racereg",
        540,
        earnedBadges.length > 0 ? 986 : 965,
        safeMaxW,
        20,
        14,
        "normal"
      );

      await downloadCanvas(
        canvas,
        `${pass.event_slug}-finisher-card-${pass.registration_code}.png`,
        "Your Finisher Share Card"
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="rounded-2xl bg-gradient-to-br from-abyss to-petroleum-900 text-white p-5 space-y-4 border border-emerald-400/40">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
          <Award className="w-5 h-5 text-emerald-300" />
        </div>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
            Digital Finisher Rewards Unlocked
          </p>
          <h4 className="font-display font-bold text-xl">
            Congratulations, {pass.full_name}!
          </h4>
          <p className="text-xs text-slate-300 mt-0.5">
            Download your official E-Certificate or square shareable card to post on Facebook &amp; Instagram.
          </p>
        </div>
      </div>

      {photoEnabled && (
        <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt="Your finisher photo preview"
                className="w-10 h-10 rounded-full object-cover ring-2 ring-emerald-400/70 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/10 border border-dashed border-white/30 flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4 text-emerald-300" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold text-white">
                {photoUrl ? "Photo ready for your certificate" : "Add Your Finisher Photo (optional)"}
              </p>
              <p className="text-[11px] text-slate-300">
                Stays privately on your device — auto-cropped to fit the certificate frame.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white text-xs font-bold cursor-pointer transition-colors">
              <Camera className="w-3.5 h-3.5" />
              {photoUrl ? "Change Photo" : "Choose Photo"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  handleSelectPhoto(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </label>
            {photoUrl && (
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/30 text-slate-200 hover:text-white transition-colors"
                aria-label="Remove photo"
                title="Remove photo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {certError && (
        <div className="rounded-xl bg-rose-500/20 border border-rose-400/40 px-3 py-2 text-xs text-rose-100">
          {certError}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleDownloadCertificate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-abyss font-extrabold text-xs sm:text-sm transition-colors disabled:opacity-50"
        >
          <Download className="w-4 h-4 shrink-0" />
          {busy === "cert" ? "Generating..." : "Download E-Certificate (PNG)"}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={handlePrintCertificate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs sm:text-sm transition-colors disabled:opacity-50"
        >
          <Printer className="w-4 h-4 shrink-0" />
          {busy === "print" ? "Preparing..." : "Print / Save PDF"}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={handleDownloadShareCard}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-bold text-xs sm:text-sm transition-colors disabled:opacity-50"
        >
          <Share2 className="w-4 h-4 shrink-0" />
          {busy === "share" ? "Generating..." : "Shareable Card"}
        </button>
      </div>
      <CanvasExportModal
        item={exportItem}
        onClose={() => setExportItem(null)}
      />
    </div>
  );
}
