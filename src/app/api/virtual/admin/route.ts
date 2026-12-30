import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { parseTargetKm } from "@/lib/virtual";
import type { FulfillmentStatus } from "@/lib/types";

export const dynamic = "force-dynamic";

async function authorizeEventStaff(eventId: string) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();
  if (!supabase || !admin) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Supabase is not configured." },
        { status: 503 }
      )
    };
  }

  const {
    data: { user }
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Unauthorized." }, { status: 401 })
    };
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Forbidden." }, { status: 403 })
    };
  }

  if (profile.role !== "super_admin") {
    const { data: assign } = await admin
      .from("event_organizers")
      .select("event_id")
      .eq("event_id", eventId)
      .eq("user_id", user.id)
      .maybeSingle();
    if (!assign) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { error: "Forbidden for this event." },
          { status: 403 }
        )
      };
    }
  }

  return { ok: true as const, user, admin };
}

export async function GET(req: NextRequest) {
  const eventId = req.nextUrl.searchParams.get("eventId")?.trim();
  if (!eventId) {
    return NextResponse.json({ error: "eventId is required." }, { status: 400 });
  }

  const auth = await authorizeEventStaff(eventId);
  if (!auth.ok) return auth.response;

  const [{ data: logs, error: logsErr }, { data: regs }, { data: cats }] =
    await Promise.all([
      auth.admin
        .from("virtual_run_logs")
        .select("*")
        .eq("event_id", eventId)
        .order("created_at", { ascending: false }),
      auth.admin
        .from("registrations")
        .select(
          "id, full_name, registration_code, category_id, status, reward_tier, medal_interest_waitlist, verified_km, virtual_finisher_verified, fulfillment_status, courier, tracking_number, shipped_at, shipping_region, shipping_address, engraving_name, phone, gcash_ref_no, receipt_url, total_fee_php"
        )
        .eq("event_id", eventId),
      auth.admin
        .from("race_categories")
        .select("id, name, distance_label")
        .eq("event_id", eventId)
    ]);

  if (logsErr) {
    return NextResponse.json({ error: logsErr.message }, { status: 400 });
  }

  const catMap = new Map((cats ?? []).map((c) => [c.id, c]));
  const regMap = new Map((regs ?? []).map((r) => [r.id, r]));

  const enrichedLogs = (logs ?? []).map((l) => {
    const r = regMap.get(l.registration_id);
    const c = r ? catMap.get(r.category_id) : undefined;
    return {
      ...l,
      runner_name: r?.full_name ?? "Unknown",
      registration_code: r?.registration_code ?? "",
      category_name: c?.name ?? "",
      target_km: parseTargetKm(c?.distance_label, c?.name)
    };
  });

  const regRows = regs ?? [];
  const paidStatuses = new Set([
    "preorder_paid",
    "in_production",
    "packed",
    "shipped",
    "delivered"
  ]);
  const paidUpgradeRows = regRows.filter(
    (r) =>
      (r.reward_tier === "medal_only" || r.reward_tier === "medal_shirt") &&
      paidStatuses.has(String(r.fulfillment_status || ""))
  );
  const paidRevenueRows = regRows.filter((r) => {
    const total = Number(r.total_fee_php ?? 0);
    if (total <= 0) return false;
    const isPaidUpgrade =
      (r.reward_tier === "medal_only" || r.reward_tier === "medal_shirt") &&
      paidStatuses.has(String(r.fulfillment_status || ""));
    const isUpfrontPaidApproved =
      r.status === "approved" &&
      r.reward_tier !== "digital_free" &&
      String(r.gcash_ref_no || "").toUpperCase() !== "FREE-DIGITAL";
    return isPaidUpgrade || isUpfrontPaidApproved;
  });
  const kpis = {
    totalRegistered: regRows.filter((r) => r.status !== "rejected").length,
    waitlistCount: regRows.filter((r) => r.medal_interest_waitlist).length,
    verifiedFinishers: regRows.filter((r) => r.virtual_finisher_verified).length,
    paidUpgrades: paidUpgradeRows.length,
    totalCollected: Math.round(
      paidRevenueRows.reduce((sum, r) => sum + Number(r.total_fee_php ?? 0), 0)
    ),
    totalVerifiedKm:
      Math.round(
        regRows.reduce((sum, r) => sum + Number(r.verified_km ?? 0), 0) * 100
      ) / 100,
    pendingProofLogs: enrichedLogs.filter((l) => l.status === "pending").length
  };

  return NextResponse.json(
    { ok: true, kpis, logs: enrichedLogs },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
        Pragma: "no-cache"
      }
    }
  );
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    eventId?: string;
    action?: "review_log" | "update_fulfillment";
    logId?: string;
    decision?: "approved" | "rejected";
    rejectionReason?: string;
    registrationId?: string;
    fulfillmentStatus?: FulfillmentStatus;
    courier?: string;
    trackingNumber?: string;
  } | null;

  if (!body?.eventId || !body?.action) {
    return NextResponse.json(
      { error: "eventId and action are required." },
      { status: 400 }
    );
  }

  const auth = await authorizeEventStaff(body.eventId);
  if (!auth.ok) return auth.response;

  if (body.action === "review_log") {
    if (!body.logId || !["approved", "rejected"].includes(body.decision ?? "")) {
      return NextResponse.json(
        { error: "logId and valid decision are required." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const { data: updatedLog, error: logErr } = await auth.admin
      .from("virtual_run_logs")
      .update({
        status: body.decision,
        rejection_reason:
          body.decision === "rejected"
            ? (body.rejectionReason ?? "").trim() || "Please re-upload a clear screenshot."
            : null,
        reviewed_by: auth.user.id,
        reviewed_at: nowIso,
        updated_at: nowIso
      })
      .eq("id", body.logId)
      .eq("event_id", body.eventId)
      .select("id, registration_id, status")
      .single();

    if (logErr || !updatedLog) {
      return NextResponse.json(
        { error: logErr?.message || "Could not update run log." },
        { status: 400 }
      );
    }

    // Recompute runner's verified_km and virtual_finisher_verified
    const [{ data: approvedLogs }, { data: reg }] = await Promise.all([
      auth.admin
        .from("virtual_run_logs")
        .select("distance_km")
        .eq("registration_id", updatedLog.registration_id)
        .eq("status", "approved"),
      auth.admin
        .from("registrations")
        .select("id, category_id, virtual_finisher_verified, virtual_finisher_verified_at")
        .eq("id", updatedLog.registration_id)
        .single()
    ]);

    const verifiedKm =
      Math.round(
        (approvedLogs ?? []).reduce(
          (sum, row) => sum + Number(row.distance_km ?? 0),
          0
        ) * 100
      ) / 100;

    let targetKm = 10;
    if (reg?.category_id) {
      const { data: cat } = await auth.admin
        .from("race_categories")
        .select("name, distance_label")
        .eq("id", reg.category_id)
        .maybeSingle();
      targetKm = parseTargetKm(cat?.distance_label, cat?.name);
    }

    const isFinisher = verifiedKm >= targetKm;
    await auth.admin
      .from("registrations")
      .update({
        verified_km: verifiedKm,
        virtual_finisher_verified: isFinisher,
        virtual_finisher_verified_at: isFinisher
          ? reg?.virtual_finisher_verified_at || nowIso
          : null,
        updated_at: nowIso
      })
      .eq("id", updatedLog.registration_id);

    return NextResponse.json({
      ok: true,
      verified_km: verifiedKm,
      virtual_finisher_verified: isFinisher
    });
  }

  // update_fulfillment
  if (!body.registrationId || !body.fulfillmentStatus) {
    return NextResponse.json(
      { error: "registrationId and fulfillmentStatus are required." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {
    fulfillment_status: body.fulfillmentStatus,
    updated_at: nowIso
  };
  if (typeof body.courier === "string") patch.courier = body.courier.trim();
  if (typeof body.trackingNumber === "string") {
    patch.tracking_number = body.trackingNumber.trim();
  }
  if (body.fulfillmentStatus === "shipped") {
    patch.shipped_at = nowIso;
  }

  const { data: updatedReg, error: regErr } = await auth.admin
    .from("registrations")
    .update(patch)
    .eq("id", body.registrationId)
    .eq("event_id", body.eventId)
    .select("id, fulfillment_status, courier, tracking_number, shipped_at")
    .single();

  if (regErr || !updatedReg) {
    return NextResponse.json(
      { error: regErr?.message || "Could not update fulfillment status." },
      { status: 400 }
    );
  }

  return NextResponse.json({ ok: true, registration: updatedReg });
}
