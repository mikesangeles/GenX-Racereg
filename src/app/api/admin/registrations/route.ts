import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function extractBucketPath(urlOrPath: string, bucket: string): string | null {
  const clean = urlOrPath.trim();
  if (!clean) return null;
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    return clean.replace(/^\/+/, "");
  }
  const marker = `/${bucket}/`;
  const idx = clean.indexOf(marker);
  if (idx === -1) return null;
  const after = clean.slice(idx + marker.length).split("?")[0];
  return after ? decodeURIComponent(after) : null;
}

export async function DELETE(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    registrationId?: string;
    eventId?: string;
  } | null;

  const registrationId = String(body?.registrationId ?? "").trim();
  if (!registrationId) {
    return NextResponse.json(
      { error: "registrationId is required." },
      { status: 400 }
    );
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const { data: reg, error: regErr } = await admin
    .from("registrations")
    .select("id, event_id, registration_code, receipt_url, discount_id_url")
    .eq("id", registrationId)
    .maybeSingle();

  if (regErr || !reg) {
    return NextResponse.json(
      { error: "Registration not found." },
      { status: 404 }
    );
  }

  if (profile.role !== "super_admin") {
    const { data: assign } = await admin
      .from("event_organizers")
      .select("event_id")
      .eq("event_id", reg.event_id)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!assign) {
      return NextResponse.json(
        { error: "Forbidden for this event." },
        { status: 403 }
      );
    }
  }

  // Clean up linked virtual_run_logs and private proof files (best-effort)
  const { data: proofLogs } = await admin
    .from("virtual_run_logs")
    .select("id, proof_path")
    .eq("registration_id", reg.id);

  if (proofLogs && proofLogs.length > 0) {
    const proofPaths = proofLogs
      .map((l) => extractBucketPath(String(l.proof_path || ""), "virtual-proofs"))
      .filter((p): p is string => Boolean(p));
    if (proofPaths.length > 0) {
      await admin.storage
        .from("virtual-proofs")
        .remove(proofPaths)
        .catch(() => null);
    }
    await admin
      .from("virtual_run_logs")
      .delete()
      .eq("registration_id", reg.id);
  }

  // Clean up private receipt / discount ID files if stored in race-receipts (best-effort)
  const receiptPaths: string[] = [];
  if (reg.receipt_url) {
    const p = extractBucketPath(String(reg.receipt_url), "race-receipts");
    if (p) receiptPaths.push(p);
  }
  if (reg.discount_id_url) {
    const p = extractBucketPath(String(reg.discount_id_url), "race-receipts");
    if (p) receiptPaths.push(p);
  }
  if (receiptPaths.length > 0) {
    await admin.storage
      .from("race-receipts")
      .remove(receiptPaths)
      .catch(() => null);
  }

  const { error: delErr } = await admin
    .from("registrations")
    .delete()
    .eq("id", reg.id);

  if (delErr) {
    return NextResponse.json(
      { error: delErr.message || "Could not delete registration." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    deletedId: reg.id,
    registrationCode: reg.registration_code
  });
}
