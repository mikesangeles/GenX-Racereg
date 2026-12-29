"use client";

import {
  ArrowRight,
  Award,
  Calendar,
  MapPin,
  QrCode,
  Camera,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  Truck,
  Wallet,
  X
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listPublishedEvents } from "@/lib/data-service";
import {
  formatEventDateRange,
  formatPhp,
  getActiveCategoryPrice,
  isEarlyBirdActive
} from "@/lib/format";
import type { EventWithConfig } from "@/lib/types";
import { SavedRacePassBanner } from "./SavedRacePassBanner";

interface HomeEventsClientProps {
  initialEvents: EventWithConfig[];
}

export function HomeEventsClient({ initialEvents }: HomeEventsClientProps) {
  const [events, setEvents] = useState<EventWithConfig[]>(initialEvents);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "regular" | "virtual">("all");

  useEffect(() => {
    listPublishedEvents()
      .then((fresh) => {
        if (fresh.length > 0) {
          setEvents(fresh);
        }
      })
      .catch(() => {
        // Keep initialEvents fallback
      });
  }, []);

  const hasVirtualEvents = useMemo(
    () => events.some((ev) => ev.event_type === "virtual"),
    [events]
  );

  const filteredEvents = useMemo(() => {
    const byType =
      typeFilter === "all"
        ? events
        : events.filter((ev) =>
            typeFilter === "virtual"
              ? ev.event_type === "virtual"
              : ev.event_type !== "virtual"
          );
    const q = searchQuery.trim().toLowerCase();
    const matched = !q
      ? byType
      : byType.filter((ev) =>
          [
            ev.title,
            ev.city,
            ev.venue,
            ev.organizer_name,
            ev.slug,
            ev.subtitle,
            ev.description
          ]
            .filter(Boolean)
            .some((val) => val.toLowerCase().includes(q))
        );
    return [...matched].sort((a, b) => {
      const aFeat = a.is_featured ? 1 : 0;
      const bFeat = b.is_featured ? 1 : 0;
      if (aFeat !== bFeat) return bFeat - aFeat;
      if (aFeat && bFeat) {
        return (a.featured_order ?? 99) - (b.featured_order ?? 99);
      }
      return 0;
    });
  }, [events, searchQuery, typeFilter]);

  return (
    <div className="flex flex-col">
      <SavedRacePassBanner variant="home" />
      <section className="relative bg-abyss text-white overflow-hidden">
        <div
          className="absolute inset-0 pointer-events-none opacity-45"
          style={{
            background:
              "radial-gradient(circle at 80% 15%, rgba(74, 227, 232, 0.22), transparent 50%), radial-gradient(circle at 15% 85%, rgba(20, 184, 196, 0.16), transparent 45%)"
          }}
        />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center space-y-6">
          <h1 className="font-display font-extrabold text-5xl sm:text-7xl tracking-tight leading-[0.94] text-white max-w-4xl mx-auto">
            Sign up in minutes. Claim kits in seconds.
          </h1>
          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Built for both in-person community runs and nationwide virtual runs — direct GCash &middot; 0% gateway fee &middot; QR kit claiming &middot; Virtual Run proof review &amp; auto-filled E-Bib/E-Certificates.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row sm:flex-wrap items-center justify-center gap-3">
            <Link
              href="/onboard"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-bold text-base transition-colors duration-150"
            >
              <span className="flex flex-col items-start leading-tight text-left">
                <span>Host Your Own Race</span>
                <span className="text-[11px] font-semibold text-abyss/80">
                  For Race Organizers Only
                </span>
              </span>
              <ArrowRight className="w-5 h-5 shrink-0" />
            </Link>
            <Link
              href="/r/genx-fun-run-2027-demo-6ja"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-slate-600/80 text-slate-200 hover:text-white hover:border-track-400 font-semibold text-sm transition-colors duration-150"
            >
              Preview Regular Demo
            </Link>
            <Link
              href="/r/gen-x-virtual-run-demo-l46"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-indigo-400/60 text-indigo-100 hover:text-white hover:border-indigo-300 hover:bg-indigo-500/20 font-semibold text-sm transition-colors duration-150"
            >
              Preview Virtual Demo
            </Link>
            <Link
              href="/demo-admin"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-3.5 rounded-xl text-track-300 hover:text-white font-semibold text-sm underline underline-offset-4 decoration-track-400/50 hover:decoration-white transition-colors duration-150"
            >
              Try Interactive Admin Demo
            </Link>
          </div>
        </div>
      </section>

      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8">
        <div className="rounded-xl bg-white border border-paper-200 px-4 py-3 text-xs sm:text-sm text-slate-700 font-medium text-center space-y-1 sm:space-y-0">
          <span className="font-bold text-abyss mr-1.5">How it works:</span>
          <span>
            <strong>In-person:</strong> GCash &rarr; QR Pass &rarr; Claim kit on race day
          </span>
          <span className="hidden sm:inline mx-2 text-slate-300">|</span>
          <span className="block sm:inline">
            <strong>Virtual:</strong> Signup (Paid or Free ₱0) &rarr; Upload run proof &rarr; Unlock E-Certificate &amp; physical kit
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 tracking-tight">
              Open Community Races
            </h2>
            <p className="text-base text-slate-600 mt-1">
              Select an event to register online and generate your instant QR Race Pass.
            </p>
          </div>
          <Link
            href="/pass"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-track-700 hover:text-abyss transition-colors duration-150"
          >
            Already registered? Check Race Pass
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search race name, city, venue, or organizer..."
            aria-label="Search race events"
            className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-paper-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-track-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {filteredEvents.length === 0 ? (
          <div className="rounded-2xl bg-white border border-paper-200 p-8 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No race events matched &quot;{searchQuery}&quot;.
            </p>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="px-4 py-2 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-xs font-semibold transition-colors duration-150"
              >
                Show all races
              </button>
            )}
          </div>
        ) : (
        <div className="space-y-6">
        {hasVirtualEvents && (
          <div className="inline-flex p-1 rounded-xl bg-white border border-paper-200 shadow-sm">
            {(
              [
                { id: "all", label: "All Events" },
                { id: "regular", label: "Regular Runs" },
                { id: "virtual", label: "Virtual Runs" }
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors duration-150 ${
                  typeFilter === tab.id
                    ? "bg-abyss text-track-300"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {filteredEvents.map((ev) => {
            const prices = ev.categories.map(
              (c) => getActiveCategoryPrice(c, ev.early_bird_until).feePhp
            );
            const minFee = prices.length ? Math.min(...prices) : 0;
            const maxFee = prices.length ? Math.max(...prices) : 0;
            const isClosed = ev.status === "closed";
            const ebActive = !isClosed && isEarlyBirdActive(ev.early_bird_until);

            return (
              <Link
                key={ev.id}
                href={`/r/${ev.slug}`}
                className="group rounded-2xl bg-white border border-paper-200 overflow-hidden shadow-sm hover:border-track-600 transition-colors duration-150 flex flex-col"
              >
                <div className="relative w-full overflow-hidden bg-abyss">
                  <img
                    src={ev.poster_url || "/images/event-tagaytay-sunrise.jpg"}
                    alt={ev.title}
                    className={`w-full h-auto block group-hover:scale-[1.02] transition-transform duration-300 ${
                      isClosed ? "opacity-80" : ""
                    }`}
                  />
                  {(ev.is_featured ||
                    ev.event_type === "virtual" ||
                    ev.has_results ||
                    (ev.photo_links?.length ?? 0) > 0) && (
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      {ev.is_featured && (
                        <span
                          title="Featured"
                          aria-label="Featured race"
                          className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-amber-400/95 backdrop-blur-sm text-abyss shadow-md ring-1 ring-white/40"
                        >
                          <Star className="w-3.5 h-3.5 fill-abyss" />
                        </span>
                      )}
                      {ev.event_type === "virtual" && (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-950/45 backdrop-blur-md border border-white/30 text-white text-[10px] font-bold uppercase tracking-wider shadow-sm">
                          Virtual
                        </span>
                      )}
                      {ev.has_results && (
                        <span className="px-2.5 py-1 rounded-lg bg-track-400 text-abyss text-xs font-extrabold uppercase tracking-wide shadow">
                          Results available
                        </span>
                      )}
                      {(ev.photo_links?.length ?? 0) > 0 && (
                        <span className="px-2.5 py-1 rounded-lg bg-white text-abyss text-xs font-extrabold uppercase tracking-wide shadow">
                          Photos available
                        </span>
                      )}
                    </div>
                  )}
                  {isClosed && (
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-amber-400 text-abyss text-xs font-extrabold uppercase tracking-wide shadow">
                      Registration Closed
                    </span>
                  )}
                </div>

                <div className="bg-abyss px-5 py-3.5 text-white border-t border-petroleum-800/80">
                  <h3 className="font-display font-bold text-xl sm:text-2xl tracking-tight leading-tight">
                    {ev.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-track-300 mt-1 flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                    {ev.venue}, {ev.city}
                  </p>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <p className="text-sm text-slate-600 line-clamp-2">
                      {ev.subtitle || ev.description}
                    </p>
                    <p className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-track-700 shrink-0" />
                      {formatEventDateRange(ev)}
                    </p>
                    {isClosed && (
                      <p className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
                        Registration is already closed. Race Pass lookup remains open.
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-paper-200 flex items-center justify-between gap-3">
                    <div className="text-sm tabular-nums">
                      <span
                        className={`font-bold ${
                          minFee === 0 && maxFee === 0
                            ? "text-emerald-700"
                            : "text-slate-900"
                        }`}
                      >
                        {minFee === 0 && maxFee === 0
                          ? "FREE (₱0)"
                          : minFee === maxFee
                            ? formatPhp(minFee)
                            : `${formatPhp(minFee)} - ${formatPhp(maxFee)}`}
                      </span>
                      {ebActive && !(minFee === 0 && maxFee === 0) && (
                        <span className="block text-xs font-semibold text-track-700">
                          Early bird rates active
                        </span>
                      )}
                      <span className="block text-xs text-slate-500">
                        {minFee === 0 && maxFee === 0
                          ? "Free digital entry · optional paid upgrades"
                          : ev.organizer_absorbs_admin_fee || ev.admin_fee_php <= 0
                            ? "All-in price · no extra web fee"
                            : `${formatPhp(ev.admin_fee_php)} flat web fee`}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-abyss group-hover:text-track-700 transition-colors duration-150 shrink-0">
                      {isClosed ? "View Race Pass" : "Register"}
                      <ArrowRight className="w-4 h-4" />
                    </span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
        </div>
        )}
      </section>

      <section className="bg-white border-y border-paper-200 py-12 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-2xl">
              <h2 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 tracking-tight">
                Built for Philippine Race Organizers
              </h2>
              <p className="text-base text-slate-600 mt-1">
                Replace messy Google Forms and manual Excel tracking with a 5-minute concierge setup at ₱0 upfront cost.
              </p>
            </div>
            <a
              href="https://racereg.genxrunning.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-track-300 text-sm font-bold transition-colors duration-150 shrink-0 self-start sm:self-auto"
            >
              View Organizer Offer &amp; Guide PDF
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-gcash-soft text-gcash flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Direct GCash · 0% Gateway Fee
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Fees go straight to your own GCash. ₱0 upfront setup — only ₱30 per approved runner.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Live Stock, Promos &amp; Discounts
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Auto-lock sold-out slots and singlet sizes. Built-in 10+1 promos, Senior/PWD/Student discounts, shipping &amp; waivers.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Crew PIN QR Kit Scanner
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Give volunteers a simple /scan link and PIN to release kits fast with live progress by singlet size.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Timer className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Finish-Line QR Timer &amp; Results
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Synced Start Gun clocks per distance (10K/5K/3K). Scan bibs to publish ranked results &amp; finisher cards.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Viral &ldquo;I&rsquo;m Running!&rdquo; Photo Cards
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Auto-branded 1:1 &amp; 9:16 runner cards matching your poster colors, plus club &amp; barkada invite links.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Camera className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Print-Ready QR &amp; Event Photos
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Downloadable high-res QR codes for posters, photographer album credits, and 1-click reminder templates.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Award className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Virtual Runs (₱0 on Free Digital)
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Run-proof screenshot review, live leaderboards, and cumulative or single-run KM tracking — Free Digital entries pay ₱0 web fee.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Custom E-Bib &amp; E-Certificate Templates
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Upload your Canva PNG backgrounds, place runner fields with X/Y sliders, and auto-fill sharp PNG downloads on /pass.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                5-Region Shipping + J&amp;T Waybill CSV
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Built-in NCR, Luzon, Visayas, Mindanao &amp; Island rates, supplier order summary exports, and courier-ready waybill CSVs.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
            <span className="font-bold text-emerald-950">
              Simple, transparent fee: ₱30 flat per approved runner
            </span>
            <span className="text-emerald-800 text-xs sm:text-sm">
              vs. ₱60–₱190+ on big PH platforms &middot; ₱0 setup &amp; ₱0 for pending/rejected entries
            </span>
          </div>

          <div className="rounded-2xl bg-abyss text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border border-petroleum-800">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-track-300">
                Free Onboarding Bonus
              </p>
              <h3 className="font-display font-bold text-xl text-white">
                Custom Event Poster (with Embedded QR) + 15-Second Video Teaser
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                Once you sign up and send your singlet, medal, and event details, we create your launch-ready event poster with an embedded registration QR code plus a 15-second teaser video for Reels, TikTok, and Facebook.
              </p>
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-4">
            <Link
              href="/onboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss text-sm font-bold transition-colors duration-150"
            >
              Host Your Own Race (Organizers Only)
              <ArrowRight className="w-4 h-4 shrink-0" />
            </Link>
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-white text-sm font-semibold transition-colors duration-150"
            >
              Open Organizer &amp; Admin Portal
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
