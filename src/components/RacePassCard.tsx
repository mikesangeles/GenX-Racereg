"use client";

import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  MapPin,
  Printer,
  ShieldCheck,
  Sparkles,
  XCircle
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getEventBySlug } from "@/lib/data-service";
import { resolveStaticAssetUrl } from "@/lib/static-assets";
import {
  canvasToPngBlob,
  isMobileOrTabletBrowser,
  triggerBlobDownload
} from "@/lib/download-canvas";
import {
  drawDefaultEbibToCanvas,
  drawEbibToCanvas,
  loadEbibImage,
  normalizeEbibLayout
} from "@/lib/ebib";
import {
  formatEventDate,
  formatEventDateRange,
  formatPhp,
  formatTimestamp
} from "@/lib/format";
import type { RacePassRecord } from "@/lib/types";
import { CanvasExportModal, type CanvasExportItem } from "./CanvasExportModal";
import { QrCodeCanvas } from "./QrCodeCanvas";
import { SendOffCardGenerator } from "./SendOffCardGenerator";
import { VirtualRunnerPortal } from "./VirtualRunnerPortal";

interface RacePassCardProps {
  pass: RacePassRecord;
  showEventLink?: boolean;
}

export function RacePassCard({ pass, showEventLink = true }: RacePassCardProps) {
  const [copied, setCopied] = useState(false);
  const [showSendOff, setShowSendOff] = useState(false);
  const [downloadingEbib, setDownloadingEbib] = useState(false);
  const [exportItem, setExportItem] = useState<CanvasExportItem | null>(null);
  const [origin, setOrigin] = useState("");
  const [resolvedClubName, setResolvedClubName] = useState(
    () => (pass.club_name ?? "").trim()
  );

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    const initial = (pass.club_name ?? "").trim();
    if (initial) {
      setResolvedClubName(initial);
      return;
    }
    if (
      pass.event_type !== "virtual" ||
      pass.is_masked ||
      !pass.registration_code?.startsWith("GENX-")
    ) {
      return;
    }
    let cancelled = false;
    fetch(`/api/virtual/logs?code=${encodeURIComponent(pass.registration_code)}`, {
      cache: "no-store"
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { ok?: boolean; club_name?: string } | null) => {
        if (!cancelled && json?.ok && json.club_name?.trim()) {
          setResolvedClubName(json.club_name.trim());
        }
      })
      .catch(() => {
        // Non-blocking UI polish
      });
    return () => {
      cancelled = true;
    };
  }, [pass.club_name, pass.event_type, pass.is_masked, pass.registration_code]);

  const passPath = `/r/${pass.event_slug}/pass/${pass.registration_code}`;
  const fullPassUrl = origin ? `${origin}${passPath}` : pass.registration_code;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullPassUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadEbib = async () => {
    if (downloadingEbib) return;
    setDownloadingEbib(true);
    try {
      const canvas = document.createElement("canvas");
      const bibNumber = pass.bib_number || pass.registration_code;
      const bibRunnerName = pass.display_nickname?.trim() || pass.full_name;
      const ebibData = {
        bib_number: bibNumber,
        runner_name: bibRunnerName,
        category_label: pass.category_name || pass.distance_label,
        event_title: pass.event_title,
        reg_code: pass.registration_code
      };
      const qrUrl =
        origin && pass.event_slug
          ? `${origin}/r/${pass.event_slug}/leaderboard`
          : undefined;

      if (pass.ebib_template_url) {
        const loaded = await loadEbibImage(
          resolveStaticAssetUrl(pass.ebib_template_url)
        );
        try {
          await drawEbibToCanvas({
            canvas,
            templateImage: loaded.img,
            layout: normalizeEbibLayout(pass.ebib_layout),
            data: ebibData,
            qrUrl
          });
        } finally {
          loaded.revoke?.();
        }
      } else {
        let loadedPoster: Awaited<ReturnType<typeof loadEbibImage>> | null = null;
        try {
          const ev = await getEventBySlug(pass.event_slug);
          if (ev?.poster_url) {
            loadedPoster = await loadEbibImage(ev.poster_url);
          }
        } catch {
          // Proceed with clean GenX branding if poster cannot be loaded
        }
        try {
          await drawDefaultEbibToCanvas({
            canvas,
            data: ebibData,
            organizerName: pass.organizer_name,
            qrUrl,
            posterImage: loadedPoster?.img ?? null
          });
        } finally {
          loadedPoster?.revoke?.();
        }
      }

      const safeSlug = String(bibNumber)
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, "-")
        .replace(/^-|-$/g, "");
      const filename = `genx-ebib-${safeSlug || "runner"}.png`;
      const blob = await canvasToPngBlob(canvas);
      if (isMobileOrTabletBrowser()) {
        setExportItem({ blob, filename, title: `Your E-Bib (${bibNumber})` });
      }
      triggerBlobDownload(blob, filename);
    } catch {
      // Fallback to default e-bib if custom template fails to load
      try {
        const fallbackCanvas = document.createElement("canvas");
        const bibNumber = pass.bib_number || pass.registration_code;
        await drawDefaultEbibToCanvas({
          canvas: fallbackCanvas,
          data: {
            bib_number: bibNumber,
            runner_name: pass.display_nickname?.trim() || pass.full_name,
            category_label: pass.category_name || pass.distance_label,
            event_title: pass.event_title,
            reg_code: pass.registration_code
          },
          organizerName: pass.organizer_name
        });
        const safeSlug = String(bibNumber)
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-|-$/g, "");
        const filename = `genx-ebib-${safeSlug || "runner"}.png`;
        const blob = await canvasToPngBlob(fallbackCanvas);
        if (isMobileOrTabletBrowser()) {
          setExportItem({ blob, filename, title: `Your E-Bib (${bibNumber})` });
        }
        triggerBlobDownload(blob, filename);
      } catch {
        // Ignore
      }
    } finally {
      setDownloadingEbib(false);
    }
  };

  const isVirtual = pass.event_type === "virtual";
  const isFreeDigital =
    isVirtual &&
    String(pass.gcash_ref_no || "").toUpperCase() === "FREE-DIGITAL" &&
    (pass.total_fee_php ?? 0) === 0;
  const hideSinglet =
    isVirtual && (!pass.shirt_size_code || pass.shirt_size_code === "N/A");

  let statusBannerClass = "bg-amber-50 border-amber-200 text-amber-900";
  let statusTitle = "Pending GCash Verification";
  let statusSub =
    "Organizer is checking your GCash receipt. Bookmark this page or check back anytime.";
  let StatusIcon = Clock;

  if (isVirtual && pass.virtual_finisher_verified) {
    statusBannerClass = "bg-emerald-50 border-emerald-200 text-emerald-950";
    statusTitle = "Finisher Verified";
    statusSub =
      "Congratulations! You completed your target distance and unlocked your digital finisher rewards.";
    StatusIcon = CheckCircle2;
  } else if (isVirtual && pass.status === "approved") {
    statusBannerClass = "bg-indigo-50 border-indigo-200 text-indigo-950";
    statusTitle = "Registered · Virtual Challenge In Progress";
    statusSub =
      "Log your runs below to track verified KM and unlock your Digital Finisher Badge & E-Certificate.";
    StatusIcon = CheckCircle2;
  } else if (pass.kit_claimed) {
    statusBannerClass = "bg-emerald-50 border-emerald-200 text-emerald-950";
    statusTitle = "Approved · Race Kit Claimed";
    statusSub = `Claimed on ${formatTimestamp(pass.kit_claimed_at)}. See you at the starting line!`;
    StatusIcon = CheckCircle2;
  } else if (pass.status === "approved") {
    statusBannerClass = "bg-emerald-50 border-emerald-200 text-emerald-950";
    statusTitle = "Approved · Ready for Race-Kit Claiming";
    statusSub =
      "Present this QR code to the claiming booth to collect your race bib and singlet.";
    StatusIcon = CheckCircle2;
  } else if (pass.status === "rejected") {
    statusBannerClass = "bg-rose-50 border-rose-200 text-rose-950";
    statusTitle = "Payment Not Verified";
    statusSub =
      pass.rejection_reason ||
      "Please contact the race organizer with your GCash receipt.";
    StatusIcon = XCircle;
  }

  const isPending = pass.status === "pending" && !pass.kit_claimed;

  return (
    <article className="print-pass-sheet rounded-2xl bg-white border border-paper-200 shadow-sm overflow-hidden">
      <div className="bg-abyss text-white px-5 py-5 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <img
            src="/brand/genx-racereg-logo.jpg"
            alt="GEN-X RUNNING"
            className="w-11 h-11 rounded-full object-cover ring-1 ring-track-400/60 shrink-0"
          />
          <div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-white">
              {pass.event_title}
            </h2>
            <p className="text-sm text-track-300 flex items-center gap-1.5 mt-0.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              {pass.venue}, {pass.city}
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="text-xs text-slate-400">Registration Code</p>
          <p className="font-display font-extrabold text-2xl text-track-300 tabular-nums tracking-wide">
            {pass.registration_code}
          </p>
        </div>
      </div>

      <div className={`px-5 py-3.5 sm:px-7 border-b flex items-start gap-3 ${statusBannerClass}`}>
        <StatusIcon className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-bold">{statusTitle}</p>
          <p className="text-sm opacity-90">{statusSub}</p>
        </div>
      </div>

      <div className="p-5 sm:p-7 grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 items-start">
        <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-paper-50 border border-paper-200">
          {pass.is_masked ? (
            <div className="w-[196px] h-[196px] rounded-xl bg-paper-100 border border-dashed border-slate-300 flex flex-col items-center justify-center p-4 text-center gap-2">
              <ShieldCheck className="w-8 h-8 text-slate-400" />
              <p className="text-xs font-bold text-slate-700">
                QR Hidden for Privacy
              </p>
              <p className="text-[11px] text-slate-500 leading-snug">
                Enter your exact Registration Code to unlock your claiming QR.
              </p>
            </div>
          ) : (
            <div className={isPending ? "opacity-40 grayscale pointer-events-none select-none" : ""}>
              <QrCodeCanvas
                value={fullPassUrl}
                size={196}
                downloadName={`${pass.registration_code}-race-pass.png`}
              />
            </div>
          )}
          <p className="text-xs text-slate-500 text-center mt-2">
            {pass.is_masked
              ? "Protected under RA 10173"
              : isPending
              ? "QR activates after GCash approval"
              : isVirtual
              ? "Digital E-Bib QR"
              : "Scan at Race-Kit Claiming Booth"}
          </p>
        </div>

        <div className="space-y-5">
          {pass.is_masked && (
            <div className="rounded-xl bg-sky-50 border border-sky-200 p-3.5 text-xs sm:text-sm text-sky-950">
              For your privacy (<strong>RA 10173</strong>), personal details,
              payment amounts, and the claiming QR are masked when searching by
              email, mobile, or GCash ref #. Enter your exact{" "}
              <strong>Registration Code</strong> (e.g.{" "}
              <span className="font-mono font-semibold">GENX-XXXXXX</span>)
              from your confirmation email to view your full Race Pass.
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-5 border-b border-paper-200">
            <div>
              <p className="text-xs text-slate-500">Runner</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {pass.full_name}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Category</p>
              <p className="text-base font-bold text-slate-900 mt-0.5">
                {pass.category_name}
              </p>
            </div>
            {!hideSinglet && (
              <div>
                <p className="text-xs text-slate-500">
                  {isVirtual ? "Finisher Shirt Size" : "Singlet Size"}
                </p>
                <p className="font-display font-extrabold text-2xl text-track-700 leading-none mt-1">
                  {pass.shirt_size_code}
                </p>
              </div>
            )}
            <div>
              <p className="text-xs text-slate-500">
                {isVirtual ? "E-Bib #" : "Race Bib #"}
              </p>
              <p className="text-base font-bold text-slate-900 tabular-nums mt-0.5">
                {pass.bib_number || "Pending"}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {isVirtual ? "Challenge Window" : "Race Date"}
              </p>
              <p className="text-sm font-semibold text-slate-900 mt-0.5">
                {isVirtual
                  ? formatEventDateRange(pass)
                  : formatEventDate(pass.event_date)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">
                {isFreeDigital ? "Entry Type" : "GCash Ref #"}
              </p>
              <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                {isFreeDigital ? "Free Digital (₱0)" : pass.gcash_ref_no}
              </p>
            </div>
          </div>

          {!pass.is_masked && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="space-y-1">
                <p className="text-xs text-slate-500">
                  {isFreeDigital ? "Entry Summary" : "Payment Breakdown"}
                </p>
                {isFreeDigital ? (
                  <p className="text-slate-700">
                    No GCash payment required — Digital E-Bib &amp; Live Leaderboard access included.
                  </p>
                ) : (
                  <>
                    <p className="text-slate-700 tabular-nums">
                      Race fee ({pass.pricing_tier === "early_bird" ? "Early Bird" : "Regular"}):{" "}
                      <span className="font-semibold text-slate-900">
                        {formatPhp(pass.race_fee_php)}
                      </span>
                      {pass.promo_free_slot && (
                        <span className="ml-1.5 inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                          10+1 Free Slot
                        </span>
                      )}
                    </p>
                    {pass.discount_type && pass.discount_type !== "none" && (
                      <p className="text-emerald-700 tabular-nums">
                        Discount ({pass.discount_type.toUpperCase()}):{" "}
                        <span className="font-semibold">
                          -{formatPhp(pass.discount_amount_php ?? 0)}
                        </span>
                        {pass.discount_id_number ? ` (ID #${pass.discount_id_number})` : ""}
                      </p>
                    )}
                    <p className="text-slate-700 tabular-nums">
                      Web admin fee:{" "}
                      {pass.organizer_absorbs_admin_fee ? (
                        <span className="font-semibold text-emerald-700">
                          ₱0 (Covered by organizer)
                        </span>
                      ) : (
                        <span className="font-semibold text-slate-900">
                          {formatPhp(pass.admin_fee_php)}
                        </span>
                      )}
                    </p>
                    {(pass.shipping_fee_php ?? 0) > 0 && (
                      <p className="text-slate-700 tabular-nums">
                        Shipping fee:{" "}
                        <span className="font-semibold text-slate-900">
                          {formatPhp(pass.shipping_fee_php ?? 0)}
                        </span>
                      </p>
                    )}
                    <p className="text-slate-900 font-bold tabular-nums">
                      Total paid via GCash: {formatPhp(pass.total_fee_php)}
                    </p>
                  </>
                )}
              </div>

              <div className="space-y-1">
                <p className="text-xs text-slate-500">
                  {isVirtual
                    ? "Format, Waiver & Organizer"
                    : "Claiming, Waiver & Organizer"}
                </p>
                <p className="text-slate-700">
                  {isVirtual ? "Run Format: " : "Kit Claiming: "}
                  <span className="font-semibold text-slate-900">
                    {pass.claiming_method === "shipping"
                      ? "Ship Race Kit"
                      : isVirtual
                      ? "Virtual Run"
                      : "Booth Pickup"}
                  </span>
                </p>
                {pass.claiming_method === "shipping" && pass.shipping_address && (
                  <p className="text-xs text-slate-600">
                    Delivery: {pass.shipping_address}
                  </p>
                )}
                <p className="text-slate-700 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Accepted {formatTimestamp(pass.waiver_accepted_at)}</span>
                </p>
                <p className="text-slate-700">
                  Organizer: <span className="font-medium text-slate-900">{pass.organizer_name}</span>
                </p>
                {(resolvedClubName || pass.event_slug === "new-year-new-me-2027") && (
                  <div className="space-y-0.5">
                    {resolvedClubName && (
                      <p className="text-slate-700">
                        Club / Team:{" "}
                        <span className="font-semibold text-slate-900 break-words">
                          {resolvedClubName}
                        </span>
                      </p>
                    )}
                    {pass.event_slug === "new-year-new-me-2027" && (
                      <p className="text-[11px] text-slate-500">
                        Club names locked on Jan 1, 2027. Need a typo fix? Email{" "}
                        <a
                          href="mailto:hello@genxrunning.com"
                          className="text-track-700 hover:underline font-medium"
                        >
                          hello@genxrunning.com
                        </a>
                        .
                      </p>
                    )}
                  </div>
                )}
                {pass.organizer_contact && (
                  <p className="text-slate-600 break-words">
                    {pass.organizer_contact
                      .split(/(\s*[·|,]\s*)/)
                      .map((part, idx) => {
                        const trimmed = part.trim();
                        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
                          return (
                            <a
                              key={idx}
                              href={`mailto:${trimmed}`}
                              className="text-track-700 hover:underline font-medium break-all"
                            >
                              {trimmed}
                            </a>
                          );
                        }
                        if (/^(https?:\/\/|www\.|fb\.com\/|facebook\.com\/)/i.test(trimmed)) {
                          const href = /^https?:\/\//i.test(trimmed)
                            ? trimmed
                            : `https://${trimmed}`;
                          const shortLabel = trimmed
                            .replace(/^https?:\/\//i, "")
                            .replace(/^www\./i, "")
                            .replace(/\/+$/, "");
                          return (
                            <a
                              key={idx}
                              href={href}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-track-700 hover:underline font-medium break-words"
                            >
                              {shortLabel}
                            </a>
                          );
                        }
                        return <span key={idx}>{part}</span>;
                      })}
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="no-print pt-2 flex flex-wrap items-center gap-2.5">
            {!pass.is_masked && (
              <>
                <button
                  type="button"
                  onClick={() => setShowSendOff(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-sm font-bold transition-colors duration-150"
                >
                  <Sparkles className="w-4 h-4" />
                  Create &ldquo;I&rsquo;m Running!&rdquo; Photo
                </button>

                {isVirtual && (() => {
                  const canDownloadEbib =
                    pass.status === "approved" &&
                    Boolean(pass.bib_number?.trim());
                  return (
                    <div className="inline-flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={handleDownloadEbib}
                        disabled={!canDownloadEbib || downloadingEbib}
                        title={
                          canDownloadEbib
                            ? "Download your Digital E-Bib (PNG)"
                            : "E-Bib unlocks after GCash approval"
                        }
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors duration-150"
                      >
                        <Download className="w-4 h-4" />
                        {downloadingEbib
                          ? "Generating E-Bib…"
                          : canDownloadEbib
                            ? "Download E-Bib (PNG)"
                            : "E-Bib Locked"}
                      </button>
                      {!canDownloadEbib && (
                        <span className="text-[11px] font-medium text-amber-800">
                          E-Bib unlocks after GCash approval
                        </span>
                      )}
                    </div>
                  );
                })()}

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-semibold transition-colors duration-150"
                >
                  {copied ? <Check className="w-4 h-4 text-track-300" /> : <Copy className="w-4 h-4" />}
                  {copied ? "Pass link copied" : "Copy pass link"}
                </button>

                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-800 text-sm font-semibold transition-colors duration-150"
                >
                  <Printer className="w-4 h-4" />
                  Print / Save PDF
                </button>
              </>
            )}

            {showEventLink && (
              <Link
                href={`/r/${pass.event_slug}`}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-paper-100 border border-paper-200 text-track-700 hover:text-petroleum-900 text-sm font-semibold transition-colors duration-150"
              >
                Event page
              </Link>
            )}
          </div>
        </div>
      </div>

      {pass.event_type === "virtual" && !pass.is_masked && (
        <VirtualRunnerPortal pass={pass} />
      )}

      {showSendOff && (
        <SendOffCardGenerator
          pass={pass}
          onClose={() => setShowSendOff(false)}
        />
      )}

      <CanvasExportModal
        item={exportItem}
        onClose={() => setExportItem(null)}
      />
    </article>
  );
}
