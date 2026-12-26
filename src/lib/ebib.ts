import QRCode from "qrcode";
import { loadCertificateImage } from "./certificate";
import type {
  CertificateFieldConfig,
  CertificateQrConfig,
  EbibLayout,
  EbibTextFieldKey
} from "./types";

export const REFERENCE_EBIB_WIDTH = 1600;

export const EBIB_TEXT_FIELDS: Array<{
  key: EbibTextFieldKey;
  label: string;
  sample: string;
  hasMaxWidth?: boolean;
}> = [
  {
    key: "bib_number",
    label: "E-Bib #",
    sample: "NY100K-001",
    hasMaxWidth: true
  },
  {
    key: "runner_name",
    label: "Runner Name",
    sample: "Juan Dela Cruz",
    hasMaxWidth: true
  },
  {
    key: "category_label",
    label: "Category",
    sample: "100K Strong"
  },
  {
    key: "event_title",
    label: "Event Title",
    sample: "New Year, New Me 2027"
  },
  {
    key: "reg_code",
    label: "Reg Code",
    sample: "GENX-DEMO01"
  }
];

export const DEFAULT_EBIB_LAYOUT: EbibLayout = {
  bib_number: {
    enabled: true,
    x: 50,
    y: 48,
    fontSize: 168,
    color: "#04151E",
    align: "center",
    weight: "bold",
    maxWidthPct: 86
  },
  runner_name: {
    enabled: true,
    x: 50,
    y: 68,
    fontSize: 56,
    color: "#0F172A",
    align: "center",
    weight: "bold",
    maxWidthPct: 80
  },
  category_label: {
    enabled: true,
    x: 50,
    y: 78,
    fontSize: 38,
    color: "#0E7490",
    align: "center",
    weight: "bold"
  },
  event_title: {
    enabled: true,
    x: 50,
    y: 22,
    fontSize: 44,
    color: "#0F172A",
    align: "center",
    weight: "bold"
  },
  reg_code: {
    enabled: true,
    x: 50,
    y: 88,
    fontSize: 24,
    color: "#475569",
    align: "center",
    weight: "normal"
  },
  qr_code: {
    enabled: true,
    x: 89,
    y: 82,
    sizePct: 10
  }
};

export interface EbibRenderData {
  bib_number: string;
  runner_name: string;
  category_label: string;
  event_title: string;
  reg_code: string;
}

export const SAMPLE_EBIB_DATA: EbibRenderData = {
  bib_number: "NY100K-001",
  runner_name: "Juan Dela Cruz",
  category_label: "100K Strong",
  event_title: "New Year, New Me 2027",
  reg_code: "GENX-DEMO01"
};

