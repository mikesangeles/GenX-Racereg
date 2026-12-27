"use client";

import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Hash,
  MessageSquare,
  Package,
  ShieldCheck,
  Trash2,
  Trophy,
  X,
  XCircle
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { drawDefaultEbibToCanvas } from "@/lib/ebib";
import { formatPhp } from "@/lib/format";
import type { FulfillmentStatus } from "@/lib/types";
import { FULFILLMENT_STATUS_LABELS } from "@/lib/virtual";

interface DemoVirtualAdminProps {
  resetNonce: number;
  onShowToast: (msg: string) => void;
}

type VirtualDemoTab =
  | "registrations"
  | "proofs"
  | "fulfillment"
  | "templates"
  | "messages";

interface DemoVirtualReg {
  id: string;
  registration_code: string;
  bib_number: string;
  full_name: string;
  email: string;
  phone: string;
  category: string;
  target_km: number;
  reward_tier: "digital_free" | "medal_only" | "medal_shirt";
  medal_interest_waitlist: boolean;
  verified_km: number;
  finisher_verified: boolean;
  shirt_size?: string;
  shipping_region?: string;
  shipping_fee_php: number;
  item_fee_php: number;
  total_fee_php: number;
  gcash_ref_no: string;
  fulfillment_status: FulfillmentStatus;
  waiver_accepted_at: string;
}

interface DemoProofLog {
  id: string;
  reg_id: string;
  runner_name: string;
  bib_number: string;
  category: string;
  run_date: string;
  distance_km: number;
  elapsed_hms: string;
  avg_pace: string;
  source_app: string;
  flagged_fast_pace?: boolean;
  status: "pending" | "approved" | "rejected";
}

const DEMO_EVENT_TITLE = "PeakStride 2027 Virtual Run (Demo)";
const DEMO_EVENT_SLUG = "peakstride-2027-virtual-demo";

const INITIAL_REGS: DemoVirtualReg[] = [
  {
    id: "vr-1",
    registration_code: "PEAK-1001A",
    bib_number: "PS100K-001",
    full_name: "Marco Villanueva (Demo)",
    email: "marco.demo@example.invalid",
    phone: "0900 000 0001",
    category: "100K Ultra",
    target_km: 100,
    reward_tier: "medal_shirt",
    medal_interest_waitlist: true,
    verified_km: 102.4,
    finisher_verified: true,
    shirt_size: "L",
    shipping_region: "Visayas",
    item_fee_php: 1095,
    shipping_fee_php: 120,
    total_fee_php: 1215,
    gcash_ref_no: "DEMO-8841-2027",
    fulfillment_status: "preorder_paid",
    waiver_accepted_at: "Jan 1, 2027, 8:15 AM"
  },
  {
    id: "vr-2",
    registration_code: "PEAK-1002B",
    bib_number: "PS50K-001",
    full_name: "Clarissa Mendoza (Demo)",
    email: "clarissa.demo@example.invalid",
    phone: "0900 000 0002",
    category: "50K Challenge",
    target_km: 50,
    reward_tier: "medal_only",
    medal_interest_waitlist: true,
    verified_km: 51.8,
    finisher_verified: true,
    shipping_region: "NCR",
    item_fee_php: 595,
    shipping_fee_php: 100,
    total_fee_php: 695,
    gcash_ref_no: "DEMO-9920-2027",
    fulfillment_status: "in_production",
    waiver_accepted_at: "Jan 1, 2027, 9:02 AM"
  },
  {
    id: "vr-3",
    registration_code: "PEAK-1003C",
    bib_number: "PS50K-002",
    full_name: "Paolo Santos (Demo)",
    email: "paolo.demo@example.invalid",
    phone: "0900 000 0003",
    category: "50K Challenge",
    target_km: 50,
    reward_tier: "digital_free",
    medal_interest_waitlist: true,
    verified_km: 41.5,
    finisher_verified: false,
    item_fee_php: 0,
    shipping_fee_php: 0,
    total_fee_php: 0,
    gcash_ref_no: "FREE-DIGITAL",
    fulfillment_status: "none",
    waiver_accepted_at: "Jan 2, 2027, 7:40 AM"
  },
  {
    id: "vr-4",
    registration_code: "PEAK-1004D",
    bib_number: "PS25K-001",
    full_name: "Hannah Bautista (Demo)",
    email: "hannah.demo@example.invalid",
    phone: "0900 000 0004",
    category: "25K Starter",
    target_km: 25,
    reward_tier: "digital_free",
    medal_interest_waitlist: true,
    verified_km: 19.0,
    finisher_verified: false,
    item_fee_php: 0,
    shipping_fee_php: 0,
    total_fee_php: 0,
    gcash_ref_no: "FREE-DIGITAL",
    fulfillment_status: "none",
    waiver_accepted_at: "Jan 2, 2027, 11:12 AM"
  },
  {
    id: "vr-5",
    registration_code: "PEAK-1005E",
    bib_number: "PS25K-002",
    full_name: "Rafael Navarro (Demo)",
    email: "rafael.demo@example.invalid",
    phone: "0900 000 0005",
    category: "25K Starter",
    target_km: 25,
    reward_tier: "digital_free",
    medal_interest_waitlist: true,
    verified_km: 12.0,
    finisher_verified: false,
    item_fee_php: 0,
    shipping_fee_php: 0,
    total_fee_php: 0,
    gcash_ref_no: "FREE-DIGITAL",
    fulfillment_status: "none",
    waiver_accepted_at: "Jan 3, 2027, 6:55 AM"
  },
  {
    id: "vr-6",
    registration_code: "PEAK-1006F",
    bib_number: "PS5K-001",
    full_name: "Denise Aquino (Demo)",
    email: "denise.demo@example.invalid",
    phone: "0900 000 0006",
    category: "5K Fun Run",
    target_km: 5,
    reward_tier: "digital_free",
    medal_interest_waitlist: false,
    verified_km: 0,
    finisher_verified: false,
    item_fee_php: 0,
    shipping_fee_php: 0,
    total_fee_php: 0,
    gcash_ref_no: "FREE-DIGITAL",
    fulfillment_status: "none",
    waiver_accepted_at: "Jan 3, 2027, 4:20 PM"
  },
  {
    id: "vr-7",
    registration_code: "PEAK-1007G",
    bib_number: "PS5K-002",
    full_name: "Jeric Tolentino (Demo)",
    email: "jeric.demo@example.invalid",
    phone: "0900 000 0007",
    category: "5K Fun Run",
    target_km: 5,
    reward_tier: "digital_free",
    medal_interest_waitlist: false,
    verified_km: 0,
    finisher_verified: false,
    item_fee_php: 0,
    shipping_fee_php: 0,
    total_fee_php: 0,
    gcash_ref_no: "FREE-DIGITAL",
    fulfillment_status: "none",
    waiver_accepted_at: "Jan 4, 2027, 8:05 AM"
  },
  {
    id: "vr-8",
    registration_code: "PEAK-1008H",
    bib_number: "PS100K-002",
    full_name: "Bianca Reyes (Demo)",
    email: "bianca.demo@example.invalid",
    phone: "0900 000 0008",
    category: "100K Ultra",
    target_km: 100,
    reward_tier: "digital_free",
    medal_interest_waitlist: false,
    verified_km: 28.5,
    finisher_verified: false,
    item_fee_php: 0,
    shipping_fee_php: 0,
    total_fee_php: 0,
    gcash_ref_no: "FREE-DIGITAL",
    fulfillment_status: "none",
    waiver_accepted_at: "Jan 4, 2027, 5:30 PM"
  }
];

