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
import { useCallback, useEffect, useRef, useState } from "react";
import { getEventBySlug } from "@/lib/data-service";
import { formatEventDate, formatEventDateRange } from "@/lib/format";
import type { RacePassRecord } from "@/lib/types";

type AspectFormat = "square" | "story";
type CardTemplate = "poster" | "split" | "badge";

interface ColorTheme {
  id: string;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
}

const PRESET_THEMES: ColorTheme[] = [
  {
    id: "cyan",
    label: "Track Cyan",
    primary: "#04151E",
    secondary: "#0B3544",
    accent: "#4AE3E8"
  },
  {
    id: "sunrise",
    label: "Sunrise Gold",
    primary: "#1F1206",
    secondary: "#4A270B",
    accent: "#FBBF24"
  },
  {
    id: "coral",
    label: "Race Coral",
    primary: "#1F0A10",
    secondary: "#4C1426",
    accent: "#FB7185"
  },
  {
    id: "emerald",
    label: "Trail Green",
    primary: "#061D15",
    secondary: "#0D4231",
    accent: "#34D399"
  },
  {
    id: "royal",
    label: "Midnight Blue",
    primary: "#091026",
    secondary: "#172554",
    accent: "#60A5FA"
  }
];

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
  h: number,
  biasY = 0.25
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
    sy = (img.naturalHeight - sh) * biasY;
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

function drawContainImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  bgColor = "#04151E"
) {
  ctx.fillStyle = bgColor;
  ctx.fillRect(x, y, w, h);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width <= maxWidth) {
      current = next;
    } else {
      if (current) {
        lines.push(current);
        current = word;
      } else {
        lines.push(word);
        current = "";
      }
      if (lines.length === maxLines - 1) break;
    }
  }
  const usedWords = lines.join(" ").split(/\s+/).filter(Boolean).length;
  const remaining = words.slice(usedWords).join(" ");
  if (remaining) lines.push(remaining);
  return lines.slice(0, maxLines);
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  weight = "800",
  minSize = 20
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

function extractThemeFromImage(img: HTMLImageElement): ColorTheme | null {
  try {
    const sample = document.createElement("canvas");
    sample.width = 48;
    sample.height = 48;
    const sctx = sample.getContext("2d");
    if (!sctx) return null;
    sctx.drawImage(img, 0, 0, 48, 48);
    const data = sctx.getImageData(0, 0, 48, 48).data;

    let bestR = 74;
    let bestG = 227;
    let bestB = 232;
    let bestScore = -1;
    let avgR = 0;
    let avgG = 0;
    let avgB = 0;
    let count = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 180) continue;
      avgR += r;
      avgG += g;
      avgB += b;
      count++;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      // Favor vivid mid-to-bright colors for accent
      const score = sat * (1 - Math.abs(lum - 0.6));
      if (score > bestScore && lum > 0.28 && lum < 0.92) {
        bestScore = score;
        bestR = r;
        bestG = g;
        bestB = b;
      }
    }

    if (count === 0) return null;
    const baseR = Math.round((avgR / count) * 0.24);
    const baseG = Math.round((avgG / count) * 0.24);
    const baseB = Math.round((avgB / count) * 0.24);
    const secR = Math.min(255, Math.round(baseR * 1.9 + bestR * 0.18));
    const secG = Math.min(255, Math.round(baseG * 1.9 + bestG * 0.18));
    const secB = Math.min(255, Math.round(baseB * 1.9 + bestB * 0.18));

    const toHex = (n: number) =>
      Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0");

    return {
      id: "auto",
      label: "Event Colors",
      primary: `#${toHex(baseR)}${toHex(baseG)}${toHex(baseB)}`,
      secondary: `#${toHex(secR)}${toHex(secG)}${toHex(secB)}`,
      accent: `#${toHex(bestR)}${toHex(bestG)}${toHex(bestB)}`
    };
  } catch {
    return null;
  }
}

