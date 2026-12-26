/**
 * Mobile- and tablet-safe PNG export helpers for HTML5 <canvas>.
 * Uses Blob + Object URL (avoids iOS/Android data: URL size limits),
 * appends <a> to document.body before clicking, and supports Web Share API.
 */

export async function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    try {
      canvas.toBlob((blob) => {
        if (blob) {
          resolve(blob);
          return;
        }
        reject(new Error("Could not generate PNG image."));
      }, "image/png");
    } catch (err) {
      reject(
        err instanceof Error ? err : new Error("Could not generate PNG image.")
      );
    }
  });
}

export function isMobileOrTabletBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|FBAN|FBAV|FB_IAB|Instagram|Line/i.test(ua)) {
    return true;
  }
  // iPadOS 13+ reports Macintosh in userAgent with touch points
  if (
    navigator.platform === "MacIntel" &&
    typeof navigator.maxTouchPoints === "number" &&
    navigator.maxTouchPoints > 1
  ) {
    return true;
  }
  return false;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  // Keep Object URL alive briefly so mobile download managers can read the full stream
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60_000);
}

export function canShareImageFile(blob: Blob, filename: string): boolean {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.share !== "function" ||
    typeof navigator.canShare !== "function" ||
    typeof File === "undefined"
  ) {
    return false;
  }
  try {
    const file = new File([blob], filename, { type: "image/png" });
    return navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export async function shareImageBlob(
  blob: Blob,
  filename: string,
  title: string
): Promise<"shared" | "cancelled" | "unsupported"> {
  if (!canShareImageFile(blob, filename)) return "unsupported";
  try {
    const file = new File([blob], filename, { type: "image/png" });
    await navigator.share({
      title,
      files: [file]
    });
    return "shared";
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      return "cancelled";
    }
    return "unsupported";
  }
}
