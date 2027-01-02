"use client";

import {
  CheckCircle2,
  ChevronDown,
  Download,
  Hash,
  RotateCcw,
  Save,
  Trash2,
  Upload
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { CanvasExportModal, type CanvasExportItem } from "@/components/CanvasExportModal";
import {
  canvasToPngBlob,
  isMobileOrTabletBrowser,
  triggerBlobDownload
} from "@/lib/download-canvas";
import {
  DEFAULT_EBIB_LAYOUT,
  EBIB_TEXT_FIELDS,
  SAMPLE_EBIB_DATA,
  drawEbibToCanvas,
  loadEbibImage,
  normalizeEbibLayout
} from "@/lib/ebib";
import type {
  CertificateFieldConfig,
  EbibLayout,
  EbibTextFieldKey,
  EventWithConfig
} from "@/lib/types";

interface EbibTemplateEditorProps {
  event: EventWithConfig;
}

export function EbibTemplateEditor({ event }: EbibTemplateEditorProps) {
  const [templateUrl, setTemplateUrl] = useState<string>(
    event.ebib_template_url || ""
  );
  const [layout, setLayout] = useState<EbibLayout>(() =>
    normalizeEbibLayout(event.ebib_layout)
  );
  const [activeField, setActiveField] = useState<EbibTextFieldKey | "qr_code">(
    "bib_number"
  );
  const [uploading, setUploading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [exportItem, setExportItem] = useState<CanvasExportItem | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [imgDimensions, setImgDimensions] = useState<{
    w: number;
    h: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<{
    url: string;
    img: HTMLImageElement;
    revoke?: () => void;
  } | null>(null);

  useEffect(() => {
    setTemplateUrl(event.ebib_template_url || "");
    setLayout(normalizeEbibLayout(event.ebib_layout));
  }, [event.id, event.ebib_template_url, event.ebib_layout]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? "" : cur)), 3200);
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas || !templateUrl) {
        setImgDimensions(null);
        return;
      }

      try {
        let entry = loadedImgRef.current;
        if (!entry || entry.url !== templateUrl) {
          if (entry?.revoke) entry.revoke();
          const loaded = await loadEbibImage(templateUrl);
          if (cancelled) {
            loaded.revoke?.();
            return;
          }
          entry = { url: templateUrl, img: loaded.img, revoke: loaded.revoke };
          loadedImgRef.current = entry;
        }
        setImgDimensions({
          w: entry.img.naturalWidth,
          h: entry.img.naturalHeight
        });

        const origin =
          typeof window !== "undefined"
            ? window.location.origin
            : "https://reg.genxrunning.com";
        await drawEbibToCanvas({
          canvas,
          templateImage: entry.img,
          layout,
          data: { ...SAMPLE_EBIB_DATA, event_title: event.title },
          qrUrl: `${origin}/r/${event.slug}/leaderboard`
        });
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not render e-bib preview."
          );
        }
      }
    };
    render();
    return () => {
      cancelled = true;
    };
  }, [isOpen, templateUrl, layout, event.slug, event.title]);

  useEffect(() => {
    return () => {
      if (loadedImgRef.current?.revoke) {
        loadedImgRef.current.revoke();
      }
    };
  }, []);

  const updateTextField = (
    key: EbibTextFieldKey,
    patch: Partial<CertificateFieldConfig>
  ) => {
    setLayout((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch }
    }));
  };

  const setAllEnabled = (enabled: boolean) => {
    setLayout((prev) => ({
      bib_number: { ...prev.bib_number, enabled },
      runner_name: { ...prev.runner_name, enabled },
      category_label: { ...prev.category_label, enabled },
      event_title: { ...prev.event_title, enabled },
      reg_code: { ...prev.reg_code, enabled },
      qr_code: { ...prev.qr_code, enabled }
    }));
  };

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setError("");
    if (file.size > 5 * 1024 * 1024) {
      setError("Template image must be 5 MB or smaller.");
      return;
    }
    setUploading(true);
    try {
      const { compressImage, TEMPLATE_PRESET } = await import(
        "@/lib/image-compress"
      );
      const optimized = await compressImage(file, TEMPLATE_PRESET);
      const fd = new FormData();
      fd.set("eventId", event.id);
      fd.set("file", optimized.file);
      const res = await fetch("/api/virtual/ebib", {
        method: "POST",
        body: fd
      });
      const json = (await res.json()) as {
        ok?: boolean;
        ebib_template_url?: string;
        error?: string;
      };
      if (!res.ok || !json.ok || !json.ebib_template_url) {
        throw new Error(json.error || "Upload failed.");
      }
      setTemplateUrl(json.ebib_template_url);
      showToast("E-Bib template uploaded! Adjust positions and click Save.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/virtual/ebib", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          ebib_layout: layout
        })
      });
      const json = (await res.json()) as {
        ok?: boolean;
        ebib_layout?: EbibLayout;
        error?: string;
      };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not save e-bib settings.");
      }
      if (json.ebib_layout) setLayout(json.ebib_layout);
      showToast("E-Bib settings saved!");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveTemplate = async () => {
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/virtual/ebib", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventId: event.id,
          ebib_layout: layout,
          removeTemplate: true
        })
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "Could not remove template.");
      }
      setTemplateUrl("");
      setImgDimensions(null);
      if (loadedImgRef.current?.revoke) {
        loadedImgRef.current.revoke();
      }
      loadedImgRef.current = null;
      showToast("Template removed. Runners will get the built-in Digital E-Bib.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed.");
    } finally {
      setSaving(false);
    }
  };

  const handleTestDownload = async () => {
    if (!canvasRef.current || !templateUrl) return;
    setTesting(true);
    setError("");
    try {
      const filename = `genx-ebib-preview-${event.slug}.png`;
      const blob = await canvasToPngBlob(canvasRef.current);
      if (isMobileOrTabletBrowser()) {
        setExportItem({ blob, filename, title: "E-Bib Preview" });
      }
      triggerBlobDownload(blob, filename);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not export preview PNG."
      );
    } finally {
      setTesting(false);
    }
  };

  const shownCount =
    EBIB_TEXT_FIELDS.filter((f) => layout[f.key].enabled).length +
    (layout.qr_code.enabled ? 1 : 0);

  return (
    <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
      <div
        className={`px-5 py-4 flex flex-wrap items-center justify-between gap-3 ${
          isOpen ? "border-b border-paper-200" : ""
        }`}
      >
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex items-center gap-2.5 text-left min-w-0 flex-1 group focus:outline-none"
        >
          <Hash className="w-5 h-5 text-track-700 shrink-0" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display font-bold text-lg sm:text-xl text-slate-900 group-hover:text-track-700 transition-colors">
                Custom E-Bib Template
              </h4>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                  templateUrl
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {templateUrl ? "Uploaded" : "None"}
              </span>
            </div>
            {isOpen && (
              <p className="text-xs text-slate-500 mt-0.5">
                Upload a landscape bib design (recommended:{" "}
                <strong>1600 × 1000 px</strong> or{" "}
                <strong>1200 × 800 px</strong>, PNG/JPG/WebP, max 5 MB). Runners can download their auto-filled E-Bib right after registering.
              </p>
            )}
          </div>
          <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-500 group-hover:text-slate-800 ml-auto shrink-0">
            {isOpen ? "Hide" : "Show"}
            <ChevronDown
              className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
            />
          </span>
        </button>
        {isOpen && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              {uploading
                ? "Uploading..."
                : templateUrl
                  ? "Replace Template"
                  : "Upload E-Bib Template"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                disabled={uploading}
                className="sr-only"
                onChange={(e) => {
                  handleUpload(e.target.files?.[0] ?? null);
                  e.target.value = "";
                }}
              />
            </label>
            {templateUrl && (
              <button
                type="button"
                disabled={saving}
                onClick={handleRemoveTemplate}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>
        )}
      </div>

      {isOpen && (
      <>

      <div className="p-5 space-y-4">
        {toast && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2 text-xs font-semibold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {toast}
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-800">
            {error}
          </div>
        )}

        {!templateUrl ? (
          <div className="rounded-2xl border-2 border-dashed border-paper-300 bg-paper-50 p-8 text-center space-y-2">
            <p className="text-sm font-bold text-slate-800">
              No custom E-Bib template uploaded yet
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Registered Virtual Run runners can already download the clean built-in Digital E-Bib. Upload a custom landscape bib design above to brand it with your event artwork.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-[360px_1fr] gap-5 items-start">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Fields ({shownCount} / {EBIB_TEXT_FIELDS.length + 1} shown)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllEnabled(true)}
                    className="px-2 py-1 rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold transition-colors"
                  >
                    Enable All
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllEnabled(false)}
                    className="px-2 py-1 rounded-md bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 text-[11px] font-bold transition-colors"
                  >
                    Disable All
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EBIB_TEXT_FIELDS.map((f) => {
                  const enabled = layout[f.key].enabled;
                  const isActive = activeField === f.key;
                  return (
                    <div
                      key={f.key}
                      className={`inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                        isActive
                          ? "bg-abyss text-track-300 border-abyss"
                          : enabled
                            ? "bg-white text-slate-700 border-paper-200 hover:border-slate-300"
                            : "bg-slate-100 text-slate-400 border-slate-200"
                      }`}
                    >
                      <input
                        type="checkbox"
                        aria-label={`Show ${f.label}`}
                        checked={enabled}
                        onChange={(e) =>
                          updateTextField(f.key, { enabled: e.target.checked })
                        }
                        className="rounded border-slate-300 cursor-pointer"
                      />
                      <button
                        type="button"
                        onClick={() => setActiveField(f.key)}
                        className={!enabled ? "line-through" : ""}
                      >
                        {f.label}
                      </button>
                    </div>
                  );
                })}
                <div
                  className={`inline-flex items-center gap-1.5 pl-2 pr-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    activeField === "qr_code"
                      ? "bg-abyss text-track-300 border-abyss"
                      : layout.qr_code.enabled
                        ? "bg-white text-slate-700 border-paper-200 hover:border-slate-300"
                        : "bg-slate-100 text-slate-400 border-slate-200"
                  }`}
                >
                  <input
                    type="checkbox"
                    aria-label="Show QR Code"
                    checked={layout.qr_code.enabled}
                    onChange={(e) =>
                      setLayout((prev) => ({
                        ...prev,
                        qr_code: { ...prev.qr_code, enabled: e.target.checked }
                      }))
                    }
                    className="rounded border-slate-300 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setActiveField("qr_code")}
                    className={!layout.qr_code.enabled ? "line-through" : ""}
                  >
                    QR Code
                  </button>
                </div>
              </div>

              {activeField === "qr_code" ? (
                <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-3 text-xs">
                  <label className="flex items-center justify-between font-bold text-slate-800">
                    <span>Show Verification QR Code</span>
                    <input
                      type="checkbox"
                      checked={layout.qr_code.enabled}
                      onChange={(e) =>
                        setLayout((prev) => ({
                          ...prev,
                          qr_code: { ...prev.qr_code, enabled: e.target.checked }
                        }))
                      }
                      className="rounded border-slate-300"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700">X (%)</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={0.5}
                        value={layout.qr_code.x}
                        onChange={(e) =>
                          setLayout((prev) => ({
                            ...prev,
                            qr_code: { ...prev.qr_code, x: Number(e.target.value) }
                          }))
                        }
                        className="w-full"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={layout.qr_code.x}
                        onChange={(e) =>
                          setLayout((prev) => ({
                            ...prev,
                            qr_code: { ...prev.qr_code, x: Number(e.target.value) || 0 }
                          }))
                        }
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white tabular-nums"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-semibold text-slate-700">Y (%)</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={0.5}
                        value={layout.qr_code.y}
                        onChange={(e) =>
                          setLayout((prev) => ({
                            ...prev,
                            qr_code: { ...prev.qr_code, y: Number(e.target.value) }
                          }))
                        }
                        className="w-full"
                      />
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        value={layout.qr_code.y}
                        onChange={(e) =>
                          setLayout((prev) => ({
                            ...prev,
                            qr_code: { ...prev.qr_code, y: Number(e.target.value) || 0 }
                          }))
                        }
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white tabular-nums"
                      />
                    </label>
                  </div>
                  <label className="block space-y-1">
                    <span className="font-semibold text-slate-700">
                      QR Size (% of width)
                    </span>
                    <input
                      type="range"
                      min={3}
                      max={25}
                      step={0.5}
                      value={layout.qr_code.sizePct}
                      onChange={(e) =>
                        setLayout((prev) => ({
                          ...prev,
                          qr_code: { ...prev.qr_code, sizePct: Number(e.target.value) }
                        }))
                      }
                      className="w-full"
                    />
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {layout.qr_code.sizePct}% of image width
                    </span>
                  </label>
                </div>
              ) : (
                (() => {
                  const cfg = layout[activeField];
                  const def = EBIB_TEXT_FIELDS.find((f) => f.key === activeField)!;
                  return (
                    <div className="rounded-xl bg-paper-50 border border-paper-200 p-4 space-y-3 text-xs">
                      <label className="flex items-center justify-between font-bold text-slate-800">
                        <span>Show {def.label}</span>
                        <input
                          type="checkbox"
                          checked={cfg.enabled}
                          onChange={(e) =>
                            updateTextField(activeField, {
                              enabled: e.target.checked
                            })
                          }
                          className="rounded border-slate-300"
                        />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700">X (%)</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={0.5}
                            value={cfg.x}
                            onChange={(e) =>
                              updateTextField(activeField, { x: Number(e.target.value) })
                            }
                            className="w-full"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={cfg.x}
                            onChange={(e) =>
                              updateTextField(activeField, {
                                x: Number(e.target.value) || 0
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700">Y (%)</span>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={0.5}
                            value={cfg.y}
                            onChange={(e) =>
                              updateTextField(activeField, { y: Number(e.target.value) })
                            }
                            className="w-full"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            step={0.5}
                            value={cfg.y}
                            onChange={(e) =>
                              updateTextField(activeField, {
                                y: Number(e.target.value) || 0
                              })
                            }
                            className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white tabular-nums"
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700">
                            Font Size
                          </span>
                          <input
                            type="number"
                            min={8}
                            max={320}
                            value={cfg.fontSize}
                            onChange={(e) =>
                              updateTextField(activeField, {
                                fontSize: Number(e.target.value) || 32
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white tabular-nums"
                          />
                        </label>
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700">
                            Color
                          </span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={cfg.color}
                              onChange={(e) =>
                                updateTextField(activeField, { color: e.target.value })
                              }
                              className="w-8 h-8 rounded border border-slate-300 bg-white p-0.5 cursor-pointer"
                            />
                            <input
                              type="text"
                              value={cfg.color}
                              onChange={(e) =>
                                updateTextField(activeField, { color: e.target.value })
                              }
                              className="flex-1 min-w-0 px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-[11px]"
                            />
                          </div>
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700">Align</span>
                          <select
                            value={cfg.align}
                            onChange={(e) =>
                              updateTextField(activeField, {
                                align: e.target.value as "left" | "center" | "right"
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="left">Left</option>
                            <option value="center">Center</option>
                            <option value="right">Right</option>
                          </select>
                        </label>
                        <label className="space-y-1">
                          <span className="font-semibold text-slate-700">Weight</span>
                          <select
                            value={cfg.weight}
                            onChange={(e) =>
                              updateTextField(activeField, {
                                weight: e.target.value as "normal" | "bold"
                              })
                            }
                            className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                          >
                            <option value="normal">Normal</option>
                            <option value="bold">Bold</option>
                          </select>
                        </label>
                      </div>
                      {def.hasMaxWidth && (
                        <label className="block space-y-1">
                          <span className="font-semibold text-slate-700">
                            Max Width (% of image) — auto-shrinks long text
                          </span>
                          <input
                            type="range"
                            min={30}
                            max={96}
                            step={1}
                            value={cfg.maxWidthPct ?? 80}
                            onChange={(e) =>
                              updateTextField(activeField, {
                                maxWidthPct: Number(e.target.value)
                              })
                            }
                            className="w-full"
                          />
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {cfg.maxWidthPct ?? 80}%
                          </span>
                        </label>
                      )}
                    </div>
                  );
                })()
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleSave}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Saving..." : "Save E-Bib Settings"}
                </button>
                <button
                  type="button"
                  onClick={() => setLayout(DEFAULT_EBIB_LAYOUT)}
                  className="inline-flex items-center gap-1 px-3 py-2.5 rounded-xl border border-paper-200 bg-white hover:bg-paper-100 text-slate-700 text-xs font-bold"
                  title="Reset E-Bib positions to defaults"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
              <button
                type="button"
                disabled={testing}
                onClick={handleTestDownload}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-900 text-xs font-bold disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                {testing ? "Exporting..." : "Test Download PNG"}
              </button>
            </div>

            <div className="space-y-2 min-w-0 w-full">
              <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                <span className="font-bold text-slate-700">
                  Live E-Bib Preview (Sample: NY100K-001)
                </span>
                {imgDimensions && (
                  <span className="tabular-nums font-mono">
                    {imgDimensions.w} × {imgDimensions.h} px
                  </span>
                )}
              </div>
              <div
                className="w-full max-w-full rounded-xl overflow-hidden border border-paper-200 bg-paper-100 shadow-inner"
                style={
                  imgDimensions
                    ? { aspectRatio: `${imgDimensions.w} / ${imgDimensions.h}` }
                    : undefined
                }
              >
                <canvas
                  ref={canvasRef}
                  className="w-full max-w-full h-auto block"
                  style={
                    imgDimensions
                      ? { aspectRatio: `${imgDimensions.w} / ${imgDimensions.h}` }
                      : undefined
                  }
                />
              </div>
            </div>
          </div>
        )}
      </div>
      </>
      )}
      <CanvasExportModal
        item={exportItem}
        onClose={() => setExportItem(null)}
      />
    </div>
  );
}
