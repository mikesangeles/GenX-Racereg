"use client";

import { Award, Download, Printer, Share2 } from "lucide-react";
import { useState } from "react";
import {
  drawCertificateToCanvas,
  loadCertificateImage,
  normalizeCertificateLayout
} from "@/lib/certificate";
import type { RacePassRecord } from "@/lib/types";

interface VirtualFinisherCardProps {
  pass: RacePassRecord;
  verifiedKm: number;
  targetKm: number;
  elapsedTime?: string;
  avgPace?: string;
  completionDate?: string;
}

export function VirtualFinisherCard({
  pass,
  verifiedKm,
  targetKm,
  elapsedTime = "—",
  avgPace = "—",
  completionDate = ""
}: VirtualFinisherCardProps) {
  const [busy, setBusy] = useState<"cert" | "share" | "print" | null>(null);
  const [certError, setCertError] = useState("");

  const safeId = (pass.bib_number || pass.registration_code || "finisher")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "");

  const downloadCanvas = (canvas: HTMLCanvasElement, filename: string) => {
    const link = document.createElement("a");
    link.download = filename;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const renderCertificateCanvas = async (): Promise<HTMLCanvasElement | null> => {
    const canvas = document.createElement("canvas");

    if (pass.certificate_template_url) {
      const loaded = await loadCertificateImage(pass.certificate_template_url);
      try {
        const origin =
          typeof window !== "undefined"
            ? window.location.origin
            : "https://reg.genxrunning.com";
        const layout = normalizeCertificateLayout(pass.certificate_layout);
        const bibPart = pass.bib_number
          ? `${pass.bib_number} · ${pass.registration_code}`
          : pass.registration_code;
        await drawCertificateToCanvas({
          canvas,
          templateImage: loaded.img,
          layout,
          data: {
            runner_name: pass.full_name,
            category_distance: `${pass.category_name} · ${verifiedKm.toFixed(2)} km`,
            elapsed_time: elapsedTime,
            avg_pace: avgPace,
            completion_date: completionDate,
            bib_code: bibPart
          },
          qrUrl: `${origin}/r/${pass.event_slug}/leaderboard`
        });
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
    ctx.fillText(pass.event_title, 600, 220);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "24px system-ui, sans-serif";
    ctx.fillText("THIS CERTIFIES THAT", 600, 315);

    ctx.fillStyle = "#F8FAFC";
    ctx.font = "bold 62px system-ui, sans-serif";
    ctx.fillText(pass.full_name.toUpperCase(), 600, 395);

    ctx.fillStyle = "#CBD5E1";
    ctx.font = "26px system-ui, sans-serif";
    ctx.fillText(
      `has successfully completed ${verifiedKm.toFixed(2)} km (Target: ${targetKm} km)`,
      600,
      465
    );

    ctx.fillStyle = "#34D399";
    ctx.font = "bold 28px system-ui, sans-serif";
    ctx.fillText(`${pass.category_name} · VERIFIED FINISHER`, 600, 525);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "20px system-ui, sans-serif";
    ctx.fillText(
      `Registration Code: ${pass.registration_code}  •  Organizer: ${pass.organizer_name}`,
      600,
      625
    );

    ctx.fillStyle = "rgba(148, 163, 184, 0.8)";
    ctx.font = "18px system-ui, sans-serif";
    ctx.fillText("Powered by GenX-Racereg · reg.genxrunning.com", 600, 690);

    return canvas;
  };

  const handleDownloadCertificate = async () => {
    setBusy("cert");
    setCertError("");
    try {
      const canvas = await renderCertificateCanvas();
      if (!canvas) return;
      downloadCanvas(canvas, `genx-certificate-${safeId}.png`);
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

  const handleDownloadShareCard = () => {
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

      ctx.textAlign = "center";
      ctx.fillStyle = "#34D399";
      ctx.font = "bold 28px system-ui, sans-serif";
      ctx.fillText("VIRTUAL FINISHER VERIFIED", 540, 190);

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 66px system-ui, sans-serif";
      ctx.fillText("I CONQUERED", 540, 320);

      ctx.fillStyle = "#5CE1E6";
      ctx.font = "bold 52px system-ui, sans-serif";
      ctx.fillText(pass.event_title, 540, 400);

      ctx.beginPath();
      ctx.arc(540, 590, 145, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(52, 211, 153, 0.14)";
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#34D399";
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      ctx.font = "bold 74px system-ui, sans-serif";
      ctx.fillText(`${verifiedKm.toFixed(1)}`, 540, 595);
      ctx.fillStyle = "#5CE1E6";
      ctx.font = "bold 30px system-ui, sans-serif";
      ctx.fillText("VERIFIED KM", 540, 650);

      ctx.fillStyle = "#F8FAFC";
      ctx.font = "bold 40px system-ui, sans-serif";
      ctx.fillText(pass.full_name, 540, 825);

      ctx.fillStyle = "#94A3B8";
      ctx.font = "24px system-ui, sans-serif";
      ctx.fillText(`${pass.category_name} · #${pass.registration_code}`, 540, 875);

      ctx.fillStyle = "rgba(148, 163, 184, 0.78)";
      ctx.font = "20px system-ui, sans-serif";
      ctx.fillText("Powered by GenX-Racereg", 540, 965);

      downloadCanvas(
        canvas,
        `${pass.event_slug}-finisher-card-${pass.registration_code}.png`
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
    </div>
  );
}
