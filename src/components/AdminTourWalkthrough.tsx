"use client";

import { ChevronLeft, ChevronRight, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

export const ADMIN_TOUR_STORAGE_KEY = "genx_admin_tour_done_v1";

export interface AdminTourStep {
  selector: string;
  title: string;
  description: string;
}

export const ADMIN_TOUR_STEPS: AdminTourStep[] = [
  {
    selector: '[data-tour="event-kpis"]',
    title: "Switch Events & Track Fees",
    description:
      "Use the pinned event switcher to stay oriented, and track Pending Review, Approved Runners, Kits Claimed, and your Web Admin Fee Due at a glance."
  },
  {
    selector: '[data-tour="verify-receipts"]',
    title: "Verify GCash Receipts",
    description:
      "Check the GCash Ref # and private receipt screenshot, then Approve & Assign Bib in one click — or use preset rejection chips to release stock."
  },
  {
    selector: '[data-tour="slots-stock"]',
    title: "Monitor Slots & Singlet Stock",
    description:
      "Sold-out categories and shirt sizes lock automatically so you never oversell. Track complimentary VIP/crew kits separately at ₱0 billing."
  },
  {
    selector: '[data-tour="crew-pin"]',
    title: "Share Crew PIN for Race Day",
    description:
      "Give volunteers the /scan link and this PIN to claim kits by QR and run the finish-line timer — no admin password needed."
  },
  {
    selector: '[data-tour="promote-tools"]',
    title: "Promote & Wrap Up",
    description:
      "Share your scan-to-register QR card, send reminders in one tap, upload results CSV, and link official race photos."
  }
];

export const VIRTUAL_TOUR_STEPS: AdminTourStep[] = [
  {
    selector: '[data-tour="event-kpis"]',
    title: "Switch Events & Track KPIs",
    description:
      "Track Total Registered, Medal Waitlist, Verified Finishers, Total Collected, and your Web Admin Fee — with ₱0 fee on Free Digital entries."
  },
  {
    selector: '[data-tour="verify-receipts"]',
    title: "Verify Paid Upgrades & Receipts",
    description:
      "Inspect GCash Ref # and private receipt screenshots, then Approve to unlock the runner's Digital E-Bib and QR Race Pass."
  },
  {
    selector: '[data-tour="promote-tools"]',
    title: "Upload Custom E-Bib & E-Certificate Templates",
    description:
      "Upload your Canva PNG backgrounds, position fields with X/Y sliders, and check the Live Preview before runners download them."
  },
  {
    selector: '[data-tour="event-kpis"]',
    title: "Review Run-Proof Queue",
    description:
      "Check private activity screenshots and fast-pace flags. Approving logs automatically updates verified KM and unlocks the E-Certificate at target KM."
  },
  {
    selector: '[data-tour="promote-tools"]',
    title: "Fulfill Kits & Export CSVs",
    description:
      "Track 5-region shipping (NCR–Island), download Supplier Order CSV and J&T Waybill CSV, and send updates with 1-click SMS templates."
  }
];

export function hasCompletedAdminTour(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage.getItem(ADMIN_TOUR_STORAGE_KEY) === "1"
    );
  } catch {
    return false;
  }
}

export function markAdminTourCompleted(): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ADMIN_TOUR_STORAGE_KEY, "1");
    }
  } catch {
    // Ignore storage errors (private browsing / restricted storage)
  }
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface AdminTourWalkthroughProps {
  open: boolean;
  onClose: () => void;
  steps?: AdminTourStep[];
  initialMode?: "regular" | "virtual";
}