function clamp(num: unknown, min: number, max: number, fallback: number): number {
  const n = typeof num === "number" ? num : Number(num);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function normalizeTextField(
  raw: unknown,
  fallback: CertificateFieldConfig
): CertificateFieldConfig {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Partial<CertificateFieldConfig>;
  const align =
    obj.align === "left" || obj.align === "right" || obj.align === "center"
      ? obj.align
      : fallback.align;
  const weight =
    obj.weight === "normal" || obj.weight === "bold"
      ? obj.weight
      : fallback.weight;
  return {
    enabled: typeof obj.enabled === "boolean" ? obj.enabled : fallback.enabled,
    x: clamp(obj.x, 0, 100, fallback.x),
    y: clamp(obj.y, 0, 100, fallback.y),
    fontSize: clamp(obj.fontSize, 8, 320, fallback.fontSize),
    color:
      typeof obj.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(obj.color.trim())
        ? obj.color.trim()
        : fallback.color,
    align,
    weight,
    ...(fallback.maxWidthPct !== undefined
      ? { maxWidthPct: clamp(obj.maxWidthPct, 20, 98, fallback.maxWidthPct) }
      : {})
  };
}

export function normalizeEbibLayout(raw: unknown): EbibLayout {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawQr = (
    obj.qr_code && typeof obj.qr_code === "object" ? obj.qr_code : {}
  ) as Partial<CertificateQrConfig>;
  const qr_code: CertificateQrConfig = {
    enabled:
      typeof rawQr.enabled === "boolean"
        ? rawQr.enabled
        : DEFAULT_EBIB_LAYOUT.qr_code.enabled,
    x: clamp(rawQr.x, 0, 100, DEFAULT_EBIB_LAYOUT.qr_code.x),
    y: clamp(rawQr.y, 0, 100, DEFAULT_EBIB_LAYOUT.qr_code.y),
    sizePct: clamp(rawQr.sizePct, 3, 25, DEFAULT_EBIB_LAYOUT.qr_code.sizePct)
  };

  return {
    bib_number: normalizeTextField(obj.bib_number, DEFAULT_EBIB_LAYOUT.bib_number),
    runner_name: normalizeTextField(obj.runner_name, DEFAULT_EBIB_LAYOUT.runner_name),
    category_label: normalizeTextField(
      obj.category_label,
      DEFAULT_EBIB_LAYOUT.category_label
    ),
    event_title: normalizeTextField(obj.event_title, DEFAULT_EBIB_LAYOUT.event_title),
    reg_code: normalizeTextField(obj.reg_code, DEFAULT_EBIB_LAYOUT.reg_code),
    qr_code
  };
}

function getCanvasFontFamily(): string {
  if (typeof window !== "undefined") {
    const bodyFont = window.getComputedStyle(document.body).fontFamily;
    if (bodyFont) return bodyFont;
  }
  return 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
}

export async function loadEbibImage(url: string) {
  return loadCertificateImage(url);
}

export async function drawEbibToCanvas(params: {
  canvas: HTMLCanvasElement;
  templateImage: HTMLImageElement;
  layout: EbibLayout;
  data: EbibRenderData;
  qrUrl?: string;
}): Promise<void> {
  const { canvas, templateImage, layout, data, qrUrl } = params;
  const width = templateImage.naturalWidth || templateImage.width || REFERENCE_EBIB_WIDTH;
  const height = templateImage.naturalHeight || templateImage.height || 1000;

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(templateImage, 0, 0, width, height);

  const fontFamily = getCanvasFontFamily();
  const scale = width / REFERENCE_EBIB_WIDTH;

  for (const fieldDef of EBIB_TEXT_FIELDS) {
    const cfg = layout[fieldDef.key];
    if (!cfg || !cfg.enabled) continue;
    const text = String(data[fieldDef.key] ?? "").trim();
    if (!text) continue;

    let pxSize = Math.max(8, cfg.fontSize * scale);
    ctx.font = `${cfg.weight} ${pxSize}px ${fontFamily}`;

    if (cfg.maxWidthPct) {
      const maxWidthPx = (cfg.maxWidthPct / 100) * width;
      let measured = ctx.measureText(text).width;
      const minPx = Math.max(12, pxSize * 0.35);
      while (measured > maxWidthPx && pxSize > minPx) {
        pxSize -= Math.max(1, pxSize * 0.04);
        ctx.font = `${cfg.weight} ${pxSize}px ${fontFamily}`;
        measured = ctx.measureText(text).width;
      }
    }

    ctx.fillStyle = cfg.color;
    ctx.textAlign = cfg.align;
    ctx.textBaseline = "middle";
    ctx.fillText(text, (cfg.x / 100) * width, (cfg.y / 100) * height);
  }

  if (layout.qr_code?.enabled && qrUrl) {
    try {
      const qrSizePx = Math.max(36, Math.round((layout.qr_code.sizePct / 100) * width));
      const qrDataUrl = await QRCode.toDataURL(qrUrl, {
        width: qrSizePx,
        margin: 1,
        errorCorrectionLevel: "M",
        color: {
          dark: "#0F172A",
          light: "#FFFFFF"
        }
      });
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = qrDataUrl;
      });
      const cx = (layout.qr_code.x / 100) * width;
      const cy = (layout.qr_code.y / 100) * height;
      const pad = Math.max(4, Math.round(qrSizePx * 0.05));
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(
        cx - qrSizePx / 2 - pad,
        cy - qrSizePx / 2 - pad,
        qrSizePx + pad * 2,
        qrSizePx + pad * 2
      );
      ctx.drawImage(qrImg, cx - qrSizePx / 2, cy - qrSizePx / 2, qrSizePx, qrSizePx);
    } catch {
      // skip QR if generation fails
    }
  }
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(w / iw, h / ih);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (iw - sw) / 2;
  const sy = (ih - sh) / 2;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/**
 * Clean built-in Digital E-Bib fallback when no custom template is uploaded.
 * Optionally blends the event poster softly into the header and bib body.
 */
