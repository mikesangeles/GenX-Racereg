"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const NAV_LINKS = [
  { href: "/", label: "Events" },
  { href: "/pass", label: "Race Pass" },
  { href: "/onboard", label: "Onboard Race" },
  { href: "/admin", label: "Admin Portal" }
];

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const isHeroTop =
    (pathname === "/" || pathname.startsWith("/r/")) && !scrolled && !mobileOpen;

  return (
    <header
      className={`no-print sticky top-0 z-40 transition-colors duration-200 ${
        isHeroTop
          ? "bg-abyss/90 backdrop-blur-md border-b border-petroleum-800/60"
          : "bg-abyss/95 backdrop-blur-md border-b border-petroleum-700/80 shadow-sm"
      }`}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="flex items-center gap-3 group shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-track-400 rounded-lg"
        >
          <img
            src="/brand/genx-racereg-logo.jpg"
            alt="GEN-X RUNNING"
            className="w-9 h-9 rounded-full object-cover ring-1 ring-track-400/60"
          />
          <div className="flex items-baseline gap-2">
            <span className="font-display font-extrabold text-2xl tracking-tight text-white">
              GenX-Racereg
            </span>
            <span className="hidden sm:inline text-xs font-medium text-track-300/90">
              by GEN-X RUNNING
            </span>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1" aria-label="Main">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/" || pathname.startsWith("/r/")
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors duration-150 ${
                  active
                    ? "bg-petroleum-800 text-track-300"
                    : "text-slate-200 hover:text-white hover:bg-petroleum-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="md:hidden p-2 rounded-lg text-slate-200 hover:text-white hover:bg-petroleum-800 transition-colors duration-150"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-petroleum-800 bg-abyss px-4 py-3 space-y-1">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/" || pathname.startsWith("/r/")
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`block px-3.5 py-2.5 rounded-lg text-base font-medium transition-colors duration-150 ${
                  active
                    ? "bg-petroleum-800 text-track-300"
                    : "text-slate-200 hover:bg-petroleum-900 hover:text-white"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
