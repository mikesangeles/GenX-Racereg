import type { Metadata } from "next";
import { OnboardingIntakeClient } from "@/components/OnboardingIntakeClient";

export const metadata: Metadata = {
  title: "Onboard Your Race | GenX-Racereg by GEN-X RUNNING",
  description:
    "Submit your fun run details, singlet/medal photos, and GCash QR to launch your branded GenX-Racereg page in 5 minutes at ₱0 upfront."
};

export default function OnboardPage() {
  return <OnboardingIntakeClient />;
}
