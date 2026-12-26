import QRCode from "qrcode";
import type {
  CertificateFieldConfig,
  CertificateLayout,
  CertificateQrConfig,
  CertificateTextFieldKey
} from "./types";

export const REFERENCE_CERT_WIDTH = 1920;

export const CERTIFICATE_TEXT_FIELDS: Array<{
  key: CertificateTextFieldKey;
  label: string;
  sample: string;
  hasMaxWidth?: boolean;
}> = [
  {
    key: "runner_name",
    label: "Runner Name",
    sample: "Juan Dela Cruz",
    hasMaxWidth: true
  },
  {
    key: "category_distance",
    label: "Category & Distance",
    sample: "100K Strong · 100.24 km"
  },
  {
    key: "elapsed_time",
    label: "Elapsed Time",
    sample: "09:42:15"
  },
  {
    key: "avg_pace",
    label: "Average Pace",
    sample: "5:48 /km"
  },
  {
    key: "completion_date",
    label: "Completion Date",
    sample: "Jan 28, 2027"
  },
  {
    key: "bib_code",
    label: "E-Bib & Code",
    sample: "NY100K-001 · GENX-DEMO01"
  }
];

export const DEFAULT_CERTIFICATE_LAYOUT: CertificateLayout = {
  runner_name: {
    enabled: true,
    x: 50,
    y: 46,
    fontSize: 82,
    color: "#0F172A",
    align: "center",
    weight: "bold",
    maxWidthPct: 78
  },
  category_distance: {
    enabled: true,
    x: 50,
    y: 57,
    fontSize: 40,
    color: "#0E7490",
    align: "center",
    weight: "bold"
  },
  elapsed_time: {
    enabled: true,
    x: 34,
    y: 67,
    fontSize: 32,
    color: "#1E293B",
    align: "center",
    weight: "bold"
  },
  avg_pace: {
    enabled: true,
    x: 50,
    y: 67,
    fontSize: 32,
    color: "#1E293B",
    align: "center",
    weight: "bold"
  },
  completion_date: {
    enabled: true,
    x: 66,
    y: 67,
    fontSize: 32,
    color: "#1E293B",
    align: "center",
    weight: "normal"
  },
  bib_code: {
    enabled: true,
    x: 50,
    y: 78,
    fontSize: 26,
    color: "#475569",
    align: "center",
    weight: "normal"
  },
  qr_code: {
    enabled: true,
    x: 90,
    y: 84,
    sizePct: 9
  }
};

export interface CertificateRenderData {
  runner_name: string;
  category_distance: string;
  elapsed_time: string;
  avg_pace: string;
  completion_date: string;
  bib_code: string;
}

export const SAMPLE_CERTIFICATE_DATA: CertificateRenderData = {
  runner_name: "Juan Dela Cruz",
  category_distance: "100K Strong · 100.24 km",
  elapsed_time: "09:42:15",
  avg_pace: "5:48 /km",
  completion_date: "Jan 28, 2027",
  bib_code: "NY100K-001 · GENX-DEMO01"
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
    fontSize: clamp(obj.fontSize, 8, 220, fallback.fontSize),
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

export function normalizeCertificateLayout(raw: unknown): CertificateLayout {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawQr = (
    obj.qr_code && typeof obj.qr_code === "object" ? obj.qr_code : {}
  ) as Partial<CertificateQrConfig>;
  const qr_code: CertificateQrConfig = {
    enabled:
      typeof rawQr.enabled === "boolean"
        ? rawQr.enabled
        : DEFAULT_CERTIFICATE_LAYOUT.qr_code.enabled,
    x: clamp(rawQr.x, 0, 100, DEFAULT_CERTIFICATE_LAYOUT.qr_code.x),
    y: clamp(rawQr.y, 0, 100, DEFAULT_CERTIFICATE_LAYOUT.qr_code.y),
    sizePct: clamp(rawQr.sizePct, 3, 25, DEFAULT_CERTIFICATE_LAYOUT.qr_code.sizePct)
  };

  return {
    runner_name: normalizeTextField(
      obj.runner_name,
      DEFAULT_CERTIFICATE_LAYOUT.runner_name
    ),
    category_distance: normalizeTextField(
      obj.category_distance,
      DEFAULT_CERTIFICATE_LAYOUT.category_distance
    ),
    elapsed_time: normalizeTextField(
      obj.elapsed_time,
      DEFAULT_CERTIFICATE_LAYOUT.elapsed_time
    ),
    avg_pace: normalizeTextField(
      obj.avg_pace,
      DEFAULT_CERTIFICATE_LAYOUT.avg_pace
    ),
    completion_date: normalizeTextField(
      obj.completion_date,
      DEFAULT_CERTIFICATE_LAYOUT.completion_date
    ),
    bib_code: normalizeTextField(
      obj.bib_code,
      DEFAULT_CERTIFICATE_LAYOUT.bib_code
    ),
    qr_code
  };
}

/**
 * Fetches the template image as a Blob URL so drawing onto HTML5 <canvas> and
 * calling toDataURL/toBlob never fails with a tainted-canvas SecurityError.
 */
export async function loadCertificateImage(
  url: string
): Promise<{ img: HTMLImageElement; revoke?: () => void }> {
  try {
    const res = await fetch(url, { mode: "cors", cache: "no-store" });
    if (res.ok) {
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Could not decode certificate image."));
        el.src = objectUrl;
      });
      return { img, revoke: () => URL.revokeObjectURL(objectUrl) };
    }
  } catch {
    // Fallback to direct crossOrigin anonymous load
  }

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = "anonymous";
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(new Error("Could not load certificate template image."));
    el.src = url;
  });
  return { img };
}

function getCanvasFontFamily(): string {
  if (typeof window !== "undefined") {
    const bodyFont = window.getComputedStyle(document.body).fontFamily;
    if (bodyFont) return bodyFont;
  }
  return 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
}

export async function drawCertificateToCanvas(params: {
  canvas: HTMLCanvasElement;
  templateImage: HTMLImageElement;
  layout: CertificateLayout;
  data: CertificateRenderData;
  qrUrl?: string;
}): Promise<void> {
  const { canvas, templateImage, layout, data, qrUrl } = params;
  const width = templateImage.naturalWidth || templateImage.width || REFERENCE_CERT_WIDTH;
  const height = templateImage.naturalHeight || templateImage.height || 1080;

  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (typeof document !== "undefined" && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading failures
    }
  }

  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(templateImage, 0, 0, width, height);

  const fontFamily = getCanvasFontFamily();
  const scale = width / REFERENCE_CERT_WIDTH;

  for (const fieldDef of CERTIFICATE_TEXT_FIELDS) {
    const cfg = layout[fieldDef.key];
    if (!cfg || !cfg.enabled) continue;
    const text = String(data[fieldDef.key] ?? "").trim();
    if (!text) continue;

    let pxSize = Math.max(8, cfg.fontSize * scale);
    ctx.font = `${cfg.weight} ${pxSize}px ${fontFamily}`;

    if (fieldDef.key === "runner_name" && cfg.maxWidthPct) {
      const maxWidthPx = (cfg.maxWidthPct / 100) * width;
      let measured = ctx.measureText(text).width;
      const minPx = Math.max(12, pxSize * 0.42);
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
