import type { Metadata } from "next";
import { DemoAdminClient } from "@/components/DemoAdminClient";

export const metadata: Metadata = {
  title: "Interactive Organizer Demo",
  description:
    "Try the GenX-Racereg Organizer Dashboard safely with sample data — zero login required."
};

export default function DemoAdminPage() {
  return <DemoAdminClient />;
}
