"use client";

import jsQR from "jsqr";
import {
  Camera,
  CameraOff,
  CheckCircle2,
  ImageUp,
  QrCode,
  RotateCcw,
  Search
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { extractRegistrationCodeFromQr } from "@/lib/format";

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface QrScannerProps {
  onCodeDetected: (code: string) => void;
  placeholder?: string;
}

function playScanChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.001, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.07 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.15);
    });
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 400);
  } catch {
    // Ignore if audio context is unavailable or blocked
  }
}

function decodeCanvasQr(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): string | null {
  const imgData = ctx.getImageData(0, 0, width, height);
  const qr = jsQR(imgData.data, imgData.width, imgData.height, {
    inversionAttempts: "attemptBoth"
  });
  return qr?.data ?? null;
}

export function QrScanner({
  onCodeDetected,
  placeholder = "GENX-XXXXXX"
}: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectedRef = useRef<{ code: string; at: number }>({
    code: "",
    at: 0
  });

  const [scanning, setScanning] = useState(false);
  const [lockedCode, setLockedCode] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState("");
  const [scanStatus, setScanStatus] = useState("");
  const [manualCode, setManualCode] = useState("");

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setScanning(false);
  }, []);

  const emitCode = useCallback(
    (rawValue: string) => {
      const code = extractRegistrationCodeFromQr(rawValue);
      if (!code) return false;
      const now = Date.now();
      if (
        lastDetectedRef.current.code === code &&
        now - lastDetectedRef.current.at < 1800
      ) {
        return true;
      }
      lastDetectedRef.current = { code, at: now };
      playScanChime();
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(80);
        } catch {
          // Ignore vibrate errors
        }
      }
      setLockedCode(code);
      setScanStatus(`Locked ✓ ${code}`);
      stopCamera();
      onCodeDetected(code);
      return true;
    },
    [onCodeDetected, stopCamera]
  );

  const startCamera = useCallback(async () => {
    setCameraError("");
    setScanStatus("");
    setLockedCode(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        "Camera scanning requires HTTPS or a supported mobile browser. Use Scan QR Photo or manual code lookup below."
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });
      streamRef.current = stream;

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack && typeof videoTrack.applyConstraints === "function") {
        videoTrack
          .applyConstraints({
            advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet]
          })
          .catch(() => {
            // Ignore if browser does not support continuous focus constraint
          });
      }

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.setAttribute("playsinline", "true");
      video.muted = true;
      video.srcObject = stream;
      await video.play();
      setScanning(true);

      let detector: BarcodeDetectorLike | null = null;
      try {
        const BarcodeCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts?: {
              formats?: string[];
            }) => BarcodeDetectorLike;
          }
        ).BarcodeDetector;
        if (BarcodeCtor) {
          detector = new BarcodeCtor({ formats: ["qr_code"] });
        }
      } catch {
        detector = null;
      }

      let lastFrameTime = 0;

      const tick = async (timestamp: number) => {
        if (!streamRef.current || !videoRef.current) return;
        const vid = videoRef.current;

        if (
          vid.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA &&
          vid.videoWidth > 0 &&
          vid.videoHeight > 0 &&
          timestamp - lastFrameTime > 120
        ) {
          lastFrameTime = timestamp;
          let matched = false;

          if (detector) {
            try {
              const hits = await detector.detect(vid);
              if (hits.length > 0 && hits[0].rawValue) {
                matched = emitCode(hits[0].rawValue);
              }
            } catch {
              // Fall through to canvas jsQR scan
            }
          }

          if (!matched) {
            const canvas = canvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              if (ctx) {
                const vw = vid.videoWidth;
                const vh = vid.videoHeight;

                // 1. Fast sharp center-crop scan matching the aim reticle
                const cropSize = Math.floor(Math.min(vw, vh) * 0.68);
                const sx = Math.floor((vw - cropSize) / 2);
                const sy = Math.floor((vh - cropSize) / 2);
                const targetCrop = Math.min(480, cropSize);
                canvas.width = targetCrop;
                canvas.height = targetCrop;
                ctx.drawImage(
                  vid,
                  sx,
                  sy,
                  cropSize,
                  cropSize,
                  0,
                  0,
                  targetCrop,
                  targetCrop
                );
                const cropHit = decodeCanvasQr(ctx, targetCrop, targetCrop);
                if (cropHit) {
                  matched = emitCode(cropHit);
                }

                // 2. Downscaled full-frame fallback if QR is outside the center box
                if (!matched) {
                  const scale = Math.min(1, 640 / Math.max(vw, vh));
                  const dw = Math.max(1, Math.floor(vw * scale));
                  const dh = Math.max(1, Math.floor(vh * scale));
                  canvas.width = dw;
                  canvas.height = dh;
                  ctx.drawImage(vid, 0, 0, dw, dh);
                  const fullHit = decodeCanvasQr(ctx, dw, dh);
                  if (fullHit) {
                    emitCode(fullHit);
                  }
                }
              }
            }
          }
        }

        if (streamRef.current) {
          rafRef.current = requestAnimationFrame(tick);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      stopCamera();
      const message =
        err instanceof Error
          ? err.message
          : "Camera permission was denied or unavailable.";
      setCameraError(
        `Could not start camera (${message}). Allow camera access, use Scan QR Photo, or type the runner code manually below.`
      );
    }
  }, [emitCode, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handlePhotoScan = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCameraError("");
    setScanStatus("Reading QR from image...");

    try {
      const bitmap = await createImageBitmap(file);
      const canvas = canvasRef.current || document.createElement("canvas");
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.floor(bitmap.width * scale));
      const h = Math.max(1, Math.floor(bitmap.height * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        setCameraError("Could not read image canvas.");
        return;
      }
      ctx.drawImage(bitmap, 0, 0, w, h);
      bitmap.close();
      const raw = decodeCanvasQr(ctx, w, h);
      if (!raw || !emitCode(raw)) {
        setScanStatus("");
        setCameraError(
          "No valid GenX QR code found in that photo. Try a closer, clearer shot or enter the code manually."
        );
      }
    } catch {
      setScanStatus("");
      setCameraError("Could not decode that image. Please try another photo.");
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractRegistrationCodeFromQr(manualCode);
    if (cleaned) {
      setScanStatus(`Looked up: ${cleaned}`);
      onCodeDetected(cleaned);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl overflow-hidden bg-abyss border border-petroleum-800">
        <div className="relative aspect-[4/3] sm:aspect-video w-full bg-petroleum-950 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`w-full h-full object-cover ${
              scanning
                ? "opacity-100"
                : "opacity-0 absolute inset-0 pointer-events-none"
            }`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {scanning ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-2xl border-2 border-track-400 shadow-[0_0_0_9999px_rgba(4,21,30,0.45)]" />
            </div>
          ) : lockedCode ? (
            <div className="p-6 text-center max-w-sm space-y-3">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/20 border-2 border-emerald-400 text-emerald-300 mx-auto flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  QR Locked &amp; Scanned
                </p>
                <p className="font-display font-extrabold text-2xl text-white tabular-nums mt-0.5">
                  {lockedCode}
                </p>
              </div>
              <p className="text-xs text-slate-300">
                Verify runner details in Runner Kit Verification, then scan the next pass.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-abyss font-bold text-sm transition-colors duration-150"
                >
                  <RotateCcw className="w-4 h-4" />
                  Scan Next Runner
                </button>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-white font-semibold text-sm transition-colors duration-150"
                >
                  <ImageUp className="w-4 h-4" />
                  Scan QR Photo
                </button>
              </div>
            </div>
          ) : (
            <div className="p-6 text-center max-w-sm space-y-3">
              <div className="w-12 h-12 rounded-xl bg-petroleum-800 text-track-400 mx-auto flex items-center justify-center">
                <QrCode className="w-6 h-6" />
              </div>
              <p className="text-base font-semibold text-white">
                Point phone camera at runner QR Race Pass
              </p>
              <p className="text-sm text-slate-300">
                Works offline on race kit claiming day with instant verification.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={startCamera}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-semibold text-sm transition-colors duration-150"
                >
                  <Camera className="w-4 h-4" />
                  Start Camera Scanner
                </button>
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-petroleum-800 hover:bg-petroleum-700 text-white font-semibold text-sm transition-colors duration-150"
                >
                  <ImageUp className="w-4 h-4" />
                  Scan QR Photo
                </button>
              </div>
            </div>
          )}
        </div>

        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handlePhotoScan}
          className="hidden"
          aria-label="Scan QR code from photo"
        />

        <div className="px-4 py-3 bg-petroleum-900 border-t border-petroleum-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-slate-300">
            {scanStatus
              ? scanStatus
              : scanning
              ? "Scanner active. Center the QR code inside the box."
              : "Camera standby."}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-slate-200 text-xs font-medium transition-colors duration-150"
            >
              <ImageUp className="w-3.5 h-3.5" />
              Photo
            </button>
            {scanning ? (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-petroleum-800 hover:bg-petroleum-700 text-white text-sm font-medium transition-colors duration-150"
              >
                <CameraOff className="w-4 h-4" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-track-400 hover:bg-track-300 text-abyss text-sm font-semibold transition-colors duration-150"
              >
                <Camera className="w-4 h-4" />
                Open Camera
              </button>
            )}
          </div>
        </div>
      </div>

      {cameraError && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">
          {cameraError}
        </div>
      )}

      <form onSubmit={handleManualSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={manualCode}
            onChange={(e) => setManualCode(e.target.value)}
            placeholder={`Enter code manually (e.g. ${placeholder})`}
            aria-label="Enter registration code manually"
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-white border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-track-600 tabular-nums"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-semibold transition-colors duration-150 shrink-0"
        >
          Look up
        </button>
      </form>
    </div>
  );
}
