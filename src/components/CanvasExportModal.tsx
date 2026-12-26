"use client";

import { Download, Share2, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import {
  canShareImageFile,
  shareImageBlob,
  triggerBlobDownload
} from "@/lib/download-canvas";

export interface CanvasExportItem {
  blob: Blob;
  filename: string;
  title: string;
}

interface CanvasExportModalProps {
  item: CanvasExportItem | null;
  onClose: () => void;
}

export function CanvasExportModal({ item, onClose }: CanvasExportModalProps) {
  const previewUrl = useMemo(
    () => (item ? URL.createObjectURL(item.blob) : ""),
    [item]
  );

  useEffect(() => {
    if (!previewUrl) return;
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [item, onClose]);

  if (!item || !previewUrl) return null;

  const canShare = canShareImageFile(item.blob, item.filename);

  const handleShareOrSave = async () => {
    const res = await shareImageBlob(item.blob, item.filename, item.title);
    if (res === "unsupported") {
      triggerBlobDownload(item.blob, item.filename);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      className="fixed inset-0 z-50 bg-abyss/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-paper-200 flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-base text-slate-900 truncate">
            {item.title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image preview"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-paper-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 bg-paper-50 overflow-y-auto flex flex-col items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewUrl}
            alt={item.title}
            className="w-full h-auto max-h-[58vh] object-contain rounded-xl border border-paper-200 bg-white shadow-sm"
          />
          <p className="text-xs text-slate-600 text-center leading-relaxed">
            On iPhone, iPad, or in-app browsers: tap{" "}
            <strong className="text-slate-900">Share / Save Image</strong> below,
            or <strong className="text-slate-900">tap &amp; hold the image</strong>{" "}
            → Save to Photos.
          </p>
        </div>

        <div className="px-4 py-3 border-t border-paper-200 flex flex-wrap gap-2 bg-white">
          {canShare && (
            <button
              type="button"
              onClick={handleShareOrSave}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-bold"
            >
              <Share2 className="w-4 h-4" />
              Share / Save Image
            </button>
          )}
          <button
            type="button"
            onClick={() => triggerBlobDownload(item.blob, item.filename)}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-bold"
          >
            <Download className="w-4 h-4" />
            Download PNG
          </button>
        </div>
      </div>
    </div>
  );
}
