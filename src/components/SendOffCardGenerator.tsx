"use client";

import { Camera, Download, Share2, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatEventDate } from "@/lib/format";
import type { RacePassRecord } from "@/lib/types";

type AspectFormat = "square" | "story";

interface SendOffCardGeneratorProps {
  pass: RacePassRecord;
  onClose: () => void;
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const boxRatio = w / Math.max(1, h);
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) * 0.25; // slight upward bias for faces
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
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

function roundRectPath(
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

export function SendOffCardGenerator({
  pass,
  onClose
}: SendOffCardGeneratorProps) {
  const [format, setFormat] = useState<AspectFormat>("square");
  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const [headline, setHeadline] = useState("I'M RUNNING!");
  const [tagline, setTagline] = useState("See you at the starting line!");
  const [error, setError] = useState("");
  const [canShareFiles, setCanShareFiles] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setCanShareFiles(
      typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function"
    );
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a photo (JPG, PNG, or WebP).");
      return;
    }
    setError("");
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setPhotoImg(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Could not read that photo. Please try another image.");
    };
    img.src = url;
  };

  const renderCard = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const isStory = format === "story";
    const W = 1080;
    const H = isStory ? 1920 : 1080;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Background gradient
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#04151E");
    bg.addColorStop(0.55, "#0B2C38");
    bg.addColorStop(1, "#061B24");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // Accent bars
    ctx.fillStyle = "#4AE3E8";
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 14, W, 14);

    // Subtle track rings in background
    ctx.strokeStyle = "rgba(74, 227, 232, 0.08)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(W * 0.92, H * 0.14, 220, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(W * 0.08, H * 0.86, 260, 0, Math.PI * 2);
    ctx.stroke();

    const pad = 64;
    ctx.textAlign = "center";

    // Headline pill
    const pillY = isStory ? 110 : 54;
    const cleanHeadline = (headline.trim() || "I'M RUNNING!").toUpperCase();
    ctx.font = '800 34px system-ui, -apple-system, sans-serif';
    const pillW = Math.min(W - pad * 2, ctx.measureText(cleanHeadline).width + 88);
    const pillH = 66;
    ctx.fillStyle = "#4AE3E8";
    roundRectPath(ctx, (W - pillW) / 2, pillY, pillW, pillH, 33);
    ctx.fill();
    ctx.fillStyle = "#04151E";
    ctx.textBaseline = "middle";
    ctx.fillText(cleanHeadline, W / 2, pillY + pillH / 2 + 1);
    ctx.textBaseline = "alphabetic";

    // Event title
    const titleY = isStory ? 268 : 185;
    ctx.fillStyle = "#FFFFFF";
    const titlePx = fitText(ctx, pass.event_title, W - pad * 2, isStory ? 64 : 52, "800", 30);
    ctx.font = `800 ${titlePx}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(pass.event_title, W / 2, titleY);

    ctx.fillStyle = "#94A3B8";
    ctx.font = `600 ${isStory ? 32 : 25}px system-ui, -apple-system, sans-serif`;
    const metaLine = `${formatEventDate(pass.event_date)}  |  ${pass.city}`;
    ctx.fillText(metaLine, W / 2, titleY + (isStory ? 50 : 38));

    // Runner Photo Frame
    const frameX = isStory ? 120 : 250;
    const frameW = W - frameX * 2;
    const frameH = isStory ? 840 : 490;
    const frameY = isStory ? 390 : 258;

    ctx.save();
    roundRectPath(ctx, frameX, frameY, frameW, frameH, 36);
    ctx.fillStyle = "#0F313E";
    ctx.fill();
    ctx.clip();

    if (photoImg) {
      drawCoverImage(ctx, photoImg, frameX, frameY, frameW, frameH);
    } else {
      ctx.fillStyle = "#164252";
      ctx.fillRect(frameX, frameY, frameW, frameH);
      ctx.fillStyle = "#7CEEF2";
      ctx.font = '700 34px system-ui, -apple-system, sans-serif';
      ctx.fillText("Upload your photo", W / 2, frameY + frameH / 2 - 12);
      ctx.fillStyle = "#94A3B8";
      ctx.font = '500 24px system-ui, -apple-system, sans-serif';
      ctx.fillText("Stays private on your device", W / 2, frameY + frameH / 2 + 28);
    }
    ctx.restore();

    // Frame outline
    ctx.strokeStyle = "#4AE3E8";
    ctx.lineWidth = 6;
    roundRectPath(ctx, frameX, frameY, frameW, frameH, 36);
    ctx.stroke();

    // Category / Bib badge overlapping bottom of photo
    const isApproved = pass.status === "approved";
    const badgeLabel =
      isApproved && pass.bib_number
        ? `${pass.distance_label || pass.category_name}  ·  BIB #${pass.bib_number}`
        : `${pass.distance_label || pass.category_name}  ·  REGISTERED`;

    ctx.font = '800 30px system-ui, -apple-system, sans-serif';
    const badgeW = Math.min(W - pad * 2, ctx.measureText(badgeLabel).width + 72);
    const badgeH = 60;
    const badgeY = frameY + frameH - badgeH / 2;
    ctx.fillStyle = isApproved ? "#10B981" : "#F59E0B";
    roundRectPath(ctx, (W - badgeW) / 2, badgeY, badgeW, badgeH, 30);
    ctx.fill();
    ctx.fillStyle = "#04151E";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeLabel, W / 2, badgeY + badgeH / 2 + 1);
    ctx.textBaseline = "alphabetic";

    // Runner Name
    const nameY = frameY + frameH + (isStory ? 130 : 98);
    ctx.fillStyle = "#FFFFFF";
    const namePx = fitText(ctx, pass.full_name, W - pad * 2, isStory ? 68 : 54, "800", 30);
    ctx.font = `800 ${namePx}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(pass.full_name, W / 2, nameY);

    // Tagline
    const tagY = nameY + (isStory ? 68 : 48);
    ctx.fillStyle = "#7CEEF2";
    const cleanTag = tagline.trim() || "See you at the starting line!";
    const tagPx = fitText(ctx, cleanTag, W - pad * 2, isStory ? 40 : 30, "600", 20);
    ctx.font = `600 ${tagPx}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(cleanTag, W / 2, tagY);

    // Organizer & subtle platform credit
    const footY = H - (isStory ? 90 : 48);
    if (isStory) {
      ctx.fillStyle = "#CBD5E1";
      ctx.font = '600 28px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Hosted by ${pass.organizer_name}`, W / 2, footY - 56);
    }
    ctx.fillStyle = "#94A3B8";
    ctx.font = '600 24px system-ui, -apple-system, sans-serif';
    ctx.fillText("Register at reg.genxrunning.com", W / 2, footY);
  }, [format, photoImg, headline, tagline, pass]);

  useEffect(() => {
    renderCard();
  }, [renderCard]);

  const toBlob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      canvasRef.current?.toBlob((b) => resolve(b), "image/png");
    });

  const filename = `im-running-${pass.event_slug}-${pass.registration_code.toLowerCase()}-${format}.png`;

  const handleDownload = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const blob = await toBlob();
    if (!blob) return;
    const file = new File([blob], filename, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({
          title: `${pass.event_title} — ${headline}`,
          text: `${tagline} ${pass.event_title} (${formatEventDate(pass.event_date)})`,
          files: [file]
        });
        return;
      } catch {
        // User cancelled or share failed; fall back silently
      }
    }
    await handleDownload();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-abyss/80 p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-paper-200 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 bg-abyss text-white">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-track-300" />
            <div>
              <h3 className="font-display font-bold text-lg leading-tight">
                Create Your &ldquo;I&apos;m Running!&rdquo; Card
              </h3>
              <p className="text-[11px] text-slate-300">
                Processed privately in your browser. Zero upload to our server.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close card generator"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-petroleum-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
          {/* Preview */}
          <div className="flex flex-col items-center">
            <canvas
              ref={canvasRef}
              className={`rounded-xl border border-paper-200 shadow-sm bg-abyss ${
                format === "story"
                  ? "max-h-[420px] w-auto"
                  : "w-full max-w-[340px] h-auto"
              }`}
            />
          </div>

          {/* Controls */}
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Your Photo
              </label>
              <label className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-sm font-extrabold cursor-pointer transition-colors duration-150">
                <Camera className="w-4 h-4" />
                {photoImg ? "Change Photo" : "Upload Your Photo"}
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                2. Card Format
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormat("square")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors duration-150 ${
                    format === "square"
                      ? "bg-abyss text-track-300 border-abyss"
                      : "bg-paper-50 text-slate-700 border-paper-200 hover:border-slate-400"
                  }`}
                >
                  1:1 Feed Post
                </button>
                <button
                  type="button"
                  onClick={() => setFormat("story")}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors duration-150 ${
                    format === "story"
                      ? "bg-abyss text-track-300 border-abyss"
                      : "bg-paper-50 text-slate-700 border-paper-200 hover:border-slate-400"
                  }`}
                >
                  9:16 Story / Reel
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                3. Headline &amp; Good-Luck Message
              </label>
              <input
                type="text"
                maxLength={28}
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="I'M RUNNING!"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="text"
                maxLength={48}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                placeholder="See you at the starting line!"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            {error && (
              <p className="text-xs font-medium text-rose-700">{error}</p>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-abyss hover:bg-petroleum-900 text-white text-sm font-bold transition-colors duration-150"
              >
                <Download className="w-4 h-4" />
                Download PNG
              </button>
              {canShareFiles && (
                <button
                  type="button"
                  onClick={handleShare}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-sm font-semibold transition-colors duration-150"
                >
                  <Share2 className="w-4 h-4" />
                  Share to Social
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
