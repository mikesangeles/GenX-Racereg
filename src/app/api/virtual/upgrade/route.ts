import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { getShippingRateForRegion } from "@/lib/virtual";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Invalid upgrade request." }, { status: 400 });
  }

  const code = String(formData.get("registration_code") ?? "").trim().toUpperCase();
  const rewardTier = String(formData.get("reward_tier") ?? "medal_only").trim();
  const shippingRegion = String(formData.get("shipping_region") ?? "NCR").trim();
  const shippingAddress = String(formData.get("shipping_address") ?? "").trim();
  const engravingName = String(formData.get("engraving_name") ?? "").trim();
  const finisherShirtSize = String(formData.get("finisher_shirt_size") ?? "").trim();
  const gcashRefNo = String(formData.get("gcash_ref_no") ?? "").trim();
  const receiptFile = formData.get("receipt") as File | null;

  if (!code || !["medal_only", "medal_shirt"].includes(rewardTier)) {
    return NextResponse.json(
      { error: "Valid registration code and physical tier are required." },
      { status: 400 }
    );
  }
  if (rewardTier === "medal_shirt" && !finisherShirtSize) {
    return NextResponse.json(
      { error: "Please select your Finisher Shirt size." },
      { status: 400 }
    );
  }
  if (!shippingAddress) {
    return NextResponse.json(
      { error: "Full shipping address is required." },
      { status: 400 }
    );
  }
  if (!gcashRefNo) {
    return NextResponse.json(
      { error: "GCash reference number is required." },
      { status: 400 }
    );
  }
  if (!receiptFile || receiptFile.size === 0) {
    return NextResponse.json(
      { error: "Please attach your GCash payment receipt screenshot." },
      { status: 400 }
    );
  }

  const { data: reg } = await admin
    .from("registrations")
    .select("id, event_id, registration_code, reward_tier")
    .eq("registration_code", code)
    .maybeSingle();

  if (!reg) {
    return NextResponse.json({ error: "Registration not found." }, { status: 404 });
  }

  const { data: event } = await admin
    .from("events")
    .select(
      "id, slug, event_type, gcash_account_name, gcash_number, upgrade_preorder_open_at, upgrade_preorder_close_at, engraving_cutoff_at, shipping_rates_json, medal_only_price_php, medal_shirt_price_php"
    )
    .eq("id", reg.event_id)
    .maybeSingle();

  if (!event || event.event_type !== "virtual") {
    return NextResponse.json(
      { error: "Upgrades are only available for virtual events." },
      { status: 400 }
    );
  }

  if (
    event.upgrade_preorder_open_at &&
    Date.now() < Date.parse(event.upgrade_preorder_open_at)
  ) {
    return NextResponse.json(
      { error: "Medal & finisher kit pre-orders are not open yet." },
      { status: 409 }
    );
  }

  if (!event.gcash_account_name?.trim() || !event.gcash_number?.trim()) {
    return NextResponse.json(
      { error: "Medal pre-orders are not open yet." },
      { status: 409 }
    );
  }

  if (
    event.upgrade_preorder_close_at &&
    Date.now() > Date.parse(event.upgrade_preorder_close_at)
  ) {
    return NextResponse.json(
      { error: "The Finisher Kit upgrade pre-order window has closed." },
      { status: 409 }
    );
  }

  const canEngrave = Boolean(
    event.engraving_cutoff_at &&
      Date.now() <= Date.parse(event.engraving_cutoff_at)
  );
  const finalEngraving = canEngrave ? engravingName.slice(0, 32) : "";

  const itemPrice =
    rewardTier === "medal_shirt"
      ? Math.max(0, Number(event.medal_shirt_price_php ?? 1095))
      : Math.max(0, Number(event.medal_only_price_php ?? 595));
  const shippingFee = getShippingRateForRegion(
    event.shipping_rates_json as Record<string, number>,
    shippingRegion
  );
  const totalFee = itemPrice + shippingFee;

  // Store receipt in existing PRIVATE `race-receipts` bucket
  const ext = (receiptFile.name.split(".").pop() || "jpg")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  const safeExt = ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
  const receiptPath = `receipts/${event.slug}/upgrade-${reg.registration_code}-${Date.now()}.${safeExt}`;

  const buffer = Buffer.from(await receiptFile.arrayBuffer());
  const { error: uploadErr } = await admin.storage
    .from("race-receipts")
    .upload(receiptPath, buffer, {
      contentType: receiptFile.type || "image/jpeg",
      upsert: false
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: uploadErr.message || "Could not upload GCash receipt." },
      { status: 500 }
    );
  }

  const { data: updated, error: updErr } = await admin
    .from("registrations")
    .update({
      reward_tier: rewardTier,
      claiming_method: "shipping",
      shipping_region: shippingRegion,
      shipping_address: shippingAddress,
      shipping_fee_php: shippingFee,
      race_fee_php: itemPrice,
      total_fee_php: totalFee,
      engraving_name: finalEngraving,
      ...(rewardTier === "medal_shirt" && finisherShirtSize
        ? { finisher_shirt_size: finisherShirtSize }
        : {}),
      gcash_ref_no: gcashRefNo,
      receipt_url: receiptPath,
      fulfillment_status: "awaiting_upgrade_payment",
      updated_at: new Date().toISOString()
    })
    .eq("id", reg.id)
    .select(
      "reward_tier, shipping_region, shipping_address, shipping_fee_php, total_fee_php, engraving_name, fulfillment_status, gcash_ref_no"
    )
    .single();

  if (updErr || !updated) {
    return NextResponse.json(
      { error: updErr?.message || "Could not save upgrade request." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    upgrade: updated
  });
}
