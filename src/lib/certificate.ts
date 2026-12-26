import QRCode from "qrcode";
import type {
  CertificateFieldConfig,
  CertificateLayout,
  CertificatePhotoConfig,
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
  },
  runner_photo: {
    enabled: false,
    x: 16,
    y: 50,
    sizePct: 16,
    shape: "circle",
    borderColor: "#0E7490",
    borderWidth: 6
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

  const defaultPhoto = DEFAULT_CERTIFICATE_LAYOUT.runner_photo!;
  const rawPhoto = (
    obj.runner_photo && typeof obj.runner_photo === "object"
      ? obj.runner_photo
      : {}
  ) as Partial<CertificatePhotoConfig>;
  const shape =
    rawPhoto.shape === "circle" ||
    rawPhoto.shape === "rounded" ||
    rawPhoto.shape === "square"
      ? rawPhoto.shape
      : defaultPhoto.shape;
  const runner_photo: CertificatePhotoConfig = {
    enabled:
      typeof rawPhoto.enabled === "boolean"
        ? rawPhoto.enabled
        : defaultPhoto.enabled,
    x: clamp(rawPhoto.x, 0, 100, defaultPhoto.x),
    y: clamp(rawPhoto.y, 0, 100, defaultPhoto.y),
    sizePct: clamp(rawPhoto.sizePct, 5, 45, defaultPhoto.sizePct),
    shape,
    borderColor:
      typeof rawPhoto.borderColor === "string" &&
      /^#[0-9a-fA-F]{3,8}$/.test(rawPhoto.borderColor.trim())
        ? rawPhoto.borderColor.trim()
        : defaultPhoto.borderColor,
    borderWidth: clamp(rawPhoto.borderWidth, 0, 32, defaultPhoto.borderWidth)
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
    qr_code,
    runner_photo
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

function tracePhotoShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  shape: CertificatePhotoConfig["shape"]
) {
  ctx.beginPath();
  if (shape === "circle") {
    ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  } else if (shape === "rounded") {
    const r = size * 0.14;
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + size - r, y);
    ctx.quadraticCurveTo(x + size, y, x + size, y + r);
    ctx.lineTo(x + size, y + size - r);
    ctx.quadraticCurveTo(x + size, y + size, x + size - r, y + size);
    ctx.lineTo(x + r, y + size);
    ctx.quadraticCurveTo(x, y + size, x, y + size - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
  } else {
    ctx.rect(x, y, size, size);
  }
  ctx.closePath();
}

export async function drawCertificateToCanvas(params: {
  canvas: HTMLCanvasElement;
  templateImage: HTMLImageElement;
  layout: CertificateLayout;
  data: CertificateRenderData;
  qrUrl?: string;
  runnerPhoto?: HTMLImageElement | null;
  drawPhotoPlaceholder?: boolean;
}): Promise<void> {
  const {
    canvas,
    templateImage,
    layout,
    data,
    qrUrl,
    runnerPhoto = null,
    drawPhotoPlaceholder = false
  } = params;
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

  // Draw optional runner photo frame (center-cropped cover fit)
  const photoCfg = layout.runner_photo;
  if (photoCfg?.enabled && (runnerPhoto || drawPhotoPlaceholder)) {
    const sizePx = Math.max(48, (photoCfg.sizePct / 100) * width);
    const fx = (photoCfg.x / 100) * width - sizePx / 2;
    const fy = (photoCfg.y / 100) * height - sizePx / 2;

    ctx.save();
    tracePhotoShape(ctx, fx, fy, sizePx, photoCfg.shape);
    ctx.clip();

    if (runnerPhoto) {
      // Object-cover center crop
      const nw = runnerPhoto.naturalWidth || runnerPhoto.width;
      const nh = runnerPhoto.naturalHeight || runnerPhoto.height;
      if (nw > 0 && nh > 0) {
        const imgAspect = nw / nh;
        let sx = 0;
        let sy = 0;
        let sw = nw;
        let sh = nh;
        if (imgAspect > 1) {
          sw = nh;
          sx = (nw - sw) / 2;
        } else if (imgAspect < 1) {
          sh = nw;
          sy = (nh - sh) / 2;
        }
        ctx.drawImage(runnerPhoto, sx, sy, sw, sh, fx, fy, sizePx, sizePx);
      }
    } else {
      // Preview placeholder avatar for /admin alignment
      ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
      ctx.fillRect(fx, fy, sizePx, sizePx);
      ctx.fillStyle = "rgba(15, 23, 42, 0.42)";
      const cx = fx + sizePx / 2;
      ctx.beginPath();
      ctx.arc(cx, fy + sizePx * 0.37, sizePx * 0.17, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, fy + sizePx * 0.88, sizePx * 0.32, Math.PI, 0, false);
      ctx.fill();
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.font = `bold ${Math.max(12, Math.round(sizePx * 0.11))}px ${fontFamily}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PHOTO", cx, fy + sizePx * 0.84);
    }
    ctx.restore();

    if (photoCfg.borderWidth > 0) {
      ctx.save();
      tracePhotoShape(ctx, fx, fy, sizePx, photoCfg.shape);
      ctx.strokeStyle = photoCfg.borderColor || "#0E7490";
      ctx.lineWidth = Math.max(1, photoCfg.borderWidth * scale);
      ctx.stroke();
      ctx.restore();
    }
  }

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
