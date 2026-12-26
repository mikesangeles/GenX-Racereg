import { NextRequest, NextResponse } from "next/server";
import { sendOnboardingNotificationEmails } from "@/lib/email";
import { slugify } from "@/lib/format";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { cleanCustomApparelItems, cleanStockMap, type CreateOnboardingPayload, type OnboardingStatus } from "@/lib/types";
import { buildDefaultWaiver } from "@/lib/waiver";

async function assertSuperAdmin() {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false as const,
      error: NextResponse.json(
        { error: "Supabase is not configured. Running in Demo Mode." },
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
      error: NextResponse.json({ error: "Unauthorized." }, { status: 401 })
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || profile.role !== "super_admin") {
    return {
      ok: false as const,
      error: NextResponse.json(
        { error: "Forbidden. Super Admin access required." },
        { status: 403 }
      )
    };
  }

  return { ok: true as const, supabase };
}

export async function GET() {
  const auth = await assertSuperAdmin();
  if (!auth.ok) return auth.error;

  const { data, error } = await auth.supabase
    .from("onboarding_submissions")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ submissions: data ?? [] });
}

export async function PATCH(req: NextRequest) {
  const auth = await assertSuperAdmin();
  if (!auth.ok) return auth.error;

  const body = (await req.json().catch(() => null)) as {
    id?: string;
    status?: OnboardingStatus;
  } | null;

  if (!body?.id || !body?.status) {
    return NextResponse.json(
      { error: "id and status are required." },
      { status: 400 }
    );
  }

  const { error } = await auth.supabase
    .from("onboarding_submissions")
    .update({ status: body.status })
    .eq("id", body.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const auth = await assertSuperAdmin();
  if (!auth.ok) return auth.error;

  const id = req.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json({ error: "id is required." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("onboarding_submissions")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}

export async function POST(req: NextRequest) {
  const admin = createAdminSupabaseClient();
  if (!admin) {
    return NextResponse.json(
      { error: "Supabase service role is not configured." },
      { status: 503 }
    );
  }

  const body = (await req.json().catch(() => null)) as
    | CreateOnboardingPayload
    | null;

  if (
    !body ||
    !body.organizer_name?.trim() ||
    !body.organizer_email?.trim() ||
    !body.event_title?.trim() ||
    !body.venue?.trim() ||
    !body.city?.trim()
  ) {
    return NextResponse.json(
      {
        error:
          "Organizer name, email, event title, venue, and city are required."
      },
      { status: 400 }
    );
  }

  if (!body.agreement_accepted || !body.agreement_accepted_at) {
    return NextResponse.json(
      { error: "Please accept the Organizer Terms & Billing Agreement." },
      { status: 400 }
    );
  }

  const baseSlug = slugify(body.event_title) || `race-${Date.now()}`;
  const { data: existingSlug } = await admin
    .from("events")
    .select("id")
    .eq("slug", baseSlug)
    .maybeSingle();

  const finalSlug = existingSlug
    ? `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`
    : baseSlug;

  const eventDateIso = body.event_date || new Date().toISOString();

  const { data: createdEvent, error: evErr } = await admin
    .from("events")
    .insert({
      slug: finalSlug,
      title: body.event_title.trim(),
      subtitle: body.subtitle?.trim() || "",
      description: body.description?.trim() || "",
      event_date: eventDateIso,
      gun_start_note: body.gun_start_note?.trim() || "",
      venue: body.venue.trim(),
      city: body.city.trim(),
      organizer_name: body.organizer_name.trim(),
      organizer_contact: body.organizer_contact?.trim() || "",
      poster_url:
        body.poster_url?.trim() || "/images/event-tagaytay-sunrise.jpg",
      entitlement_images: body.entitlement_images ?? [],
      gcash_account_name:
        body.gcash_account_name?.trim() || body.organizer_name.trim(),
      gcash_number: body.gcash_number?.trim() || "",
      gcash_qr_url: body.gcash_qr_url?.trim() || "",
      admin_fee_php: 30,
      organizer_absorbs_admin_fee: Boolean(body.organizer_absorbs_admin_fee),
      event_type: body.event_type === "virtual" ? "virtual" : "regular",
      ...(body.event_type === "virtual"
        ? {
            virtual_mode: body.virtual_mode ?? "cumulative",
            challenge_start_date: body.challenge_start_date || null,
            challenge_end_date: eventDateIso
          }
        : {}),
      singlet_enabled: body.singlet_enabled !== false,
      finisher_shirt_enabled: body.finisher_shirt_enabled !== false,
      finisher_shirt_stock: cleanStockMap(body.finisher_shirt_stock),
      custom_apparel_items: cleanCustomApparelItems(body.custom_apparel_items),
      shipping_enabled: Boolean(body.shipping_enabled),
      shipping_fee_php: Math.max(0, Number(body.shipping_fee_php) || 0),
      discount_enabled: Boolean(body.discount_enabled),
      discount_percent: Math.min(
        100,
        Math.max(0, Number(body.discount_percent) || 20)
      ),
      bulk_promo_enabled: Boolean(body.bulk_promo_enabled),
      bulk_promo_buy_count: Math.max(
        1,
        Number(body.bulk_promo_buy_count) || 10
      ),
      early_bird_until: body.early_bird_until || null,
      waiver_text:
        body.waiver_text?.trim() ||
        buildDefaultWaiver(
          body.event_title,
          body.event_type === "virtual" ? "virtual" : "regular"
        ),
      status: "draft"
    })
    .select("id")
    .single();

  if (evErr || !createdEvent) {
    return NextResponse.json(
      { error: evErr?.message || "Could not create draft event." },
      { status: 400 }
    );
  }

  const eventId = createdEvent.id as string;

  if (Array.isArray(body.categories) && body.categories.length > 0) {
    await admin.from("race_categories").insert(
      body.categories.map((c, idx) => ({
        event_id: eventId,
        name: c.name.trim() || `Category ${idx + 1}`,
        distance_label: c.distance_label.trim() || "5K",
        early_bird_fee_php: Math.max(0, Number(c.early_bird_fee_php) || 0),
        regular_fee_php: Math.max(0, Number(c.regular_fee_php) || 0),
        slot_cap: Math.max(1, Number(c.slot_cap) || 100),
        bib_prefix: c.bib_prefix?.trim() || "5K-",
        inclusions: c.inclusions?.trim() || "",
        sort_order: idx + 1
      }))
    );
  }

  if (Array.isArray(body.shirt_sizes) && body.shirt_sizes.length > 0) {
    await admin.from("shirt_sizes").insert(
      body.shirt_sizes.map((s, idx) => ({
        event_id: eventId,
        size_code: s.size_code.trim() || "M",
        size_label: s.size_label.trim() || s.size_code.trim() || "Medium",
        stock_cap: Math.max(0, Number(s.stock_cap) || 0),
        sort_order: idx + 1
      }))
    );
  }

  const { data: submission, error: subErr } = await admin
    .from("onboarding_submissions")
    .insert({
      event_id: eventId,
      organizer_name: body.organizer_name.trim(),
      organizer_email: body.organizer_email.trim().toLowerCase(),
      organizer_contact: body.organizer_contact?.trim() || "",
      organizer_messenger_url: body.organizer_messenger_url?.trim() || "",
      organizer_id_url: body.organizer_id_url?.trim() || "",
      event_title: body.event_title.trim(),
      event_date: eventDateIso,
      venue: body.venue.trim(),
      city: body.city.trim(),
      request_promo_kit: Boolean(body.request_promo_kit),
      notes: body.notes?.trim() || "",
      poster_url: body.poster_url?.trim() || "",
      gcash_qr_url: body.gcash_qr_url?.trim() || "",
      entitlement_images: body.entitlement_images ?? [],
      organizer_absorbs_admin_fee: Boolean(body.organizer_absorbs_admin_fee),
      singlet_enabled: body.singlet_enabled !== false,
      agreement_accepted: true,
      agreement_accepted_at: body.agreement_accepted_at,
      status: "pending"
    })
    .select("*")
    .single();

  if (subErr) {
    return NextResponse.json({ error: subErr.message }, { status: 400 });
  }

  await sendOnboardingNotificationEmails({
    organizerName: body.organizer_name.trim(),
    organizerEmail: body.organizer_email.trim().toLowerCase(),
    organizerContact: body.organizer_contact?.trim() || "",
    organizerMessengerUrl: body.organizer_messenger_url?.trim() || "",
    eventTitle: body.event_title.trim(),
    eventDate: eventDateIso,
    venue: body.venue.trim(),
    city: body.city.trim(),
    requestPromoKit: Boolean(body.request_promo_kit),
    notes: body.notes?.trim() || "",
    agreementAcceptedAt: body.agreement_accepted_at,
    requestOrigin: req.nextUrl.origin
  }).catch(() => {
    // Non-blocking email notification
  });

  return NextResponse.json({
    ok: true,
    eventId,
    slug: finalSlug,
    submission
  });
}
