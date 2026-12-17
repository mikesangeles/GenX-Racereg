import type { Metadata } from "next";
import { RacePassLookupClient } from "@/components/RacePassLookupClient";

export const metadata: Metadata = {
  title: "QR Race Pass Lookup",
  description:
    "Look up your Philippine fun run registration status, bib number, and QR Race Pass without logging in."
};

export default function RacePassLookupPage() {
  return <RacePassLookupClient />;
}
