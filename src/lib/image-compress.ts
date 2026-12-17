export interface CompressedImageResult {
  blob: Blob;
  dataUrl: string;
  contentType: string;
  sizeBytes: number;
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

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image file. Please upload a JPG, PNG, or WebP screenshot."));
    };
    img.src = url;
  });
}

export async function compressImageFile(
  file: File,
  maxDimension = 1400,
  quality = 0.82
): Promise<CompressedImageResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select an image file (JPG, PNG, or WebP).");
  }

  const img = await loadImageElement(file);
  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;

  const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight, 1));
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas image processor is unavailable in this browser.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (output) => {
        if (output) {
          resolve(output);
        } else {
          reject(new Error("Failed to compress image."));
        }
      },
      "image/jpeg",
      quality
    );
  });

  const dataUrl = await readBlobAsDataUrl(blob);
  return {
    blob,
    dataUrl,
    contentType: "image/jpeg",
    sizeBytes: blob.size
  };
}
