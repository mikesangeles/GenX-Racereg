export interface CompressedImageResult {
  blob: Blob;
  file: File;
  dataUrl: string;
  contentType: string;
  extension: string;
  sizeBytes: number;
  didCompress: boolean;
}

export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
  mimeType?: "image/jpeg" | "image/webp" | "image/png";
  fallbackMimeType?: "image/jpeg" | "image/png";
  preserveTransparency?: boolean;
  /** If set, skip re-encoding when the image width is <= this value */
  onlyIfWiderThan?: number;
  includeDataUrl?: boolean;
}

export const RECEIPT_PROOF_PRESET: CompressImageOptions = {
  maxDimension: 1280,
  quality: 0.78,
  mimeType: "image/jpeg",
  fallbackMimeType: "image/jpeg",
  preserveTransparency: false
};

export const RUN_PROOF_PRESET: CompressImageOptions = {
  maxDimension: 1280,
  quality: 0.82,
  mimeType: "image/webp",
  fallbackMimeType: "image/png",
  preserveTransparency: true
};

export const PUBLIC_ASSET_PRESET: CompressImageOptions = {
  maxDimension: 1600,
  quality: 0.85,
  mimeType: "image/webp",
  fallbackMimeType: "image/jpeg",
  preserveTransparency: false
};

export const TEMPLATE_PRESET: CompressImageOptions = {
  maxDimension: 2000,
  quality: 0.9,
  mimeType: "image/png",
  fallbackMimeType: "image/png",
  preserveTransparency: true,
  onlyIfWiderThan: 2000
};

function extForMime(mime: string, fallbackName?: string): string {
  if (mime === "image/webp") return "webp";
  if (mime === "image/png") return "png";
  if (mime === "image/jpeg") return "jpg";
  const match = fallbackName?.match(/\.([a-z0-9]+)$/i);
  return match?.[1]?.toLowerCase() || "jpg";
}

function replaceExt(filename: string, ext: string): string {
  const base = filename.replace(/\.[^.]+$/, "") || "upload";
  return `${base}.${ext}`;
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Could not encode compressed image."));
      }
    };
    reader.onerror = () => reject(new Error("Failed reading compressed image."));
    reader.readAsDataURL(blob);
  });
}

async function decodeImage(
  file: File
): Promise<{ source: CanvasImageSource; width: number; height: number; cleanup: () => void }> {
  // Prefer createImageBitmap when available (handles EXIF orientation cleanly in modern browsers)
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close();
          } catch {
            // Ignore
          }
        }
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(url)
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(
        new Error(
          "Could not decode image file. Please upload a JPG, PNG, or WebP screenshot."
        )
      );
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((output) => resolve(output), mimeType, quality);
    } catch {
      resolve(null);
    }
  });
}

async function originalResult(
  file: File,
  includeDataUrl: boolean
): Promise<CompressedImageResult> {
  const mime = file.type || "image/jpeg";
  return {
    blob: file,
    file,
    dataUrl: includeDataUrl ? await readBlobAsDataUrl(file).catch(() => "") : "",
    contentType: mime,
    extension: extForMime(mime, file.name),
    sizeBytes: file.size,
    didCompress: false
  };
}

/**
 * Reusable client-side HTML5 <canvas> image compressor.
 * - Preserves aspect ratio (never crops or distorts)
 * - Gracefully falls back to the original file if decoding/encoding fails
 *   or if the compressed output is larger than the original file.
 */
export async function compressImage(
  file: File,
  options: CompressImageOptions = {}
): Promise<CompressedImageResult> {
  const {
    maxDimension = 1280,
    quality = 0.78,
    mimeType = "image/jpeg",
    fallbackMimeType = "image/jpeg",
    preserveTransparency = false,
    onlyIfWiderThan,
    includeDataUrl = false
  } = options;

  if (!file.type || !file.type.startsWith("image/")) {
    return originalResult(file, includeDataUrl);
  }

  let decoded: Awaited<ReturnType<typeof decodeImage>> | null = null;
  try {
    decoded = await decodeImage(file);
    const { source, width: srcWidth, height: srcHeight } = decoded;

    // For templates: leave untouched if already <= onlyIfWiderThan px wide
    if (onlyIfWiderThan && srcWidth <= onlyIfWiderThan) {
      return originalResult(file, includeDataUrl);
    }

    const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight, 1));
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return originalResult(file, includeDataUrl);
    }

    if (!preserveTransparency) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }
    ctx.drawImage(source, 0, 0, targetWidth, targetHeight);

    // Guard against mobile/in-app browser canvas bugs where drawImage silently
    // leaves a blank solid-white canvas after filling #ffffff.
    if (!preserveTransparency && targetWidth >= 16 && targetHeight >= 16) {
      try {
        let allWhite = true;
        const steps = 5;
        outer: for (let gx = 1; gx <= steps; gx += 1) {
          const x = Math.min(
            targetWidth - 1,
            Math.floor((targetWidth * gx) / (steps + 1))
          );
          for (let gy = 1; gy <= steps; gy += 1) {
            const y = Math.min(
              targetHeight - 1,
              Math.floor((targetHeight * gy) / (steps + 1))
            );
            const [r, g, b] = ctx.getImageData(x, y, 1, 1).data;
            if (r < 252 || g < 252 || b < 252) {
              allWhite = false;
              break outer;
            }
          }
        }
        if (allWhite) {
          return originalResult(file, includeDataUrl);
        }
      } catch {
        // Ignore readback errors and continue normal compression
      }
    }

    let blob = await canvasToBlob(canvas, mimeType, quality);
    let actualMime = blob?.type || mimeType;

    // Fallback when browser does not support requested encoder (e.g. WebP)
    if (!blob || (mimeType === "image/webp" && actualMime !== "image/webp")) {
      blob = await canvasToBlob(canvas, fallbackMimeType, quality);
      actualMime = blob?.type || fallbackMimeType;
    }

    if (!blob || blob.size === 0 || blob.size >= file.size) {
      return originalResult(file, includeDataUrl);
    }

    const ext = extForMime(actualMime, file.name);
    const compressedFile = new File([blob], replaceExt(file.name, ext), {
      type: actualMime,
      lastModified: Date.now()
    });

    return {
      blob,
      file: compressedFile,
      dataUrl: includeDataUrl ? await readBlobAsDataUrl(blob).catch(() => "") : "",
      contentType: actualMime,
      extension: ext,
      sizeBytes: blob.size,
      didCompress: true
    };
  } catch {
    return originalResult(file, includeDataUrl);
  } finally {
    decoded?.cleanup();
  }
}

/**
 * Backward-compatible wrapper used by existing data-service upload helpers.
 */
export async function compressImageFile(
  file: File,
  maxDimension = 1280,
  quality = 0.78
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }
  return compressImage(file, {
    maxDimension,
    quality,
    mimeType: "image/jpeg",
    fallbackMimeType: "image/jpeg",
    preserveTransparency: false,
    includeDataUrl: true
  });
}
