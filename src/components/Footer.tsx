import { ExternalLink } from "lucide-react";
import Link from "next/link";

export function Footer() {
  return (
    <footer className="no-print bg-abyss text-slate-300 border-t border-petroleum-800 mt-auto">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
        <a
          href="https://genxrunning.com"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 group"
        >
          <img
            src="/brand/genx-racereg-logo.jpg"
            alt="GEN-X RUNNING"
            className="w-8 h-8 rounded-full object-cover ring-1 ring-track-400/50"
          />
          <div>
            <p className="text-sm font-semibold text-white group-hover:text-track-300 transition-colors duration-150">
              GenX-Racereg by GEN-X RUNNING
            </p>
            <p className="text-xs text-slate-400">
              Live app: reg.genxrunning.com &middot; Organizer info: racereg.genxrunning.com
            </p>
          </div>
        </a>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <a
            href="https://racereg.genxrunning.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-track-300 hover:text-white transition-colors duration-150"
          >
            Organize a Race?
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="https://www.facebook.com/GenXRunning/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors duration-150"
          >
            GenX-Racereg Support
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
          <a
            href="mailto:hello@genxrunning.com"
            className="text-slate-300 hover:text-white transition-colors duration-150"
          >
            hello@genxrunning.com
          </a>
          <Link
            href="/pass"
            className="text-slate-300 hover:text-white transition-colors duration-150"
          >
            Race Pass Lookup
          </Link>
          <Link
            href="/terms"
            className="text-slate-300 hover:text-white transition-colors duration-150"
          >
            Terms
          </Link>
          <Link
            href="/privacy"
            className="text-slate-300 hover:text-white transition-colors duration-150"
          >
            Privacy
          </Link>
          <Link
            href="/admin"
            className="text-slate-300 hover:text-white transition-colors duration-150"
          >
            Organizer &amp; Admin
          </Link>
        </div>
      </div>
    </footer>
  );
}
