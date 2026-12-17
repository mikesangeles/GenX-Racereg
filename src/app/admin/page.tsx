import type { Metadata } from "next";
import { AdminPortalClient } from "@/components/AdminPortalClient";

export const metadata: Metadata = {
  title: "Admin & Organizer Portal",
  description:
    "Manage events, verify GCash receipts, scan QR race passes for kit claiming, export CSVs, and track web admin fee billing."
};

export default function AdminPortalPage() {
  return <AdminPortalClient />;
}