const INITIAL_PROOFS: DemoProofLog[] = [
  {
    id: "pl-1",
    reg_id: "vr-3",
    runner_name: "Paolo Santos (Demo)",
    bib_number: "PS50K-002",
    category: "50K Challenge",
    run_date: "Jan 22, 2027",
    distance_km: 10.0,
    elapsed_hms: "00:58:20",
    avg_pace: "5:50 /km",
    source_app: "Strava",
    status: "pending"
  },
  {
    id: "pl-2",
    reg_id: "vr-4",
    runner_name: "Hannah Bautista (Demo)",
    bib_number: "PS25K-001",
    category: "25K Starter",
    run_date: "Jan 23, 2027",
    distance_km: 8.0,
    elapsed_hms: "00:18:40",
    avg_pace: "2:20 /km",
    source_app: "Garmin Connect",
    flagged_fast_pace: true,
    status: "pending"
  },
  {
    id: "pl-3",
    reg_id: "vr-1",
    runner_name: "Marco Villanueva (Demo)",
    bib_number: "PS100K-001",
    category: "100K Ultra",
    run_date: "Jan 18, 2027",
    distance_km: 21.1,
    elapsed_hms: "02:04:15",
    avg_pace: "5:53 /km",
    source_app: "Strava",
    status: "approved"
  },
  {
    id: "pl-4",
    reg_id: "vr-2",
    runner_name: "Clarissa Mendoza (Demo)",
    bib_number: "PS50K-001",
    category: "50K Challenge",
    run_date: "Jan 19, 2027",
    distance_km: 15.0,
    elapsed_hms: "01:28:10",
    avg_pace: "5:52 /km",
    source_app: "Nike Run Club",
    status: "approved"
  },
  {
    id: "pl-5",
    reg_id: "vr-8",
    runner_name: "Bianca Reyes (Demo)",
    bib_number: "PS100K-002",
    category: "100K Ultra",
    run_date: "Jan 20, 2027",
    distance_km: 12.5,
    elapsed_hms: "01:12:40",
    avg_pace: "5:49 /km",
    source_app: "Apple Health",
    status: "approved"
  }
];

function formatTier(tier: DemoVirtualReg["reward_tier"]): string {
  if (tier === "medal_shirt") return "Medal + Finisher Shirt";
  if (tier === "medal_only") return "Medal Only";
  return "Free Digital (₱0)";
}

function downloadSampleCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const DEMO_TEMPLATES = [
  {
    id: "kickoff",
    title: "Challenge Kickoff Reminder",
    text: `Hi Runner! 🎉 PeakStride 2027 Virtual Run (Demo) is officially LIVE (Jan 1 – Jan 31, 2027)!\n\nOpen your Race Pass to download your Digital E-Bib and log your runs:\nhttps://reg.genxrunning.com/pass\n\nLog screenshots from Strava, Garmin, NRC, Apple Health, or treadmill runs. Good luck & enjoy every kilometer!`
  },
  {
    id: "proof",
    title: "Run Proof Submission Reminder",
    text: `Quick reminder! Don't forget to upload your run screenshots inside your Race Pass before the grace window closes (Feb 3, 2027).\n\nSubmit here: https://reg.genxrunning.com/pass\nCheck the live public leaderboard anytime — zero personal contact details shown!`
  },
  {
    id: "wrapup",
    title: "Wrap-Up & E-Certificate Unlock",
    text: `Congratulations on finishing PeakStride 2027 Virtual Run (Demo)! 🏅\n\nOnce your final runs are verified, open your Race Pass to download your Official E-Certificate (PNG) and Shareable Finisher Card:\nhttps://reg.genxrunning.com/pass`
  }
];

