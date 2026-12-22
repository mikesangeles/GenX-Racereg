import type { Metadata } from "next";
import { Suspense } from "react";
import { CrewScannerClient } from "@/components/CrewScannerClient";

export const metadata: Metadata = {
  title: "Crew QR Kit Scanner | GenX-Racereg"
};

export default function CrewScanPage() {
  return (
    <Suspense
      fallback={
        <main className="max-w-md mx-auto px-4 py-12 text-center text-sm text-slate-600">
          Loading scanner...
        </main>
      }
    >
      <CrewScannerClient />
    </Suspense>
  );
}