export async function drawDefaultEbibToCanvas(params: {
  canvas: HTMLCanvasElement;
  data: EbibRenderData;
  organizerName?: string;
  qrUrl?: string;
  posterImage?: HTMLImageElement | null;
}): Promise<void> {
  const {
    canvas,
    data,
    organizerName = "GEN-X RUNNING",
    qrUrl,
    posterImage
  } = params;
  const W = 1600;
  const H = 1000;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const fontFamily = getCanvasFontFamily();

  // White bib body
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, W, H);

  // Subtle blurred poster tint behind white bib body (keeps bib number super crisp)
  if (posterImage) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 254, W, H - 254);
    ctx.clip();
    ctx.globalAlpha = 0.08;
    ctx.filter = "blur(20px)";
    drawCover(ctx, posterImage, -30, 234, W + 60, H - 214);
    ctx.restore();
  }

  // Top dark header strip
  ctx.fillStyle = "#04151E";
  ctx.fillRect(0, 0, W, 240);

  if (posterImage) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, 240);
    ctx.clip();
    ctx.globalAlpha = 0.42;
    ctx.filter = "blur(10px)";
    drawCover(ctx, posterImage, -24, -24, W + 48, 288);
    ctx.restore();

    const headerOverlay = ctx.createLinearGradient(0, 0, W, 0);
    headerOverlay.addColorStop(0, "rgba(4, 21, 30, 0.88)");
    headerOverlay.addColorStop(0.5, "rgba(4, 21, 30, 0.72)");
    headerOverlay.addColorStop(1, "rgba(4, 21, 30, 0.88)");
    ctx.fillStyle = headerOverlay;
    ctx.fillRect(0, 0, W, 240);

    // Small rounded event poster emblem in header left
    const px = 116;
    const py = 52;
    const pSize = 136;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px, py, pSize, pSize, 18);
    ctx.clip();
    drawCover(ctx, posterImage, px, py, pSize, pSize);
    ctx.restore();
    ctx.strokeStyle = "rgba(74, 227, 232, 0.65)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(px, py, pSize, pSize, 18);
    ctx.stroke();
  }

  ctx.fillStyle = "#4AE3E8";
  ctx.fillRect(0, 240, W, 14);

  // Outer bib border
  ctx.strokeStyle = "#CBD5E1";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, W - 8, H - 8);

  // Corner pin holes
  ctx.fillStyle = "#E2E8F0";
  for (const [hx, hy] of [
    [68, 68],
    [W - 68, 68],
    [68, H - 68],
    [W - 68, H - 68]
  ]) {
    ctx.beginPath();
    ctx.arc(hx, hy, 18, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#4AE3E8";
  ctx.font = `bold 28px ${fontFamily}`;
  ctx.fillText("OFFICIAL VIRTUAL RUN E-BIB", W / 2, 86);

  ctx.fillStyle = "#FFFFFF";
  let titleSize = 54;
  ctx.font = `bold ${titleSize}px ${fontFamily}`;
  while (ctx.measureText(data.event_title).width > W - 260 && titleSize > 28) {
    titleSize -= 2;
    ctx.font = `bold ${titleSize}px ${fontFamily}`;
  }
  ctx.fillText(data.event_title, W / 2, 162);

  // Giant Bib Number
  const bibText = data.bib_number || data.reg_code;
  let bibSize = 196;
  ctx.font = `bold ${bibSize}px ${fontFamily}`;
  while (ctx.measureText(bibText).width > W - 220 && bibSize > 72) {
    bibSize -= 6;
    ctx.font = `bold ${bibSize}px ${fontFamily}`;
  }
  ctx.fillStyle = "#04151E";
  ctx.fillText(bibText, W / 2, 480);

  // Category pill
  ctx.fillStyle = "#0E7490";
  ctx.font = `bold 42px ${fontFamily}`;
  ctx.fillText(data.category_label.toUpperCase(), W / 2, 650);

  // Runner Name
  let nameSize = 56;
  ctx.font = `bold ${nameSize}px ${fontFamily}`;
  while (ctx.measureText(data.runner_name.toUpperCase()).width > W - 260 && nameSize > 26) {
    nameSize -= 2;
    ctx.font = `bold ${nameSize}px ${fontFamily}`;
  }
  ctx.fillStyle = "#0F172A";
  ctx.fillText(data.runner_name.toUpperCase(), W / 2, 745);

  // Footer
  ctx.fillStyle = "#64748B";
  ctx.font = `normal 26px ${fontFamily}`;
  ctx.fillText(`${data.reg_code}  •  ${organizerName}  •  GenX-Racereg`, W / 2, 910);

  if (qrUrl) {
    try {
      const qrSize = 150;
      const qrDataUrl = await QRCode.toDataURL(qrUrl, {
        width: qrSize,
        margin: 1,
        errorCorrectionLevel: "M",
        color: { dark: "#0F172A", light: "#FFFFFF" }
      });
      const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = qrDataUrl;
      });
      ctx.drawImage(qrImg, W - qrSize - 110, H - qrSize - 70, qrSize, qrSize);
    } catch {
      // skip QR if generation fails
    }
  }
}