export function DemoVirtualAdmin({
  resetNonce,
  onShowToast
}: DemoVirtualAdminProps) {
  const [regs, setRegs] = useState<DemoVirtualReg[]>(INITIAL_REGS);
  const [proofs, setProofs] = useState<DemoProofLog[]>(INITIAL_PROOFS);
  const [activeTab, setActiveTab] = useState<VirtualDemoTab>("registrations");
  const [proofFilter, setProofFilter] = useState<"pending" | "approved" | "all">(
    "pending"
  );
  const [inspectReg, setInspectReg] = useState<DemoVirtualReg | null>(null);
  const [inspectProof, setInspectProof] = useState<DemoProofLog | null>(null);
  const [inspectReceiptReg, setInspectReceiptReg] =
    useState<DemoVirtualReg | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Template preview toggles & simulated X/Y sliders
  const [showBibQr, setShowBibQr] = useState(true);
  const [showCertName, setShowCertName] = useState(true);
  const [showCertStats, setShowCertStats] = useState(true);
  const [showCertDate, setShowCertDate] = useState(true);
  const [certNameX, setCertNameX] = useState(50);
  const [certNameY, setCertNameY] = useState(49);
  const [bibPosX, setBibPosX] = useState(50);
  const [bibPosY, setBibPosY] = useState(48);
  const [showDemoSizeChart, setShowDemoSizeChart] = useState(false);
  const [demoPreorderOpen, setDemoPreorderOpen] = useState(false);
  const ebibCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const certCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    setRegs(INITIAL_REGS);
    setProofs(INITIAL_PROOFS);
    setInspectReg(null);
    setInspectProof(null);
    setInspectReceiptReg(null);
    setProofFilter("pending");
    setActiveTab("registrations");
    setCertNameX(50);
    setCertNameY(49);
    setBibPosX(50);
    setBibPosY(48);
    setShowDemoSizeChart(false);
    setDemoPreorderOpen(false);
  }, [resetNonce]);

  useEffect(() => {
    if (activeTab !== "templates") return;
    if (ebibCanvasRef.current) {
      drawDefaultEbibToCanvas({
        canvas: ebibCanvasRef.current,
        data: {
          bib_number: "PS100K-001",
          runner_name: "Marco Villanueva",
          category_label: "100K Ultra",
          event_title: DEMO_EVENT_TITLE,
          reg_code: "PEAK-1001A"
        },
        organizerName: "PeakStride Club (Demo)",
        qrUrl: showBibQr
          ? `https://reg.genxrunning.com/r/${DEMO_EVENT_SLUG}/leaderboard`
          : undefined
      }).catch(() => {
        // ignore
      });
    }
    if (certCanvasRef.current) {
      const c = certCanvasRef.current;
      c.width = 1200;
      c.height = 800;
      const ctx = c.getContext("2d");
      if (ctx) {
        const g = ctx.createLinearGradient(0, 0, 1200, 800);
        g.addColorStop(0, "#04131C");
        g.addColorStop(1, "#0B2A3C");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 1200, 800);
        ctx.strokeStyle = "#5CE1E6";
        ctx.lineWidth = 6;
        ctx.strokeRect(42, 42, 1116, 716);
        ctx.textAlign = "center";
        ctx.fillStyle = "#5CE1E6";
        ctx.font = "bold 22px system-ui, sans-serif";
        ctx.fillText("OFFICIAL VIRTUAL RUN E-CERTIFICATE (DEMO)", 600, 145);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 40px system-ui, sans-serif";
        ctx.fillText(DEMO_EVENT_TITLE, 600, 220, 980);
        if (showCertName) {
          ctx.fillStyle = "#94A3B8";
          ctx.font = "22px system-ui, sans-serif";
          ctx.fillText("THIS CERTIFIES THAT", 600, 315);
          ctx.fillStyle = "#F8FAFC";
          ctx.font = "bold 56px system-ui, sans-serif";
          ctx.fillText("MARCO VILLANUEVA", 600, 395, 980);
        }
        if (showCertStats) {
          ctx.fillStyle = "#34D399";
          ctx.font = "bold 28px system-ui, sans-serif";
          ctx.fillText("100K ULTRA · 102.40 KM VERIFIED · 09:58:12", 600, 495, 980);
        }
        if (showCertDate) {
          ctx.fillStyle = "#CBD5E1";
          ctx.font = "22px system-ui, sans-serif";
          ctx.fillText("Completed Jan 28, 2027 · PS100K-001", 600, 585, 980);
        }
        ctx.fillStyle = "rgba(148, 163, 184, 0.8)";
        ctx.font = "18px system-ui, sans-serif";
        ctx.fillText("Sample Preview · Powered by GenX-Racereg", 600, 690);
      }
    }
  }, [activeTab, showBibQr, showCertName, showCertStats, showCertDate]);

  const kpis = useMemo(() => {
    const totalRegistered = regs.length;
    const freeCount = regs.filter((r) => r.reward_tier === "digital_free").length;
    const paidRegs = regs.filter((r) => r.reward_tier !== "digital_free");
    const waitlistCount = regs.filter((r) => r.medal_interest_waitlist).length;
    const verifiedFinishers = regs.filter((r) => r.finisher_verified).length;
    const totalCollected = paidRegs.reduce((sum, r) => sum + r.total_fee_php, 0);
    const pendingProofLogs = proofs.filter((p) => p.status === "pending").length;
    return {
      totalRegistered,
      freeCount,
      paidCount: paidRegs.length,
      waitlistCount,
      verifiedFinishers,
      totalCollected,
      feeDue: paidRegs.length * 30,
      pendingProofLogs
    };
  }, [regs, proofs]);

  const handleReviewProof = (
    proof: DemoProofLog,
    decision: "approved" | "rejected"
  ) => {
    if (proof.status === decision) return;
    setProofs((prev) =>
      prev.map((p) => (p.id === proof.id ? { ...p, status: decision } : p))
    );
    if (decision === "approved") {
      setRegs((prev) =>
        prev.map((r) => {
          if (r.id !== proof.reg_id) return r;
          const nextKm = Number((r.verified_km + proof.distance_km).toFixed(2));
          return {
            ...r,
            verified_km: nextKm,
            finisher_verified: nextKm >= r.target_km
          };
        })
      );
      onShowToast(
        `Approved ${proof.distance_km} km for ${proof.runner_name} (demo only).`
      );
    } else {
      onShowToast(`Rejected proof log for ${proof.runner_name} (demo only).`);
    }
    setInspectProof(null);
  };

  const handleFulfillmentChange = (id: string, status: FulfillmentStatus) => {
    setRegs((prev) =>
      prev.map((r) => (r.id === id ? { ...r, fulfillment_status: status } : r))
    );
    onShowToast(
      `Fulfillment updated to ${FULFILLMENT_STATUS_LABELS[status]} (demo only).`
    );
  };

  const handleCopy = async (id: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
      onShowToast(`Copied ${label}!`);
    } catch {
      onShowToast("Could not copy to clipboard.");
    }
  };

  const filteredProofs = proofs.filter((p) =>
    proofFilter === "all" ? true : p.status === proofFilter
  );
  const paidRows = regs.filter((r) => r.reward_tier !== "digital_free");

  return (
    <div className="space-y-6">
      {/* Virtual Event Header Card */}
      <div className="rounded-2xl bg-white border border-paper-200 p-4 sm:p-5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-slate-900">
              {DEMO_EVENT_TITLE}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
              Virtual Run · Published (Demo)
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600">
            Jan 1 – Jan 31, 2027 · Nationwide, Philippines · Free Digital (₱0) +
            Optional Paid Kit
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              handleCopy(
                "demo-link",
                `https://reg.genxrunning.com/r/${DEMO_EVENT_SLUG}`,
                "demo link"
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-paper-200 bg-paper-50 hover:bg-paper-100 text-slate-800 text-xs font-bold"
          >
            {copiedId === "demo-link" ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            Copy Demo Link
          </button>
          <a
            href="/onboard"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Launch Virtual Run
          </a>
        </div>
      </div>

      {/* Virtual KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4 tabular-nums">
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Total Registered</p>
          <p className="font-display font-extrabold text-3xl text-slate-900 mt-1">
            {kpis.totalRegistered}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {kpis.freeCount} Free Digital exempt · {kpis.paidCount} Paid Upgrades
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Medal Waitlist</p>
          <p className="font-display font-extrabold text-3xl text-indigo-700 mt-1">
            {kpis.waitlistCount}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Interested in physical kit
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Verified Finishers</p>
          <p className="font-display font-extrabold text-3xl text-emerald-700 mt-1">
            {kpis.verifiedFinishers}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Unlocked E-Certificate &amp; badge
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Paid Upgrades</p>
          <p className="font-display font-extrabold text-3xl text-slate-900 mt-1">
            {kpis.paidCount}
          </p>
          <p className="text-[11px] font-semibold text-emerald-700 mt-0.5">
            Total Collected: {formatPhp(kpis.totalCollected)}
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-semibold text-slate-500">
            Web Admin Fee Due ({kpis.paidCount} billable × ₱30)
          </p>
          <p className="font-display font-extrabold text-3xl text-abyss mt-1">
            {formatPhp(kpis.feeDue)}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {kpis.freeCount} Free Digital = ₱0
          </p>
        </div>
        <div className="rounded-2xl bg-white border border-paper-200 p-4">
          <p className="text-xs font-semibold text-slate-500">Pending Proof Logs</p>
          <p className="font-display font-extrabold text-3xl text-amber-600 mt-1">
            {kpis.pendingProofLogs}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Awaiting screenshot review
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["registrations", `Registrations (${regs.length})`],
            ["proofs", `Run-Proof Queue (${kpis.pendingProofLogs})`],
            ["fulfillment", `Fulfillment Tracker (${paidRows.length})`],
            ["templates", "Templates & Kit Preview"],
            ["messages", "1-Click Messenger / SMS"]
          ] as Array<[VirtualDemoTab, string]>
        ).map(([tabId, label]) => (
          <button
            key={tabId}
            type="button"
            onClick={() => setActiveTab(tabId)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
              activeTab === tabId
                ? "bg-abyss text-white"
                : "bg-white border border-paper-200 text-slate-700 hover:bg-paper-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Registrations */}
      {activeTab === "registrations" && (
        <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper-50 border-b border-paper-200 text-xs text-slate-600">
                <tr>
                  <th className="py-3 px-4 font-semibold">Runner</th>
                  <th className="py-3 px-4 font-semibold">Distance &amp; Entry Type</th>
                  <th className="py-3 px-4 font-semibold">Entry / Ref #</th>
                  <th className="py-3 px-4 font-semibold">E-Bib / Progress</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-paper-100">
                {regs.map((reg) => {
                  const isFree = reg.reward_tier === "digital_free";
                  return (
                    <tr key={reg.id} className="hover:bg-paper-50/70">
                      <td className="py-3 px-4">
                        <p className="font-bold text-slate-900">{reg.full_name}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {reg.registration_code}
                          {reg.medal_interest_waitlist ? " · Waitlist ★" : ""}
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">
                          {reg.category}
                        </p>
                        <p className="text-xs text-slate-600">
                          {formatTier(reg.reward_tier)}
                        </p>
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        {isFree ? (
                          <span className="inline-flex px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800 text-xs font-bold">
                            Free Digital · ₱0
                          </span>
                        ) : (
                          <div>
                            <p className="font-mono font-bold text-xs text-slate-900">
                              {reg.gcash_ref_no}
                            </p>
                            <p className="text-xs text-slate-600">
                              {formatPhp(reg.total_fee_php)}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <p className="font-mono font-bold text-xs text-slate-900">
                          {reg.bib_number}
                        </p>
                        <p
                          className={`text-xs font-semibold ${
                            reg.finisher_verified
                              ? "text-emerald-700"
                              : "text-slate-600"
                          }`}
                        >
                          {reg.verified_km.toFixed(1)} / {reg.target_km} km
                          {reg.finisher_verified ? " · Finisher" : ""}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectReg(reg)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-slate-800 text-xs font-semibold"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Inspect
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRegs((prev) => prev.filter((r) => r.id !== reg.id));
                            setProofs((prev) =>
                              prev.filter((p) => p.reg_id !== reg.id)
                            );
                            if (inspectReg?.id === reg.id) setInspectReg(null);
                            onShowToast(
                              `Removed ${reg.full_name} (demo only — Reset Demo restores).`
                            );
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold"
                          title="Simulate delete (client-side only)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Run-Proof Queue */}
      {activeTab === "proofs" && (
        <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-paper-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display font-bold text-xl text-slate-900">
              Run-Proof Review Queue
            </h3>
            <div className="flex gap-1.5">
              {(["pending", "approved", "all"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setProofFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold capitalize ${
                    proofFilter === f
                      ? "bg-abyss text-white"
                      : "bg-paper-100 text-slate-700"
                  }`}
                >
                  {f} (
                  {f === "all"
                    ? proofs.length
                    : proofs.filter((p) => p.status === f).length}
                  )
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-paper-100">
            {filteredProofs.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No proof logs match this filter.
              </p>
            ) : (
              filteredProofs.map((proof) => (
                <div
                  key={proof.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">
                        {proof.runner_name}
                      </span>
                      <span className="font-mono text-slate-500">
                        {proof.bib_number}
                      </span>
                      {proof.flagged_fast_pace && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                          <AlertTriangle className="w-3 h-3" />
                          Fast Pace ({proof.avg_pace})
                        </span>
                      )}
                    </div>
                    <p className="text-slate-600 tabular-nums">
                      {proof.run_date} · <strong>{proof.distance_km} km</strong>{" "}
                      · {proof.elapsed_hms} ({proof.avg_pace}) · {proof.source_app}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInspectProof(proof)}
                      className="px-3 py-1.5 rounded-lg bg-paper-100 hover:bg-paper-200 text-xs font-bold text-slate-800"
                    >
                      Inspect Proof
                    </button>
                    {proof.status === "pending" ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleReviewProof(proof, "approved")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewProof(proof, "rejected")}
                          className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold capitalize ${
                          proof.status === "approved"
                            ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {proof.status}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Fulfillment Tracker */}
      {activeTab === "fulfillment" && (
        <div className="rounded-2xl bg-white border border-paper-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-paper-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-xl text-slate-900">
                Physical Kit Fulfillment Tracker
              </h3>
              <p className="text-xs text-slate-500">
                Total Collected: {formatPhp(kpis.totalCollected)} (item + shipping, demo data)
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  const csv = [
                    "Tier,Category,Shirt Size,Qty",
                    "Medal Only,50K Challenge,,1",
                    "Medal + Finisher Shirt,100K Ultra,L,1"
                  ].join("\n");
                  downloadSampleCsv("demo-supplier-order-summary.csv", csv);
                  onShowToast("Downloaded sample Supplier Order CSV (demo).");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-abyss text-white text-xs font-bold"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Simulate Supplier CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const csv = [
                    "Recipient,Code,Region,Tier,Amount PHP",
                    "Marco Villanueva (Demo),PEAK-1001A,Visayas,Medal + Finisher Shirt,1215",
                    "Clarissa Mendoza (Demo),PEAK-1002B,NCR,Medal Only,695"
                  ].join("\n");
                  downloadSampleCsv("demo-jt-waybill-sheet.csv", csv);
                  onShowToast("Downloaded sample J&T Waybill CSV (demo).");
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-paper-100 hover:bg-paper-200 text-slate-900 text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5" />
                Simulate J&amp;T Waybill CSV
              </button>
            </div>
          </div>
          <div className="px-5 py-2.5 bg-paper-50 border-b border-paper-200">
            <p className="text-[11px] font-medium text-slate-600 tabular-nums">
              <span className="font-bold text-slate-800">
                Sample Regional Shipping Rates
              </span>{" "}
              (editable per event): NCR ₱100 · Luzon ₱100 · Visayas ₱120 ·
              Mindanao ₱130 · Island ₱150
            </p>
          </div>
          <div className="divide-y divide-paper-100">
            {paidRows.map((reg) => (
              <div
                key={reg.id}
                className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="text-xs space-y-0.5">
                  <p className="font-bold text-sm text-slate-900">
                    {reg.full_name}{" "}
                    <span className="font-mono text-xs text-slate-500">
                      {reg.registration_code}
                    </span>
                  </p>
                  <p className="text-slate-600">
                    Tier: <strong>{formatTier(reg.reward_tier)}</strong>
                    {reg.shirt_size ? ` · Shirt: ${reg.shirt_size}` : ""} · Region:{" "}
                    <strong>{reg.shipping_region}</strong>
                  </p>
                  <p className="text-slate-700 tabular-nums">
                    Item {formatPhp(reg.item_fee_php)} + Shipping{" "}
                    {formatPhp(reg.shipping_fee_php)} ={" "}
                    <strong>{formatPhp(reg.total_fee_php)}</strong> · Ref:{" "}
                    <span className="font-mono">{reg.gcash_ref_no}</span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setInspectReceiptReg(reg)}
                    className="px-3 py-1.5 rounded-lg bg-gcash-soft border border-blue-200 text-gcash-dark text-xs font-bold"
                  >
                    Inspect Receipt
                  </button>
                  <select
                    value={reg.fulfillment_status}
                    onChange={(e) =>
                      handleFulfillmentChange(
                        reg.id,
                        e.target.value as FulfillmentStatus
                      )
                    }
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold"
                  >
                    <option value="preorder_paid">Pre-Order Paid</option>
                    <option value="in_production">In Production</option>
                    <option value="packed">Packed</option>
                    <option value="shipped">Shipped</option>
                    <option value="delivered">Delivered</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Templates & Kit Preview */}
      {activeTab === "templates" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Hash className="w-4 h-4 text-track-700" />
                  <h4 className="font-display font-bold text-lg text-slate-900">
                    Custom E-Bib Template (Demo)
                  </h4>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showBibQr}
                    onChange={(e) => setShowBibQr(e.target.checked)}
                  />
                  Show QR
                </label>
              </div>
              <div className="rounded-xl overflow-hidden border border-paper-200 bg-paper-100">
                <canvas ref={ebibCanvasRef} className="w-full h-auto block" />
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px] bg-paper-50 border border-paper-200 rounded-xl p-3">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 flex justify-between">
                    <span>Bib # X (%)</span>
                    <span className="font-mono">{bibPosX}%</span>
                  </span>
                  <input
                    type="range"
                    min={20}
                    max={80}
                    value={bibPosX}
                    onChange={(e) => setBibPosX(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 flex justify-between">
                    <span>Bib # Y (%)</span>
                    <span className="font-mono">{bibPosY}%</span>
                  </span>
                  <input
                    type="range"
                    min={30}
                    max={70}
                    value={bibPosY}
                    onChange={(e) => setBibPosY(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                In live `/admin`, upload any Canva/Figma PNG or JPG and drag sliders to place every field. Runners download after approval (or immediately on Free Digital).
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-paper-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-track-700" />
                  <h4 className="font-display font-bold text-lg text-slate-900">
                    Custom E-Certificate (Demo)
                  </h4>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-700">
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showCertName}
                      onChange={(e) => setShowCertName(e.target.checked)}
                    />
                    Name
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showCertStats}
                      onChange={(e) => setShowCertStats(e.target.checked)}
                    />
                    Stats
                  </label>
                  <label className="inline-flex items-center gap-1 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showCertDate}
                      onChange={(e) => setShowCertDate(e.target.checked)}
                    />
                    Date
                  </label>
                </div>
              </div>
              <div className="rounded-xl overflow-hidden border border-paper-200 bg-paper-100">
                <canvas ref={certCanvasRef} className="w-full h-auto block" />
              </div>
              <div className="grid grid-cols-2 gap-3 text-[11px] bg-paper-50 border border-paper-200 rounded-xl p-3">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 flex justify-between">
                    <span>Name X (%)</span>
                    <span className="font-mono">{certNameX}%</span>
                  </span>
                  <input
                    type="range"
                    min={25}
                    max={75}
                    value={certNameX}
                    onChange={(e) => setCertNameX(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 flex justify-between">
                    <span>Name Y (%)</span>
                    <span className="font-mono">{certNameY}%</span>
                  </span>
                  <input
                    type="range"
                    min={32}
                    max={65}
                    value={certNameY}
                    onChange={(e) => setCertNameY(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </label>
              </div>
              <p className="text-[11px] text-slate-500">
                Unlocks automatically on `/pass` once verified KM reaches the target distance. Also supports optional client-side Runner Photos.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Collapsible Standard PH Size Chart Preview */}
            <div className="rounded-2xl bg-white border border-paper-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-sm text-slate-900">
                  Standard PH Unisex Dri-Fit Size Chart
                </h4>
                <button
                  type="button"
                  onClick={() => setShowDemoSizeChart((v) => !v)}
                  className="text-xs font-bold text-indigo-700 hover:text-indigo-900 underline underline-offset-2"
                >
                  {showDemoSizeChart ? "Hide Chart" : "Show Chart (in)"}
                </button>
              </div>
              {showDemoSizeChart ? (
                <div className="overflow-x-auto text-xs">
                  <table className="w-full text-left tabular-nums">
                    <thead className="text-slate-500 border-b border-paper-200">
                      <tr>
                        <th className="py-1 pr-2 font-semibold">Size</th>
                        <th className="py-1 px-2 font-semibold">XS</th>
                        <th className="py-1 px-2 font-semibold">S</th>
                        <th className="py-1 px-2 font-semibold">M</th>
                        <th className="py-1 px-2 font-semibold">L</th>
                        <th className="py-1 px-2 font-semibold">XL</th>
                        <th className="py-1 pl-2 font-semibold">2XL</th>
                      </tr>
                    </thead>
                    <tbody className="text-slate-700 divide-y divide-paper-100">
                      <tr>
                        <td className="py-1 pr-2 font-semibold">Chest</td>
                        <td className="py-1 px-2">18&quot;</td>
                        <td className="py-1 px-2">19&quot;</td>
                        <td className="py-1 px-2">20&quot;</td>
                        <td className="py-1 px-2">21&quot;</td>
                        <td className="py-1 px-2">22&quot;</td>
                        <td className="py-1 pl-2">23&quot;</td>
                      </tr>
                      <tr>
                        <td className="py-1 pr-2 font-semibold">Length</td>
                        <td className="py-1 px-2">25&quot;</td>
                        <td className="py-1 px-2">26&quot;</td>
                        <td className="py-1 px-2">27&quot;</td>
                        <td className="py-1 px-2">28&quot;</td>
                        <td className="py-1 px-2">29&quot;</td>
                        <td className="py-1 pl-2">30&quot;</td>
                      </tr>
                    </tbody>
                  </table>
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Shown automatically to runners selecting Finisher Shirt tiers.
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Compact collapsible reference (XS 18&quot;×25&quot; to 2XL 23&quot;×30&quot;) displayed on shirt tiers.
                </p>
              )}
            </div>

            {/* Simulated Pre-order Opens At Toggle */}
            <div className="rounded-2xl bg-white border border-paper-200 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="font-bold text-sm text-slate-900">
                  Pre-order Opens At Gate (Simulated)
                </h4>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demoPreorderOpen}
                    onChange={(e) => setDemoPreorderOpen(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  {demoPreorderOpen ? "Open" : "Hold Until Date"}
                </label>
              </div>
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                  demoPreorderOpen
                    ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                    : "bg-amber-50 border-amber-200 text-amber-900"
                }`}
              >
                {demoPreorderOpen
                  ? "On /pass: GCash QR, regional shipping, and Kit Upgrade form are LIVE."
                  : "On /pass: GCash details stay safely saved while runners see “Pre-orders open Jan 15, 2027”."}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 5: 1-Click Messenger / SMS Templates */}
      {activeTab === "messages" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {DEMO_TEMPLATES.map((tpl) => (
            <div
              key={tpl.id}
              className="rounded-2xl bg-white border border-paper-200 p-4 flex flex-col gap-3"
            >
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-indigo-700 shrink-0" />
                <h4 className="font-bold text-sm text-slate-900">{tpl.title}</h4>
              </div>
              <pre className="whitespace-pre-wrap text-xs text-slate-600 font-sans bg-paper-50 border border-paper-200 rounded-xl p-3 flex-1">
                {tpl.text}
              </pre>
              <button
                type="button"
                onClick={() => handleCopy(`tpl-${tpl.id}`, tpl.text, tpl.title)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-bold"
              >
                {copiedId === `tpl-${tpl.id}` ? (
                  <Check className="w-3.5 h-3.5 text-track-300" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedId === `tpl-${tpl.id}` ? "Copied!" : "Copy message"}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Inspect Registration Modal (Clean Free Digital vs Paid Upgrade) */}
      {inspectReg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectReg(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-xl text-slate-900">
                  {inspectReg.full_name}
                </h3>
                <p className="text-xs text-slate-500 font-mono">
                  {inspectReg.registration_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectReg(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg hover:bg-paper-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inspectReg.reward_tier === "digital_free" ? (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-4 space-y-1">
                <p className="text-xs font-semibold text-indigo-800">Entry Type</p>
                <p className="text-lg font-extrabold text-slate-900">
                  Free Digital (₱0)
                </p>
                <p className="text-xs text-slate-700">
                  Digital E-Bib #:{" "}
                  <strong className="font-mono">{inspectReg.bib_number}</strong>
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-gcash-soft border border-blue-200 p-4 space-y-1">
                <p className="text-xs font-semibold text-gcash-dark">
                  Paid Kit Upgrade (Sample)
                </p>
                <p className="text-lg font-extrabold text-slate-900 font-mono">
                  {inspectReg.gcash_ref_no}
                </p>
                <p className="text-xs text-slate-700">
                  {formatTier(inspectReg.reward_tier)} ·{" "}
                  <strong>{formatPhp(inspectReg.total_fee_php)}</strong>
                </p>
              </div>
            )}

            <div className="text-xs space-y-1.5 text-slate-700">
              <p>
                Category: <strong>{inspectReg.category}</strong>
              </p>
              <p>
                Progress:{" "}
                <strong>
                  {inspectReg.verified_km.toFixed(1)} / {inspectReg.target_km} km
                </strong>
              </p>
              <p>
                Contact: <strong>{inspectReg.email}</strong>
              </p>
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                Waiver accepted {inspectReg.waiver_accepted_at}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                onShowToast(
                  `Simulated resending approval email to ${inspectReg.email}.`
                );
              }}
              className="w-full py-2 rounded-xl border border-slate-300 bg-white hover:bg-paper-50 text-xs font-bold text-slate-800"
            >
              Resend Approval Email (Demo)
            </button>
          </div>
        </div>
      )}

      {/* Inspect Proof Log Modal */}
      {inspectProof && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectProof(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-xl text-slate-900">
                  Run Proof Screenshot (Sample)
                </h3>
                <p className="text-xs text-slate-500">
                  {inspectProof.runner_name} · {inspectProof.bib_number}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectProof(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg hover:bg-paper-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl bg-abyss text-white p-6 text-center space-y-2 border border-petroleum-700">
              <Trophy className="w-8 h-8 text-track-300 mx-auto" />
              <p className="text-xs uppercase tracking-wider text-track-300 font-bold">
                {inspectProof.source_app} Activity Placeholder
              </p>
              <p className="font-display font-extrabold text-3xl tabular-nums">
                {inspectProof.distance_km.toFixed(2)} km
              </p>
              <p className="text-xs text-slate-300 tabular-nums">
                Time: {inspectProof.elapsed_hms} · Pace: {inspectProof.avg_pace}
              </p>
            </div>
            {inspectProof.flagged_fast_pace && (
              <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Auto-flag: Faster than 2:30/km pace. Review carefully before approving.
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => handleReviewProof(inspectProof, "approved")}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve
              </button>
              <button
                type="button"
                onClick={() => handleReviewProof(inspectProof, "rejected")}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-xs font-bold"
              >
                <XCircle className="w-4 h-4" />
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inspect Paid Upgrade Receipt Placeholder Modal */}
      {inspectReceiptReg && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-abyss/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInspectReceiptReg(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-xl text-slate-900">
                  Sample GCash Receipt
                </h3>
                <p className="text-xs text-slate-500">
                  {inspectReceiptReg.full_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectReceiptReg(null)}
                aria-label="Close modal"
                className="p-1 rounded-lg hover:bg-paper-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl bg-gcash-soft border-2 border-dashed border-blue-300 p-6 text-center space-y-1.5">
              <Package className="w-8 h-8 text-gcash-dark mx-auto" />
              <p className="text-xs font-bold text-gcash-dark uppercase">
                Demo Receipt Placeholder — Not a Real Payment
              </p>
              <p className="font-mono font-extrabold text-xl text-slate-900">
                {inspectReceiptReg.gcash_ref_no}
              </p>
              <p className="text-sm font-bold text-slate-800 tabular-nums">
                {formatPhp(inspectReceiptReg.total_fee_php)}
              </p>
            </div>
            <p className="text-[11px] text-slate-500">
              In production, real receipts are stored in a private Supabase bucket and loaded via short-lived signed URLs.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
