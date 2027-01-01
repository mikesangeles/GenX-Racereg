"use client";

import { ChevronDown, ShieldCheck } from "lucide-react";

interface VirtualIntegrityRulesAccordionProps {
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

const INTEGRITY_RULES: Array<{ title: string; body: string }> = [
  {
    title: "Event Window",
    body: "Only runs completed between Jan 1, 2027 (12:00 AM PHT) and Jan 31, 2027 (11:59 PM PHT) count."
  },
  {
    title: "Valid Proof",
    body: "Screenshots or links must clearly show date & time, distance, moving/elapsed time, and pace from a recognized GPS app or watch (Strava, Garmin, Coros, Nike Run Club, Adidas Running, Samsung Health, Apple Fitness). Indoor treadmill runs are allowed only if logged from a calibrated watch/app showing date, duration, and distance."
  },
  {
    title: "No Duplicates or Edits",
    body: "Each activity may be submitted once only. Manual-entry-only logs, cropped/edited screenshots, vehicle-assisted tracks, or another person's activity will be rejected."
  },
  {
    title: "Audit & Verification",
    body: "GEN-X RUNNING may privately request uncropped screenshots, activity links, or .GPX/.TCX files before finalizing standings or issuing official titles. All Top 5 contenders are subject to the same review standard."
  },
  {
    title: "Provisional Standings & Review Window",
    body: "Standings are provisional until 48 hours after the Jan 31, 2027 deadline. Inquiries or appeals must be emailed privately to genxrunning@gmail.com within that 48-hour window."
  },
  {
    title: "Tie-Breakers",
    body: "Ties are broken by (1) highest verified total distance, then (2) earliest server timestamp reaching that mark, then (3) shared co-rank if still equal."
  },
  {
    title: "Finality",
    body: "All rulings are made consistently against these published rules. Once reviewed, the decision of the organizer is final and non-appealable."
  },
  {
    title: "Privacy & Safety",
    body: "Participants run at their own risk. Proof files remain private to authorized reviewers (RA 10173 compliant) and are scheduled for cleanup 30 to 60 days after final results lock. Top rankings earn official titles, featured spotlights, and winner e-certificates only (no monetary or physical prizes unless separately announced in writing)."
  }
];

export function VirtualIntegrityRulesAccordion({
  open,
  onOpenChange,
  className = ""
}: VirtualIntegrityRulesAccordionProps) {
  const controlledProps =
    typeof open === "boolean"
      ? {
          open,
          onToggle: (e: React.SyntheticEvent<HTMLDetailsElement>) => {
            onOpenChange?.(e.currentTarget.open);
          }
        }
      : {};

  return (
    <details
      {...controlledProps}
      className={`group rounded-xl border border-track-700/35 bg-abyss text-slate-100 overflow-hidden ${className}`}
    >
      <summary className="flex items-center justify-between gap-2 px-3 py-2.5 cursor-pointer select-none list-none text-xs font-semibold text-cyan-200 hover:bg-petroleum-900/60 transition-colors [&::-webkit-details-marker]:hidden">
        <span className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-4 h-4 text-cyan-300 shrink-0" />
          <span className="leading-snug">
            Submission Integrity &amp; Verification Rules (Tap to read)
          </span>
        </span>
        <ChevronDown className="w-4 h-4 text-cyan-300 shrink-0 transition-transform duration-200 group-open:rotate-180" />
      </summary>
      <div className="border-t border-track-700/30 px-3 py-2.5 bg-abyss/95">
        <ul className="space-y-1.5 text-[11px] leading-relaxed text-slate-200 list-disc pl-4 marker:text-cyan-300">
          {INTEGRITY_RULES.map((rule) => (
            <li key={rule.title}>
              <strong className="text-cyan-100 font-semibold">
                {rule.title}:
              </strong>{" "}
              {rule.title === "Provisional Standings & Review Window" ? (
                <>
                  Standings are provisional until 48 hours after the Jan 31, 2027 deadline. Inquiries or appeals must be emailed privately to{" "}
                  <a
                    href="mailto:genxrunning@gmail.com"
                    className="text-cyan-300 underline font-medium break-all"
                  >
                    genxrunning@gmail.com
                  </a>{" "}
                  within that 48-hour window.
                </>
              ) : (
                rule.body
              )}
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