interface SpotlightSubmissionState {
  id: string;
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

  // Prefer WebP at 0.82 quality (~150-250 KB)
  const webp = await tryEncode("image/webp", 0.82);
  if (webp && webp.type === "image/webp" && webp.size <= MAX_SPOTLIGHT_BYTES) {
    return { blob: webp, ext: "webp" };
  }

  // Fallback to JPEG at 0.82 quality
  const jpg = await tryEncode("image/jpeg", 0.82);
  if (jpg && jpg.size <= MAX_SPOTLIGHT_BYTES) {
    return { blob: jpg, ext: "jpg" };
  }

  // Extra compression pass if photo is very detailed
  const jpgCompact = await tryEncode("image/jpeg", 0.68);
  if (jpgCompact && jpgCompact.size <= MAX_SPOTLIGHT_BYTES) {
    return { blob: jpgCompact, ext: "jpg" };
  }

  return null;
}

export function SendOffCardGenerator({
  pass,
  onClose
}: SendOffCardGeneratorProps) {
  const [format, setFormat] = useState<AspectFormat>("square");
  const [template, setTemplate] = useState<CardTemplate>("poster");
  const [photoImg, setPhotoImg] = useState<HTMLImageElement | null>(null);
  const [posterImg, setPosterImg] = useState<HTMLImageElement | null>(null);
  const [autoTheme, setAutoTheme] = useState<ColorTheme | null>(null);
  const [selectedThemeId, setSelectedThemeId] = useState<string>("auto");
  const [headline, setHeadline] = useState("I'M RUNNING!");
  const [tagline, setTagline] = useState("See you at the starting line!");
  const [error, setError] = useState("");
  const [canShareFiles, setCanShareFiles] = useState(false);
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
    setCanShareFiles(
      typeof navigator !== "undefined" &&
        typeof navigator.canShare === "function"
    );
  }, []);

  // Load existing spotlight status & server-side minor (< 18) eligibility
  useEffect(() => {
    if (!pass.registration_code || pass.registration_code.includes("•")) {
      return;
    }
    let cancelled = false;
    setSpotlightLoading(true);
    fetch(
      `/api/virtual/spotlight?code=${encodeURIComponent(pass.registration_code)}`,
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
  }, [pass.registration_code]);

  // Fetch event poster for backdrop & automatic event color matching
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const ev = await getEventBySlug(pass.event_slug);
        if (cancelled || !ev?.poster_url) return;
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          if (cancelled) return;
          setPosterImg(img);
          const extracted = extractThemeFromImage(img);
          if (extracted) {
            setAutoTheme(extracted);
            setSelectedThemeId("auto");
          }
        };
        img.src = ev.poster_url;
      } catch {
        // Non-blocking: fall back to preset colors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pass.event_slug]);

  const activeTheme: ColorTheme =
    selectedThemeId === "auto" && autoTheme
      ? autoTheme
      : PRESET_THEMES.find((t) => t.id === selectedThemeId) ??
        autoTheme ??
        PRESET_THEMES[0];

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

    const pad = 64;
    const isApproved = pass.status === "approved";
    const cleanHeadline = (headline.trim() || "I'M RUNNING!").toUpperCase();
    const cleanTag = tagline.trim() || "See you at the starting line!";
    const distanceText = pass.distance_label || pass.category_name;
    const displayDateText = formatEventDateRange({
      event_type: pass.event_type,
      event_date: pass.event_date,
      challenge_start_date: pass.challenge_start_date,
      challenge_end_date: pass.challenge_end_date
    });
    const bibOrStatus =
      isApproved && pass.bib_number
        ? `${distanceText}  ·  BIB #${pass.bib_number}`
        : `${distanceText}  ·  REGISTERED`;

    // 1. Background
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, activeTheme.primary);
    bgGrad.addColorStop(0.55, activeTheme.secondary);
    bgGrad.addColorStop(1, activeTheme.primary);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Event poster backdrop for Poster & Badge templates
    if (posterImg && (template === "poster" || template === "badge")) {
      ctx.save();
      ctx.globalAlpha = template === "poster" ? 0.36 : 0.2;
      ctx.filter = template === "poster" ? "blur(10px)" : "blur(18px)";
      drawCoverImage(ctx, posterImg, -24, -24, W + 48, H + 48, 0.5);
      ctx.restore();

      const overlay = ctx.createLinearGradient(0, 0, 0, H);
      overlay.addColorStop(0, "rgba(4, 15, 22, 0.72)");
      overlay.addColorStop(0.5, "rgba(4, 15, 22, 0.45)");
      overlay.addColorStop(1, "rgba(4, 15, 22, 0.88)");
      ctx.fillStyle = overlay;
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle dynamic diagonal track stripes
    ctx.save();
    ctx.fillStyle = activeTheme.accent;
    ctx.globalAlpha = 0.08;
    for (let i = -H; i < W + H; i += 190) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 48, 0);
      ctx.lineTo(i - 220, H);
      ctx.lineTo(i - 268, H);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Accent bars
    ctx.fillStyle = activeTheme.accent;
    ctx.fillRect(0, 0, W, 14);
    ctx.fillRect(0, H - 14, W, 14);

    if (template === "split") {
      // Split Race Bib layout
      const splitH = isStory ? 1120 : 620;

      // Top runner photo full-bleed
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 14, W, splitH);
      ctx.clip();
      if (photoImg) {
        drawCoverImage(ctx, photoImg, 0, 14, W, splitH, 0.22);
      } else {
        ctx.fillStyle = activeTheme.secondary;
        ctx.fillRect(0, 14, W, splitH);
        ctx.textAlign = "center";
        ctx.fillStyle = activeTheme.accent;
        ctx.font = '700 38px system-ui, -apple-system, sans-serif';
        ctx.fillText("Upload your photo", W / 2, splitH / 2);
      }
      // Bottom fade into info panel
      const fade = ctx.createLinearGradient(0, splitH - 180, 0, splitH + 14);
      fade.addColorStop(0, "rgba(4, 15, 22, 0)");
      fade.addColorStop(1, activeTheme.primary);
      ctx.fillStyle = fade;
      ctx.fillRect(0, splitH - 180, W, 194);
      ctx.restore();

      // Corner event poster emblem (contain fit so full poster is preserved)
      if (posterImg) {
        ctx.save();
        roundRectPath(ctx, 44, 48, 128, 128, 22);
        ctx.clip();
        drawContainImage(ctx, posterImg, 44, 48, 128, 128);
        ctx.restore();
        ctx.strokeStyle = activeTheme.accent;
        ctx.lineWidth = 4;
        roundRectPath(ctx, 44, 48, 128, 128, 22);
        ctx.stroke();
      }

      // Top-right headline pill
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      const pillW = Math.min(540, ctx.measureText(cleanHeadline).width + 64);
      ctx.fillStyle = activeTheme.accent;
      roundRectPath(ctx, W - pillW - 44, 58, pillW, 60, 30);
      ctx.fill();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#04151E";
      ctx.fillText(cleanHeadline, W - pillW / 2 - 44, 89);
      ctx.textBaseline = "alphabetic";

      // Bottom info card
      ctx.textAlign = "left";
      const infoTop = splitH + (isStory ? 84 : 46);
      ctx.fillStyle = activeTheme.accent;
      ctx.font = `800 ${isStory ? 34 : 26}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(bibOrStatus, pad, infoTop);

      ctx.fillStyle = "#FFFFFF";
      const namePx = fitText(ctx, pass.full_name, W - pad * 2, isStory ? 84 : 62, "800", 34);
      ctx.font = `800 ${namePx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(pass.full_name, pad, infoTop + (isStory ? 96 : 70));

      ctx.fillStyle = "#E2E8F0";
      const titlePx = fitText(ctx, pass.event_title, W - pad * 2, isStory ? 48 : 36, "700", 24);
      ctx.font = `700 ${titlePx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(pass.event_title, pad, infoTop + (isStory ? 164 : 122));

      ctx.fillStyle = "#94A3B8";
      ctx.font = `600 ${isStory ? 30 : 23}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(
        `${displayDateText}  |  ${pass.venue || pass.city}`,
        pad,
        infoTop + (isStory ? 216 : 164),
        W - pad * 2
      );

      if (isStory) {
        ctx.fillStyle = activeTheme.accent;
        const tagPx = fitText(ctx, cleanTag, W - pad * 2, 42, "600", 22);
        ctx.font = `600 ${tagPx}px system-ui, -apple-system, sans-serif`;
        ctx.fillText(cleanTag, pad, infoTop + 310);

        ctx.fillStyle = "#CBD5E1";
        ctx.font = '600 28px system-ui, -apple-system, sans-serif';
        ctx.fillText(`Hosted by ${pass.organizer_name}`, pad, H - 118);
      }

      ctx.fillStyle = "#94A3B8";
      ctx.font = '600 23px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        isStory
          ? "Register at reg.genxrunning.com"
          : `Hosted by ${pass.organizer_name}  ·  reg.genxrunning.com`,
        pad,
        H - (isStory ? 62 : 42)
      );
      return;
    }

    // Shared header for "poster" and "badge" templates
    ctx.textAlign = "center";
    const pillY = isStory ? 102 : 46;
    ctx.font = '800 32px system-ui, -apple-system, sans-serif';
    const pillW = Math.min(W - pad * 2, ctx.measureText(cleanHeadline).width + 84);
    const pillH = 62;
    ctx.fillStyle = activeTheme.accent;
    roundRectPath(ctx, (W - pillW) / 2, pillY, pillW, pillH, 31);
    ctx.fill();
    ctx.fillStyle = "#04151E";
    ctx.textBaseline = "middle";
    ctx.fillText(cleanHeadline, W / 2, pillY + pillH / 2 + 1);
    ctx.textBaseline = "alphabetic";

    // Event title & details
    const titleY = isStory ? 256 : 172;
    ctx.fillStyle = "#FFFFFF";
    const titlePx = fitText(ctx, pass.event_title, W - pad * 2, isStory ? 64 : 50, "800", 28);
    ctx.font = `800 ${titlePx}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(pass.event_title, W / 2, titleY);

    ctx.fillStyle = "#E2E8F0";
    ctx.font = `600 ${isStory ? 30 : 23}px system-ui, -apple-system, sans-serif`;
    ctx.fillText(
      `${displayDateText}  |  ${pass.city}`,
      W / 2,
      titleY + (isStory ? 46 : 34),
      W - pad * 2
    );

    if (template === "badge") {
      // Circular runner portrait
      const radius = isStory ? 340 : 215;
      const cx = W / 2;
      const cy = isStory ? 790 : 485;

      // Outer glowing ring
      ctx.save();
      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.clip();
      if (photoImg) {
        drawCoverImage(
          ctx,
          photoImg,
          cx - radius,
          cy - radius,
          radius * 2,
          radius * 2,
          0.2
        );
      } else {
        ctx.fillStyle = activeTheme.secondary;
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        ctx.fillStyle = activeTheme.accent;
        ctx.font = '700 32px system-ui, -apple-system, sans-serif';
        ctx.fillText("Upload your photo", cx, cy);
      }
      ctx.restore();

      // Overlapping mini poster badge on circle (contain fit preserves full poster)
      if (posterImg) {
        const bSize = isStory ? 136 : 96;
        const bx = cx + radius * 0.56;
        const by = cy - radius * 0.72;
        ctx.save();
        roundRectPath(ctx, bx - bSize / 2, by - bSize / 2, bSize, bSize, 22);
        ctx.clip();
        drawContainImage(ctx, posterImg, bx - bSize / 2, by - bSize / 2, bSize, bSize);
        ctx.restore();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 5;
        roundRectPath(ctx, bx - bSize / 2, by - bSize / 2, bSize, bSize, 22);
        ctx.stroke();
      }

      // Bib / distance pill
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      const badgeW = Math.min(W - pad * 2, ctx.measureText(bibOrStatus).width + 72);
      const badgeH = 60;
      const badgeY = cy + radius - 22;
      ctx.fillStyle = isApproved ? "#10B981" : activeTheme.accent;
      roundRectPath(ctx, (W - badgeW) / 2, badgeY, badgeW, badgeH, 30);
      ctx.fill();
      ctx.fillStyle = "#04151E";
      ctx.textBaseline = "middle";
      ctx.fillText(bibOrStatus, W / 2, badgeY + badgeH / 2 + 1);
      ctx.textBaseline = "alphabetic";

      const nameY = badgeY + (isStory ? 150 : 108);
      ctx.fillStyle = "#FFFFFF";
      const namePx = fitText(ctx, pass.full_name, W - pad * 2, isStory ? 70 : 52, "800", 28);
      ctx.font = `800 ${namePx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(pass.full_name, W / 2, nameY);

      ctx.fillStyle = activeTheme.accent;
      const tagPx = fitText(ctx, cleanTag, W - pad * 2, isStory ? 40 : 30, "600", 20);
      ctx.font = `600 ${tagPx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(cleanTag, W / 2, nameY + (isStory ? 62 : 44));
    } else {
      // Poster Backdrop template (default)
      const frameX = isStory ? 116 : 240;
      const frameW = W - frameX * 2;
      const frameH = isStory ? 860 : 495;
      const frameY = isStory ? 355 : 240;

      ctx.save();
      roundRectPath(ctx, frameX, frameY, frameW, frameH, 36);
      ctx.fillStyle = activeTheme.secondary;
      ctx.fill();
      ctx.clip();
      if (photoImg) {
        drawCoverImage(ctx, photoImg, frameX, frameY, frameW, frameH, 0.22);
      } else {
        ctx.fillStyle = activeTheme.accent;
        ctx.font = '700 34px system-ui, -apple-system, sans-serif';
        ctx.fillText("Upload your photo", W / 2, frameY + frameH / 2 - 12);
        ctx.fillStyle = "#CBD5E1";
        ctx.font = '500 24px system-ui, -apple-system, sans-serif';
        ctx.fillText("Stays private on your device", W / 2, frameY + frameH / 2 + 28);
      }
      ctx.restore();

      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 6;
      roundRectPath(ctx, frameX, frameY, frameW, frameH, 36);
      ctx.stroke();

      // Corner event poster emblem (contain fit preserves full poster framing)
      if (posterImg) {
        const eSize = isStory ? 128 : 96;
        const ex = frameX + frameW - eSize - 22;
        const ey = frameY + 22;
        ctx.save();
        roundRectPath(ctx, ex, ey, eSize, eSize, 20);
        ctx.clip();
        drawContainImage(ctx, posterImg, ex, ey, eSize, eSize);
        ctx.restore();
        ctx.strokeStyle = "#FFFFFF";
        ctx.lineWidth = 4;
        roundRectPath(ctx, ex, ey, eSize, eSize, 20);
        ctx.stroke();
      }

      // Bib / distance badge overlapping bottom
      ctx.font = '800 30px system-ui, -apple-system, sans-serif';
      const badgeW = Math.min(W - pad * 2, ctx.measureText(bibOrStatus).width + 72);
      const badgeH = 60;
      const badgeY = frameY + frameH - badgeH / 2;
      ctx.fillStyle = isApproved ? "#10B981" : activeTheme.accent;
      roundRectPath(ctx, (W - badgeW) / 2, badgeY, badgeW, badgeH, 30);
      ctx.fill();
      ctx.fillStyle = "#04151E";
      ctx.textBaseline = "middle";
      ctx.fillText(bibOrStatus, W / 2, badgeY + badgeH / 2 + 1);
      ctx.textBaseline = "alphabetic";

      const nameY = frameY + frameH + (isStory ? 132 : 98);
      ctx.fillStyle = "#FFFFFF";
      const namePx = fitText(ctx, pass.full_name, W - pad * 2, isStory ? 70 : 54, "800", 28);
      ctx.font = `800 ${namePx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(pass.full_name, W / 2, nameY);

      ctx.fillStyle = activeTheme.accent;
      const tagPx = fitText(ctx, cleanTag, W - pad * 2, isStory ? 40 : 30, "600", 20);
      ctx.font = `600 ${tagPx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(cleanTag, W / 2, nameY + (isStory ? 62 : 46));
    }

    // Footer organizer & subtle platform credit (safe horizontal padding >= 64px)
    const footY = H - (isStory ? 82 : 44);
    const footMaxW = W - pad * 2;
    ctx.fillStyle = "#CBD5E1";
    if (isStory) {
      const hostLine = `Hosted by ${pass.organizer_name}`;
      ctx.font = '600 26px system-ui, -apple-system, sans-serif';
      const noteText = (pass.gun_start_note ?? "").trim();
      const noteLines = noteText
        ? wrapTextLines(ctx, noteText, footMaxW, 2)
        : [];
      const lineStep = 34;
      const hostY = footY - 52 - noteLines.length * lineStep;
      const hostPx = fitText(ctx, hostLine, footMaxW, 26, "600", 18);
      ctx.font = `600 ${hostPx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(hostLine, W / 2, hostY, footMaxW);

      noteLines.forEach((line, idx) => {
        const lPx = fitText(ctx, line, footMaxW, 22, "500", 16);
        ctx.font = `500 ${lPx}px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = "#CBD5E1";
        ctx.fillText(line, W / 2, hostY + (idx + 1) * lineStep, footMaxW);
      });

      ctx.fillStyle = "#94A3B8";
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText("Register at reg.genxrunning.com", W / 2, footY, footMaxW);
    } else {
      const sqFoot = `Hosted by ${pass.organizer_name}  ·  reg.genxrunning.com`;
      const sqPx = fitText(ctx, sqFoot, footMaxW, 21, "600", 16);
      ctx.font = `600 ${sqPx}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(sqFoot, W / 2, footY, footMaxW);
    }
  }, [format, template, photoImg, posterImg, activeTheme, headline, tagline, pass]);

  useEffect(() => {
    renderCard();
  }, [renderCard]);

  const toBlob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      canvasRef.current?.toBlob((b) => resolve(b), "image/png");
    });

  const filename = `im-running-${pass.event_slug}-${pass.registration_code.toLowerCase()}-${template}-${format}.png`;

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
          text: `${tagline} ${pass.event_title} (${formatEventDateRange({
            event_type: pass.event_type,
            event_date: pass.event_date,
            challenge_start_date: pass.challenge_start_date,
            challenge_end_date: pass.challenge_end_date
          })})`,
          files: [file]
        });
        return;
      } catch {
        // User cancelled or share failed
      }
    }
    await handleDownload();
  };

  const handleSubmitSpotlight = async () => {
    if (!canvasRef.current) return;
    if (!photoImg) {
      setSpotlightError("Please add your photo first before submitting for Spotlight.");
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
          "Could not compress card under 500 KB. Try a simpler photo or card style."
        );
      }
      const fd = new FormData();
      fd.append("registration_code", pass.registration_code);
      fd.append("consent", "true");
      if (socialHandle.trim()) {
        fd.append("social_handle", socialHandle.trim().slice(0, 60));
      }
      fd.append(
        "file",
        new File([encoded.blob], `spotlight.${encoded.ext}`, {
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
        throw new Error(json.error || "Could not submit card for spotlight.");
      }
      setSpotlightSubmission(json.submission);
      setSpotlightConsent(false);
      setSpotlightMessage(
        "Submitted! Our team will review your card for an official spotlight post."
      );
    } catch (err) {
      setSpotlightError(
        err instanceof Error ? err.message : "Could not submit spotlight card."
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
        body: JSON.stringify({ registration_code: pass.registration_code })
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
        "Consent withdrawn and your stored spotlight image has been deleted."
      );
    } catch (err) {
      setSpotlightError(
        err instanceof Error ? err.message : "Could not withdraw consent."
      );
    } finally {
      setSpotlightBusy(null);
    }
  };

  const swatches = autoTheme ? [autoTheme, ...PRESET_THEMES] : PRESET_THEMES;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-abyss/80 p-3 sm:p-6 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl bg-white border border-paper-200 shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between px-5 py-4 bg-abyss text-white">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-track-300" />
            <div>
              <h3 className="font-display font-bold text-lg leading-tight">
                Create Your &ldquo;I&apos;m Running!&rdquo; Card
              </h3>
              <p className="text-[11px] text-slate-300">
                Uses the event&apos;s poster &amp; colors automatically. Your
                photo stays private on your device.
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
          <div className="flex flex-col items-center">
            <canvas
              ref={canvasRef}
              className={`rounded-xl border border-paper-200 shadow-sm bg-abyss ${
                format === "story"
                  ? "max-h-[440px] w-auto"
                  : "w-full max-w-[360px] h-auto"
              }`}
            />
          </div>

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
                2. Card Style
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "poster", label: "Poster" },
                    { id: "split", label: "Split Bib" },
                    { id: "badge", label: "Badge" }
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTemplate(item.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border transition-colors duration-150 ${
                      template === item.id
                        ? "bg-abyss text-track-300 border-abyss"
                        : "bg-paper-50 text-slate-700 border-paper-200 hover:border-slate-400"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                3. Event Colors
              </label>
              <div className="flex flex-wrap gap-2">
                {swatches.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    title={t.label}
                    onClick={() => setSelectedThemeId(t.id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors duration-150 ${
                      activeTheme.id === t.id
                        ? "border-abyss bg-slate-100 text-slate-900"
                        : "border-paper-200 bg-white text-slate-600 hover:border-slate-400"
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full border border-slate-300"
                      style={{ backgroundColor: t.accent }}
                    />
                    {t.id === "auto" ? "Event Auto" : t.label.split(" ")[0]}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                4. Format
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
                5. Headline &amp; Good-Luck Message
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

            {/* Optional RA 10173 Spotlight Opt-In (never required for Download PNG) */}
            {!pass.registration_code.includes("•") && (
              <div className="rounded-xl border border-slate-200 bg-paper-50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  Feature My &ldquo;I&apos;m Running!&rdquo; Card (Optional)
                </div>

                {spotlightLoading ? (
                  <p className="text-[11px] text-slate-500">
                    Checking spotlight eligibility…
                  </p>
                ) : spotlightIsMinor ? (
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Spotlight submissions are disabled for participants under 18 without written parent/guardian consent.
                  </p>
                ) : spotlightSubmission &&
                  spotlightSubmission.status === "pending" ? (
                  <div className="space-y-2">
                    <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-2 text-[11px] text-emerald-900">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">Submitted for Spotlight Review</p>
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
                        Allow GEN-X RUNNING to feature this &apos;I&apos;m Running!&apos; card on its official Facebook/Instagram pages for this event (optional — you may withdraw anytime via hello@genxrunning.com or on /pass).
                      </span>
                    </label>

                    {spotlightConsent && (
                      <div className="space-y-2 pl-6">
                        {!photoImg && (
                          <p className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-[11px] font-semibold text-amber-900">
                            Add your photo above before submitting for Spotlight (Download PNG still works without a photo).
                          </p>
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
                          disabled={spotlightBusy !== null || !photoImg}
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
      </div>
    </div>
  );
}
