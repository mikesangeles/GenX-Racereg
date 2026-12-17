import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/client";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "GenX-Racereg",
    brand: "GEN-X RUNNING",
    mode: isSupabaseConfigured() ? "supabase" : "demo"
  });
}
