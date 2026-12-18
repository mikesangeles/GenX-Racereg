import Link from "next/link";
import type { ReactNode } from "react";

export function LegalPage({
  title,
  updated,
  children
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  return (
    <main className="max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <Link href="/" className="text-sm font-semibold text-track-700 hover:underline">
        Back to events
      </Link>
      <h1 className="font-display font-bold text-3xl sm:text-4xl text-slate-900 mt-4">{title}</h1>
      <p className="text-xs text-slate-500 mt-1">Last updated: {updated}</p>
      <div className="mt-6 space-y-5 text-sm sm:text-base text-slate-700 leading-relaxed">
        {children}
      </div>
    </main>
  );
}

export function LegalSection({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-display font-bold text-lg text-slate-900">{heading}</h2>
      {children}
    </section>
  );
}