export function AdminTourWalkthrough({
  open,
  onClose,
  steps,
  initialMode = "regular"
}: AdminTourWalkthroughProps) {
  const [tourMode, setTourMode] = useState<"regular" | "virtual">(initialMode);
  const [stepIndex, setStepIndex] = useState(0);
  const [rect, setRect] = useState<SpotlightRect | null>(null);
  const [isMobile, setIsMobile] = useState(false);

  const activeSteps =
    steps ?? (tourMode === "virtual" ? VIRTUAL_TOUR_STEPS : ADMIN_TOUR_STEPS);
  const currentStep = activeSteps[stepIndex] ?? activeSteps[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex >= activeSteps.length - 1;

  useEffect(() => {
    if (open) {
      setTourMode(initialMode);
      setStepIndex(0);
    }
  }, [open, initialMode]);

  const finishTour = useCallback(() => {
    markAdminTourCompleted();
    onClose();
  }, [onClose]);

  const measureTarget = useCallback(() => {
    if (typeof window === "undefined" || !currentStep) return;
    setIsMobile(window.innerWidth < 640);
    const el = document.querySelector(currentStep.selector);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (
      r.width < 4 ||
      r.height < 4 ||
      r.bottom <= 0 ||
      r.top >= window.innerHeight
    ) {
      setRect(null);
      return;
    }
    const pad = 8;
    const top = Math.max(4, r.top - pad);
    const left = Math.max(4, r.left - pad);
    const width = Math.min(window.innerWidth - left - 4, r.width + pad * 2);
    const height = Math.min(window.innerHeight - top - 4, r.height + pad * 2);
    if (width < 8 || height < 8) {
      setRect(null);
      return;
    }
    setRect({ top, left, width, height });
  }, [currentStep]);

  useEffect(() => {
    if (!open) {
      setStepIndex(0);
      setRect(null);
      return;
    }
    const el = document.querySelector(currentStep.selector);
    if (el) {
      el.scrollIntoView({ behavior: "auto", block: "center" });
    }
    const raf = window.requestAnimationFrame(measureTarget);
    const t1 = window.setTimeout(measureTarget, 150);
    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, { passive: true });
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(t1);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget);
    };
  }, [open, stepIndex, currentStep, measureTarget]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        finishTour();
      } else if (e.key === "ArrowRight" && !isLast) {
        setStepIndex((i) => Math.min(activeSteps.length - 1, i + 1));
      } else if (e.key === "ArrowLeft" && !isFirst) {
        setStepIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, finishTour, isFirst, isLast, activeSteps.length]);

  if (!open || !currentStep) return null;

  // Desktop tooltip placement (clamped cleanly inside viewport so footer buttons never clip)
  const cardWidth = 360;
  const estimatedHeight = 340;
  let desktopStyle: React.CSSProperties | undefined;
  if (!isMobile && rect && typeof window !== "undefined") {
    const pad = 16;
    const spaceBelow = window.innerHeight - (rect.top + rect.height);
    const placeBelow = spaceBelow >= estimatedHeight + pad || rect.top < estimatedHeight + pad;
    const maxTop = Math.max(pad, window.innerHeight - estimatedHeight - pad);
    const top = placeBelow
      ? Math.max(pad, Math.min(maxTop, rect.top + rect.height + 14))
      : Math.max(pad, Math.min(maxTop, rect.top - estimatedHeight - 14));
    const left = Math.max(
      pad,
      Math.min(window.innerWidth - cardWidth - pad, rect.left)
    );
    desktopStyle = { top, left, width: cardWidth };
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Quick Guide — Step ${stepIndex + 1} of ${activeSteps.length}`}
      className="no-print"
    >
      {/* Clickable backdrop layer (z-[45]: above sticky header/banner z-40, below Inspect modal z-50) */}
      <div
        className="fixed inset-0 z-[45] cursor-pointer"
        style={
          rect
            ? undefined
            : { backgroundColor: "rgba(4, 21, 30, 0.72)" }
        }
        onClick={finishTour}
        aria-hidden="true"
      />

      {/* Spotlight highlight box using box-shadow cutout */}
      {rect && (
        <div
          aria-hidden="true"
          className="fixed z-[45] rounded-2xl ring-2 ring-track-400 pointer-events-none transition-all duration-200"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: "0 0 0 9999px rgba(4, 21, 30, 0.72)"
          }}
        />
      )}

      {/* Positioned Tooltip Card (desktop) / Bottom Sheet (mobile) */}
      <div
        className={
          isMobile || !desktopStyle
            ? "fixed inset-x-3 bottom-3 z-[46] max-h-[85vh] overflow-y-auto rounded-2xl bg-white border border-paper-200 shadow-2xl p-4 space-y-3"
            : "fixed z-[46] max-h-[85vh] overflow-y-auto rounded-2xl bg-white border border-paper-200 shadow-2xl p-5 space-y-3.5 transition-all duration-200"
        }
        style={!isMobile && desktopStyle ? desktopStyle : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        {!steps && (
          <div className="inline-flex p-0.5 rounded-lg bg-paper-100 border border-paper-200 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => {
                setTourMode("regular");
                setStepIndex(0);
              }}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                tourMode === "regular"
                  ? "bg-abyss text-track-300"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Regular In-Person
            </button>
            <button
              type="button"
              onClick={() => {
                setTourMode("virtual");
                setStepIndex(0);
              }}
              className={`px-2.5 py-1 rounded-md transition-colors ${
                tourMode === "virtual"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Virtual Run
            </button>
          </div>
        )}

        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-track-700">
              <Sparkles className="w-3.5 h-3.5" />
              Step {stepIndex + 1} of {activeSteps.length}
            </span>
            <h3 className="font-display font-bold text-xl text-slate-900 leading-tight">
              {currentStep.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={finishTour}
            aria-label="Close quick guide"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-paper-100 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-slate-600 leading-relaxed">
          {currentStep.description}
        </p>

        {/* Progress dots */}
        <div className="flex items-center gap-1.5" aria-hidden="true">
          {activeSteps.map((_, idx) => (
            <span
              key={idx}
              className={`h-1.5 rounded-full transition-all duration-200 ${
                idx === stepIndex
                  ? "w-6 bg-track-600"
                  : idx < stepIndex
                  ? "w-2 bg-track-300"
                  : "w-2 bg-paper-200"
              }`}
            />
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={finishTour}
            className="text-xs font-semibold text-slate-500 hover:text-slate-900 underline underline-offset-2"
          >
            Skip Tour
          </button>

          <div className="flex items-center gap-2">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-paper-100 text-xs font-semibold text-slate-700"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}
            {isLast ? (
              <button
                type="button"
                onClick={finishTour}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-track-400 hover:bg-track-300 text-abyss text-xs font-extrabold"
              >
                Got it — Let&apos;s go!
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  setStepIndex((i) => Math.min(activeSteps.length - 1, i + 1))
                }
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
