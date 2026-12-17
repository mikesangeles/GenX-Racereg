"use client";

import jsQR from "jsqr";
import { Camera, CameraOff, QrCode, Search } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { extractRegistrationCodeFromQr } from "@/lib/format";

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface QrScannerProps {
  onCodeDetected: (code: string) => void;
  placeholder?: string;
}

export function QrScanner({
  onCodeDetected,
  placeholder = "GENX-XXXXXX"
}: QrScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDetectedRef = useRef<{ code: string; at: number }>({
    code: "",
    at: 0
  });

  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState("");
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
      if (!code) return;
      const now = Date.now();
      if (
        lastDetectedRef.current.code === code &&
        now - lastDetectedRef.current.at < 1800
      ) {
        return;
      }
      lastDetectedRef.current = { code, at: now };
      onCodeDetected(code);
    },
    [onCodeDetected]
  );

  const startCamera = useCallback(async () => {
    setCameraError("");
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraError(
        "Camera scanning requires HTTPS or a supported mobile browser. Use manual code lookup below."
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

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      video.srcObject = stream;
      await video.play();
      setScanning(true);

      const BarcodeCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
        }
      ).BarcodeDetector;
      const detector = BarcodeCtor
        ? new BarcodeCtor({ formats: ["qr_code"] })
        : null;

      let lastFrameTime = 0;

      const tick = async (timestamp: number) => {
        if (!streamRef.current || !videoRef.current) return;
        const vid = videoRef.current;

        if (
          vid.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA &&
          timestamp - lastFrameTime > 150
        ) {
          lastFrameTime = timestamp;

          if (detector) {
            try {
              const hits = await detector.detect(vid);
              if (hits.length > 0 && hits[0].rawValue) {
                emitCode(hits[0].rawValue);
              }
            } catch {
              // Fall through to canvas jsQR scan
            }
          }

          const canvas = canvasRef.current;
          if (canvas && vid.videoWidth > 0 && vid.videoHeight > 0) {
            canvas.width = vid.videoWidth;
            canvas.height = vid.videoHeight;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(vid, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(
                0,
                0,
                canvas.width,
                canvas.height
              );
              const qr = jsQR(imgData.data, imgData.width, imgData.height, {
                inversionAttempts: "dontInvert"
              });
              if (qr?.data) {
                emitCode(qr.data);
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
        `Could not start camera (${message}). Allow camera access or type the runner code manually below.`
      );
    }
  }, [emitCode, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = extractRegistrationCodeFromQr(manualCode);
    if (cleaned) {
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
              scanning ? "opacity-100" : "opacity-0 absolute inset-0 pointer-events-none"
            }`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {scanning ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-2xl border-2 border-track-400 shadow-[0_0_0_9999px_rgba(4,21,30,0.45)]" />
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
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-semibold text-sm transition-colors duration-150"
              >
                <Camera className="w-4 h-4" />
                Start Camera Scanner
              </button>
            </div>
          )}
        </div>

        <div className="px-4 py-3 bg-petroleum-900 border-t border-petroleum-800 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm text-slate-300">
            {scanning
              ? "Scanner active. Aim at runner QR code."
              : "Camera standby."}
          </span>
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
