"use client";

import {
  ArrowRight,
  Calendar,
  MapPin,
  QrCode,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Truck,
  Users,
  Wallet,
  X
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { listPublishedEvents } from "@/lib/data-service";
import {
  formatEventDate,
  formatPhp,
  getActiveCategoryPrice,
  isEarlyBirdActive
} from "@/lib/format";
import type { EventWithConfig } from "@/lib/types";

interface HomeEventsClientProps {
  initialEvents: EventWithConfig[];
}

export function HomeEventsClient({ initialEvents }: HomeEventsClientProps) {
  const [events, setEvents] = useState<EventWithConfig[]>(initialEvents);
  const [searchQuery, setSearchQuery] = useState("");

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

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return events;
    return events.filter((ev) =>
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
  }, [events, searchQuery]);

  return (
    <div className="flex flex-col">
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
            Branded race pages, direct GCash payments with zero gateway cuts, live singlet stock limits, and QR race-kit claiming for community runs.
          </p>
          <div className="pt-2">
            <Link
              href="/onboard"
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-track-400 hover:bg-track-300 text-abyss font-bold text-base transition-colors duration-150"
            >
              Submit Race Details &amp; Assets
              <ArrowRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
      </section>

      <section className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-8">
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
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
                <div className="relative aspect-video w-full bg-petroleum-900 overflow-hidden">
                  <img
                    src={ev.poster_url || "/images/event-tagaytay-sunrise.jpg"}
                    alt={ev.title}
                    className={`w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300 ${
                      isClosed ? "opacity-80" : ""
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-abyss/90 via-abyss/20 to-transparent" />
                  {(ev.has_results || (ev.photo_links?.length ?? 0) > 0) && (
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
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
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <h3 className="font-display font-bold text-2xl sm:text-3xl tracking-tight leading-tight">
                      {ev.title}
                    </h3>
                    <p className="text-sm text-track-300 mt-0.5 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {ev.venue}, {ev.city}
                    </p>
                  </div>
                </div>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2">
                    <p className="text-sm text-slate-600 line-clamp-2">
                      {ev.subtitle || ev.description}
                    </p>
                    <p className="text-sm font-medium text-slate-800 flex items-center gap-1.5">
                      <Calendar className="w-4 h-4 text-track-700 shrink-0" />
                      {formatEventDate(ev.event_date)}
                    </p>
                    {isClosed && (
                      <p className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs font-semibold text-amber-900">
                        Registration is already closed. Race Pass lookup remains open.
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-paper-200 flex items-center justify-between gap-3">
                    <div className="text-sm tabular-nums">
                      <span className="font-bold text-slate-900">
                        {minFee === maxFee
                          ? formatPhp(minFee)
                          : `${formatPhp(minFee)} - ${formatPhp(maxFee)}`}
                      </span>
                      {ebActive && (
                        <span className="block text-xs font-semibold text-track-700">
                          Early bird rates active
                        </span>
                      )}
                      {ev.admin_fee_php > 0 && (
                        <span className="block text-xs text-slate-400">
                          Web admin fee applies at checkout
                        </span>
                      )}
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
              href="https://mikesangeles.github.io/GenX-Racereg/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-abyss hover:bg-petroleum-800 text-track-300 text-sm font-bold transition-colors duration-150 shrink-0 self-start sm:self-auto"
            >
              View Organizer Offer &amp; Guide PDF
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-gcash-soft text-gcash flex items-center justify-center">
                <Wallet className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Direct Organizer GCash
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Runners send fees straight to your own GCash QR and number with 0% payment gateway deductions.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                ₱0 Setup, Pay Per Runner
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                No monthly hosting fee. A transparent ₱30 web admin fee per approved runner keeps invoicing clean.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Auto Stock &amp; Waiver Control
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Sold-out race distances and singlet sizes lock automatically, with timestamped digital waivers built in.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <QrCode className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Phone QR Kit Claiming
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Approve GCash screenshots in one click and scan runner QR passes on race week to mark kits claimed.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                10+1 Group &amp; Team Promos
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Teams register in one GCash payment with automatic Buy N Get 1 Free lowest-fee waivers and individual QR passes.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Tag className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Senior / PWD / Student Discounts
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Configurable discount % on race fees with required ID number and ID photo upload verified right inside /admin.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Optional Race-Kit Shipping
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Let runners choose Booth Pickup (₱0) or flat-rate delivery with address capture and 1-click CSV export.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-paper-100 text-track-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Entitlements &amp; Installable App
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Zoomable singlet, shirt, and medal gallery plus Android &amp; iOS home-screen install support (PWA).
              </p>
            </div>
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
              Submit Race Details &amp; Assets
              <ArrowRight className="w-4 h-4" />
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
