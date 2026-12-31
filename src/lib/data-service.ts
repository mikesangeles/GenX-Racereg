import type { SupabaseClient } from "@supabase/supabase-js";
import {
  demoApproveRegistration,
  demoCreateOrganizerAccount,
  demoDeleteOrganizerAccount,
  demoGetEventAvailability,
  demoGetEventBySlug,
  demoListAllEvents,
  demoListEventRegistrations,
  demoListOrganizers,
  demoListPublishedEvents,
  demoLookupRacePasses,
  demoMarkKitClaimed,
  demoRejectRegistration,
  demoDeleteEvent,
  demoDeleteOnboardingSubmission,
  demoListOnboardingSubmissions,
  demoSubmitGroupRegistration,
  demoSubmitOnboarding,
  demoSubmitRegistration,
  demoUpdateEventPlatformFeePaid,
  demoUpdateEventStatus,
  demoUpdateOnboardingStatus,
  demoUpdateOrganizerAssignments,
  demoUpsertEventWithConfig
} from "./demo-store";
import { cleanCustomApparelItems, cleanPhotoLinks, cleanStockMap, type ExtraApparelAvailability } from "./types";
import {
  PUBLIC_ASSET_PRESET,
  RECEIPT_PROOF_PRESET,
  compressImage
} from "./image-compress";
import { resolveStaticAssetUrl } from "./static-assets";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured
} from "./supabase/client";
import type {
  CreateGroupRegistrationPayload,
  CreateOnboardingPayload,
  CreateRegistrationPayload,
  EventAvailability,
  EventRecord,
  EventStatus,
  EventWithConfig,
  OnboardingStatus,
  OnboardingSubmissionRecord,
  OrganizerAccount,
  RaceCategory,
  RacePassRecord,
  RegistrationRecord,
  ShirtSize,
  UpsertEventPayload,
  UserProfile
} from "./types";

function getClientOrNull(): SupabaseClient | null {
  if (typeof window === "undefined") {
    return null;
  }
  return createBrowserSupabaseClient();
}

function hydrateSupabaseEvent(
  eventRow: Record<string, unknown>,
  categories: RaceCategory[],
  shirts: ShirtSize[]
): EventWithConfig {
  const base = eventRow as unknown as EventRecord;
  return {
    ...base,
    poster_url: resolveStaticAssetUrl(base.poster_url),
    ebib_template_url: base.ebib_template_url
      ? resolveStaticAssetUrl(base.ebib_template_url)
      : base.ebib_template_url,
    certificate_template_url: base.certificate_template_url
      ? resolveStaticAssetUrl(base.certificate_template_url)
      : base.certificate_template_url,
    referral_partner_name: (base.referral_partner_name ?? "").trim(),
    referral_commission_php: Number(base.referral_commission_php ?? 0) || 0,
    shipping_enabled: Boolean(base.shipping_enabled),
    shipping_fee_php: Number(base.shipping_fee_php ?? 0) || 0,
    discount_enabled: Boolean(base.discount_enabled),
    discount_percent: Number(base.discount_percent ?? 20),
    bulk_promo_enabled: Boolean(base.bulk_promo_enabled),
    bulk_promo_buy_count: Number(base.bulk_promo_buy_count ?? 10) || 10,
    refund_policy: (base.refund_policy ?? "").trim(),
    photo_links: cleanPhotoLinks(base.photo_links),
    event_type: base.event_type === "virtual" ? "virtual" : "regular",
    is_featured: Boolean(base.is_featured),
    featured_order:
      typeof base.featured_order === "number" && base.featured_order >= 1 && base.featured_order <= 3
        ? base.featured_order
        : null,
    finisher_shirt_enabled: base.finisher_shirt_enabled !== false,
    finisher_shirt_stock: cleanStockMap(base.finisher_shirt_stock),
    custom_apparel_items: cleanCustomApparelItems(base.custom_apparel_items),
    entitlement_images: Array.isArray(base.entitlement_images)
      ? base.entitlement_images
          .filter(
            (item) => item && typeof item.image_url === "string" && item.image_url.trim()
          )
          .map((item) => ({
            ...item,
            image_url: resolveStaticAssetUrl(item.image_url)
          }))
      : [],
    categories: categories
      .filter((c) => c.event_id === base.id)
      .sort((a, b) => a.sort_order - b.sort_order),
    shirt_sizes: shirts
      .filter((s) => s.event_id === base.id)
      .sort((a, b) => a.sort_order - b.sort_order)
  };
}

export async function listPublishedEvents(
  serverClient?: SupabaseClient | null
): Promise<EventWithConfig[]> {
  const client = serverClient ?? getClientOrNull();
  if (!client) {
    return demoListPublishedEvents();
  }

  try {
    const { data: events, error } = await client
      .from("events")
      .select("*")
      .in("status", ["published", "closed"])
      .order("event_date", { ascending: true });

    if (error) {
      console.error("[GenX-Racereg] listPublishedEvents failed:", error.message);
      return [];
    }

    if (!events || events.length === 0) {
      return [];
    }

    const eventIds = events.map((e) => e.id as string);
    const [{ data: categories }, { data: shirts }] = await Promise.all([
      client
        .from("race_categories")
        .select("*")
        .in("event_id", eventIds)
        .order("sort_order", { ascending: true }),
      client
        .from("shirt_sizes")
        .select("*")
        .in("event_id", eventIds)
        .order("sort_order", { ascending: true })
    ]);

    const { data: resultRows } = await client
      .from("event_results")
      .select("event_id")
      .in("event_id", eventIds)
      .eq("overall_rank", 1);
    const withResults = new Set(
      (resultRows ?? []).map((r) => (r as { event_id: string }).event_id)
    );

    return events.map((ev) => ({
      ...hydrateSupabaseEvent(
        ev as Record<string, unknown>,
        (categories ?? []) as RaceCategory[],
        (shirts ?? []) as ShirtSize[]
      ),
      has_results: withResults.has(ev.id as string)
    }));
  } catch (err) {
    console.error(
      "[GenX-Racereg] listPublishedEvents exception:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return [];
  }
}

export async function getEventBySlug(
  slug: string,
  serverClient?: SupabaseClient | null
): Promise<EventWithConfig | null> {
  const client = serverClient ?? getClientOrNull();
  if (!client) {
    return demoGetEventBySlug(slug);
  }

  try {
    const { data: event, error } = await client
      .from("events")
      .select("*")
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      console.error("[GenX-Racereg] getEventBySlug failed:", error.message);
      return null;
    }

    if (!event) {
      return null;
    }

    const [{ data: categories }, { data: shirts }] = await Promise.all([
      client
        .from("race_categories")
        .select("*")
        .eq("event_id", event.id)
        .order("sort_order", { ascending: true }),
      client
        .from("shirt_sizes")
        .select("*")
        .eq("event_id", event.id)
        .order("sort_order", { ascending: true })
    ]);

    const { data: resultRows } = await client
      .from("event_results")
      .select("event_id")
      .eq("event_id", event.id)
      .eq("overall_rank", 1)
      .limit(1);

    return {
      ...hydrateSupabaseEvent(
        event as Record<string, unknown>,
        (categories ?? []) as RaceCategory[],
        (shirts ?? []) as ShirtSize[]
      ),
      has_results: (resultRows ?? []).length > 0
    };
  } catch (err) {
    console.error(
      "[GenX-Racereg] getEventBySlug exception:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return null;
  }
}

export async function getEventAvailability(
  eventId: string,
  serverClient?: SupabaseClient | null
): Promise<EventAvailability> {
  const client = serverClient ?? getClientOrNull();
  if (!client) {
    return demoGetEventAvailability(eventId);
  }

  try {
    const { data, error } = await client.rpc("get_event_availability", {
      p_event_id: eventId
    });
    if (error || !data) {
      if (error) {
        console.error(
          "[GenX-Racereg] getEventAvailability failed:",
          error.message
        );
      }
      return { categories: [], shirt_sizes: [] };
    }
    return data as EventAvailability;
  } catch (err) {
    console.error(
      "[GenX-Racereg] getEventAvailability exception:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return { categories: [], shirt_sizes: [] };
  }
}

const RACE_RECEIPTS_PUBLIC_MARKER = "/storage/v1/object/public/race-receipts/";
const RACE_RECEIPTS_SIGN_MARKER = "/storage/v1/object/sign/race-receipts/";

export function extractRaceReceiptPath(urlOrPath: string): string | null {
  const raw = urlOrPath.trim();
  if (!raw || raw.startsWith("data:")) return null;

  if (raw.startsWith("receipts/")) {
    return raw;
  }

  const pubIdx = raw.indexOf(RACE_RECEIPTS_PUBLIC_MARKER);
  if (pubIdx !== -1) {
    const rest = raw.slice(pubIdx + RACE_RECEIPTS_PUBLIC_MARKER.length);
    return decodeURIComponent(rest.split("?")[0]);
  }

  const signIdx = raw.indexOf(RACE_RECEIPTS_SIGN_MARKER);
  if (signIdx !== -1) {
    const rest = raw.slice(signIdx + RACE_RECEIPTS_SIGN_MARKER.length);
    return decodeURIComponent(rest.split("?")[0]);
  }

  return null;
}

export function extractPrivateObjectPath(
  bucket: "race-receipts" | "virtual-proofs",
  urlOrPath: string
): string | null {
  const raw = urlOrPath.trim();
  if (!raw || raw.startsWith("data:")) return null;

  const prefix = bucket === "virtual-proofs" ? "proofs/" : "receipts/";
  if (raw.startsWith(prefix)) {
    return raw;
  }

  const pubMarker = `/storage/v1/object/public/${bucket}/`;
  const pubIdx = raw.indexOf(pubMarker);
  if (pubIdx !== -1) {
    const rest = raw.slice(pubIdx + pubMarker.length);
    return decodeURIComponent(rest.split("?")[0]);
  }

  const signMarker = `/storage/v1/object/sign/${bucket}/`;
  const signIdx = raw.indexOf(signMarker);
  if (signIdx !== -1) {
    const rest = raw.slice(signIdx + signMarker.length);
    return decodeURIComponent(rest.split("?")[0]);
  }

  return null;
}

export async function createSignedPrivateUrl(
  bucket: "race-receipts" | "virtual-proofs",
  urlOrPath: string,
  expiresInSeconds = 300
): Promise<string> {
  const raw = urlOrPath.trim();
  if (!raw) return "";
  if (raw.startsWith("data:")) return raw;

  const objectPath = extractPrivateObjectPath(bucket, raw);
  if (!objectPath) return raw;

  const client = getClientOrNull();
  if (!client) return raw;

  const { data, error } = await client.storage
    .from(bucket)
    .createSignedUrl(objectPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    throw new Error(error?.message || "Could not create signed URL.");
  }

  return data.signedUrl;
}

export async function createSignedReceiptUrl(
  urlOrPath: string,
  expiresInSeconds = 300
): Promise<string> {
  return createSignedPrivateUrl("race-receipts", urlOrPath, expiresInSeconds);
}

export async function uploadReceiptImage(
  file: File,
  eventSlug: string
): Promise<string> {
  const compressed = await compressImage(file, {
    ...RECEIPT_PROOF_PRESET,
    includeDataUrl: !getClientOrNull()
  });
  const client = getClientOrNull();
  if (!client) {
    return compressed.dataUrl;
  }

  const safeSlug = eventSlug.replace(/[^a-z0-9-]/gi, "-");
  const filePath = `receipts/${safeSlug}/${crypto.randomUUID()}.${compressed.extension}`;
  const { error } = await client.storage
    .from("race-receipts")
    .upload(filePath, compressed.blob, {
      contentType: compressed.contentType,
      upsert: false
    });

  if (error) {
    throw new Error(`Could not upload receipt screenshot: ${error.message}`);
  }

  return filePath;
}

export async function uploadEventAsset(
  file: File,
  folder: "posters" | "gcash-qr" | "entitlements"
): Promise<string> {
  const compressed = await compressImage(file, {
    ...PUBLIC_ASSET_PRESET,
    includeDataUrl: !getClientOrNull()
  });
  const client = getClientOrNull();
  if (!client) {
    return compressed.dataUrl;
  }

  const filePath = `${folder}/${crypto.randomUUID()}.${compressed.extension}`;
  const { error } = await client.storage
    .from("event-assets")
    .upload(filePath, compressed.blob, {
      contentType: compressed.contentType,
      cacheControl: "31536000",
      upsert: false
    });

  if (error) {
    throw new Error(`Could not upload event image: ${error.message}`);
  }

  const { data } = client.storage.from("event-assets").getPublicUrl(filePath);
  return data.publicUrl;
}

export async function submitRegistration(
  payload: CreateRegistrationPayload
): Promise<RacePassRecord> {
  const client = getClientOrNull();
  if (!client) {
    return demoSubmitRegistration(payload);
  }

  const { data, error } = await client.rpc("submit_race_registration", {
    p_event_id: payload.event_id,
    p_category_id: payload.category_id,
    p_shirt_size_id: payload.shirt_size_id,
    p_full_name: payload.full_name,
    p_email: payload.email,
    p_phone: payload.phone,
    p_gender: payload.gender,
    p_birthdate: payload.birthdate,
    p_club_name: payload.club_name,
    p_emergency_contact_name: payload.emergency_contact_name,
    p_emergency_contact_phone: payload.emergency_contact_phone,
    p_gcash_ref_no: payload.gcash_ref_no,
    p_receipt_url: payload.receipt_url,
    p_waiver_accepted: payload.waiver_accepted,
    p_waiver_accepted_at: payload.waiver_accepted_at
  });

  if (error) {
    throw new Error(error.message || "Could not submit registration.");
  }

  return data as RacePassRecord;
}

export async function uploadDiscountIdImage(
  file: File,
  eventSlug: string
): Promise<string> {
  const compressed = await compressImage(file, {
    ...RECEIPT_PROOF_PRESET,
    includeDataUrl: !getClientOrNull()
  });
  const client = getClientOrNull();
  if (!client) {
    return compressed.dataUrl;
  }

  const safeSlug = eventSlug.replace(/[^a-z0-9-]/gi, "-");
  const filePath = `receipts/discount-ids/${safeSlug}/${crypto.randomUUID()}.${compressed.extension}`;
  const { error } = await client.storage
    .from("race-receipts")
    .upload(filePath, compressed.blob, {
      contentType: compressed.contentType,
      upsert: false
    });

  if (error) {
    throw new Error(`Could not upload ID photo: ${error.message}`);
  }

  return filePath;
}

export async function submitGroupRegistration(
  payload: CreateGroupRegistrationPayload
): Promise<RacePassRecord[]> {
  const client = getClientOrNull();
  if (!client) {
    return demoSubmitGroupRegistration(payload);
  }

  const { data, error } = await client.rpc("submit_group_registration", {
    p_event_id: payload.event_id,
    p_runners: payload.runners,
    p_gcash_ref_no: payload.gcash_ref_no,
    p_receipt_url: payload.receipt_url,
    p_claiming_method: payload.claiming_method,
    p_shipping_address: payload.shipping_address,
    p_waiver_accepted: payload.waiver_accepted,
    p_waiver_accepted_at: payload.waiver_accepted_at,
    p_payment_confirmed_at: payload.payment_confirmed_at ?? null
  });

  if (error) {
    throw new Error(error.message || "Could not submit registration.");
  }

  return Array.isArray(data) ? (data as RacePassRecord[]) : [];
}

export async function lookupRacePasses(
  query: string,
  eventSlug?: string,
  serverClient?: SupabaseClient | null
): Promise<RacePassRecord[]> {
  const client = serverClient ?? getClientOrNull();
  if (!client) {
    return demoLookupRacePasses(query, eventSlug);
  }

  try {
    const { data, error } = await client.rpc("lookup_race_pass", {
      p_query: query,
      p_event_slug: eventSlug ?? null
    });

    if (error) {
      if (serverClient) {
        console.error("[GenX-Racereg] lookupRacePasses SSR failed:", error.message);
        return [];
      }
      throw new Error(error.message || "Could not look up race pass.");
    }

    return Array.isArray(data) ? (data as RacePassRecord[]) : [];
  } catch (err) {
    if (serverClient) {
      console.error(
        "[GenX-Racereg] lookupRacePasses SSR exception:",
        err instanceof Error ? err.message : "Unknown error"
      );
      return [];
    }
    throw err instanceof Error
      ? err
      : new Error("Could not look up race pass.");
  }
}

export async function getRacePassByCode(
  code: string,
  eventSlug?: string,
  serverClient?: SupabaseClient | null
): Promise<RacePassRecord | null> {
  const matches = await lookupRacePasses(code, eventSlug, serverClient);
  const normalized = code.trim().toUpperCase();
  return (
    matches.find((m) => m.registration_code.toUpperCase() === normalized) ??
    matches[0] ??
    null
  );
}

async function ensureBrowserSession(client: SupabaseClient): Promise<void> {
  try {
    await client.auth.getSession();
  } catch {
    // Allow subsequent getUser / query to surface auth status cleanly
  }
}

export async function getCurrentAdminProfile(): Promise<UserProfile | null> {
  const client = getClientOrNull();
  if (!client) return null;

  await ensureBrowserSession(client);

  const {
    data: { user }
  } = await client.auth.getUser();
  if (!user) return null;

  const [{ data: profile }, { data: assignments }] = await Promise.all([
    client.from("profiles").select("*").eq("id", user.id).maybeSingle(),
    client
      .from("event_organizers")
      .select("event_id")
      .eq("user_id", user.id)
  ]);

  if (!profile) {
    return null;
  }

  return {
    id: profile.id as string,
    email: profile.email as string,
    full_name: (profile.full_name as string) || (profile.email as string),
    role: profile.role === "super_admin" ? "super_admin" : "organizer",
    assigned_event_ids: (assignments ?? []).map(
      (a) => a.event_id as string
    ),
    must_change_password: user.user_metadata?.must_change_password === true
  };
}

export async function listAllEventsForAdmin(): Promise<EventWithConfig[]> {
  const client = getClientOrNull();
  if (!client) {
    return demoListAllEvents();
  }

  await ensureBrowserSession(client);

  const { data: events, error } = await client
    .from("events")
    .select("*")
    .order("event_date", { ascending: true });

  if (error) {
    throw new Error(error.message);
  }
  if (!events || events.length === 0) return [];

  const eventIds = events.map((e) => e.id as string);
  const [{ data: categories }, { data: shirts }] = await Promise.all([
    client
      .from("race_categories")
      .select("*")
      .in("event_id", eventIds)
      .order("sort_order", { ascending: true }),
    client
      .from("shirt_sizes")
      .select("*")
      .in("event_id", eventIds)
      .order("sort_order", { ascending: true })
  ]);

  return events.map((ev) =>
    hydrateSupabaseEvent(
      ev as Record<string, unknown>,
      (categories ?? []) as RaceCategory[],
      (shirts ?? []) as ShirtSize[]
    )
  );
}

export async function upsertEventWithConfig(
  payload: UpsertEventPayload
): Promise<EventWithConfig> {
  const client = getClientOrNull();
  if (!client) {
    return demoUpsertEventWithConfig(payload);
  }

  const eventFields = {
    slug: payload.slug,
    title: payload.title,
    subtitle: payload.subtitle,
    description: payload.description,
    event_date: payload.event_date,
    gun_start_note: payload.gun_start_note,
    venue: payload.venue,
    city: payload.city,
    organizer_name: payload.organizer_name,
    organizer_contact: payload.organizer_contact,
    poster_url: payload.poster_url,
    photo_links: cleanPhotoLinks(payload.photo_links),
    entitlement_images: (payload.entitlement_images ?? []).filter((item) =>
      item.image_url.trim()
    ),
    gcash_account_name: payload.gcash_account_name,
    gcash_number: payload.gcash_number,
    gcash_qr_url: payload.gcash_qr_url,
    admin_fee_php: payload.admin_fee_php,
    organizer_absorbs_admin_fee: Boolean(payload.organizer_absorbs_admin_fee),
    referral_partner_name: (payload.referral_partner_name ?? "").trim(),
    referral_commission_php: Math.max(
      0,
      Number(payload.referral_commission_php) || 0
    ),
    shipping_enabled: Boolean(payload.shipping_enabled),
    shipping_fee_php: Math.max(0, Number(payload.shipping_fee_php) || 0),
    discount_enabled: Boolean(payload.discount_enabled),
    discount_percent: Math.min(
      100,
      Math.max(0, Number(payload.discount_percent ?? 20))
    ),
    bulk_promo_enabled: Boolean(payload.bulk_promo_enabled),
    bulk_promo_buy_count: Math.max(
      1,
      Math.floor(Number(payload.bulk_promo_buy_count ?? 10))
    ),
    early_bird_until: payload.early_bird_until,
    waiver_text: payload.waiver_text,
    refund_policy: (payload.refund_policy ?? "").trim(),
    event_type: payload.event_type === "virtual" ? "virtual" : "regular",
    virtual_mode: payload.virtual_mode ?? "cumulative",
    challenge_start_date: payload.challenge_start_date || null,
    challenge_end_date: payload.challenge_end_date || null,
    submission_grace_days: Math.max(
      0,
      Math.floor(Number(payload.submission_grace_days ?? 3))
    ),
    allow_free_digital_tier: payload.allow_free_digital_tier !== false,
    upgrade_preorder_open_at: payload.upgrade_preorder_open_at || null,
    upgrade_preorder_close_at: payload.upgrade_preorder_close_at || null,
    engraving_cutoff_at: payload.engraving_cutoff_at || null,
    shipping_rates_json: payload.shipping_rates_json ?? {
      NCR: 100,
      Luzon: 100,
      Visayas: 120,
      Mindanao: 130,
      Island: 150
    },
    no_completion_no_reward: payload.no_completion_no_reward !== false,
    medal_only_price_php: Math.max(
      0,
      Number(payload.medal_only_price_php ?? 595) || 0
    ),
    medal_shirt_price_php: Math.max(
      0,
      Number(payload.medal_shirt_price_php ?? 1095) || 0
    ),
    singlet_enabled: payload.singlet_enabled !== false,
    finisher_shirt_enabled: payload.finisher_shirt_enabled !== false,
    finisher_shirt_stock: cleanStockMap(payload.finisher_shirt_stock),
    custom_apparel_items: cleanCustomApparelItems(payload.custom_apparel_items),
    status: payload.status
  };

  let eventId = payload.id;
  if (eventId) {
    const { error } = await client
      .from("events")
      .update(eventFields)
      .eq("id", eventId);
    if (error) throw new Error(error.message);
  } else {
    const { data, error } = await client
      .from("events")
      .insert(eventFields)
      .select("id")
      .single();
    if (error || !data) {
      throw new Error(error?.message || "Failed to create event.");
    }
    eventId = data.id as string;
  }

  const { data: existingCats } = await client
    .from("race_categories")
    .select("id")
    .eq("event_id", eventId);

  const incomingCatIds = new Set(
    payload.categories.map((c) => c.id).filter(Boolean) as string[]
  );
  const catsToDelete = (existingCats ?? [])
    .map((c) => c.id as string)
    .filter((id) => !incomingCatIds.has(id));

  if (catsToDelete.length > 0) {
    const { error: delCatErr } = await client
      .from("race_categories")
      .delete()
      .in("id", catsToDelete);
    if (delCatErr) {
      throw new Error(
        "Cannot delete a category that already has registered runners."
      );
    }
  }

  for (let i = 0; i < payload.categories.length; i += 1) {
    const c = payload.categories[i];
    const row = {
      event_id: eventId,
      name: c.name,
      distance_label: c.distance_label,
      early_bird_fee_php: c.early_bird_fee_php,
      regular_fee_php: c.regular_fee_php,
      slot_cap: c.slot_cap,
      bib_prefix: c.bib_prefix,
      inclusions: c.inclusions,
      sort_order: i + 1
    };
    if (c.id) {
      const { error } = await client
        .from("race_categories")
        .update(row)
        .eq("id", c.id);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await client.from("race_categories").insert(row);
      if (error) throw new Error(error.message);
    }
  }

  const noApparel =
    payload.singlet_enabled === false &&
    payload.finisher_shirt_enabled === false &&
    payload.shirt_sizes.length === 0;

  if (!noApparel) {
    const { data: existingShirts } = await client
      .from("shirt_sizes")
      .select("id, size_code")
      .eq("event_id", eventId);

    const incomingShirtIds = new Set(
      payload.shirt_sizes.map((s) => s.id).filter(Boolean) as string[]
    );
    const shirtsToDelete = (existingShirts ?? [])
      .filter(
        (s) =>
          !incomingShirtIds.has(s.id as string) &&
          String(s.size_code || "").toUpperCase() !== "N/A"
      )
      .map((s) => s.id as string);

    if (shirtsToDelete.length > 0) {
      const { error: delShirtErr } = await client
        .from("shirt_sizes")
        .delete()
        .in("id", shirtsToDelete);
      if (delShirtErr) {
        throw new Error(
          "Cannot delete a shirt size that already has registered runners."
        );
      }
    }

    for (let i = 0; i < payload.shirt_sizes.length; i += 1) {
      const s = payload.shirt_sizes[i];
      const row = {
        event_id: eventId,
        size_code: s.size_code,
        size_label: s.size_label,
        stock_cap: s.stock_cap,
        sort_order: i + 1
      };
      if (s.id) {
        const { error } = await client
          .from("shirt_sizes")
          .update(row)
          .eq("id", s.id);
        if (error) throw new Error(error.message);
      } else {
        const { error } = await client.from("shirt_sizes").insert(row);
        if (error) throw new Error(error.message);
      }
    }
  }

  const refreshed = await getEventBySlug(payload.slug);
  if (!refreshed) {
    throw new Error("Event saved, but could not reload event configuration.");
  }
  return refreshed;
}

export async function listEventRegistrations(
  eventId?: string
): Promise<RegistrationRecord[]> {
  const client = getClientOrNull();
  if (!client) {
    return demoListEventRegistrations(eventId);
  }

  await ensureBrowserSession(client);

  let query = client
    .from("registrations")
    .select(
      "*, race_categories(name, distance_label), shirt_sizes(size_code, size_label)"
    )
    .order("created_at", { ascending: false });

  if (eventId) {
    query = query.eq("event_id", eventId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => {
    const cat = row.race_categories as
      | { name?: string; distance_label?: string }
      | null;
    const shirt = row.shirt_sizes as
      | { size_code?: string; size_label?: string }
      | null;
    const record = row as unknown as RegistrationRecord;
    return {
      ...record,
      category_name: cat?.name ?? "Category",
      distance_label: cat?.distance_label ?? "",
      shirt_size_code: shirt?.size_code ?? "",
      shirt_size_label: shirt?.size_label ?? ""
    };
  });
}

export async function approveRegistration(
  registrationId: string,
  bibNumber: string,
  staffUserId?: string
): Promise<RegistrationRecord> {
  const client = getClientOrNull();
  if (!client) {
    return demoApproveRegistration(registrationId, bibNumber);
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await client
    .from("registrations")
    .update({
      status: "approved",
      bib_number: bibNumber.trim() || null,
      rejection_reason: null,
      approved_at: nowIso,
      approved_by: staffUserId ?? null
    })
    .eq("id", registrationId)
    .select(
      "*, race_categories(name, distance_label), shirt_sizes(size_code, size_label)"
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to approve registration.");
  }

  const cat = data.race_categories as
    | { name?: string; distance_label?: string }
    | null;
  const shirt = data.shirt_sizes as
    | { size_code?: string; size_label?: string }
    | null;
  return {
    ...(data as unknown as RegistrationRecord),
    category_name: cat?.name ?? "Category",
    distance_label: cat?.distance_label ?? "",
    shirt_size_code: shirt?.size_code ?? "",
    shirt_size_label: shirt?.size_label ?? ""
  };
}

export async function rejectRegistration(
  registrationId: string,
  reason: string
): Promise<RegistrationRecord> {
  const client = getClientOrNull();
  if (!client) {
    return demoRejectRegistration(registrationId, reason);
  }

  const { data, error } = await client
    .from("registrations")
    .update({
      status: "rejected",
      rejection_reason:
        reason.trim() || "GCash payment could not be verified.",
      approved_at: null,
      kit_claimed: false,
      kit_claimed_at: null
    })
    .eq("id", registrationId)
    .select(
      "*, race_categories(name, distance_label), shirt_sizes(size_code, size_label)"
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Failed to reject registration.");
  }

  const cat = data.race_categories as
    | { name?: string; distance_label?: string }
    | null;
  const shirt = data.shirt_sizes as
    | { size_code?: string; size_label?: string }
    | null;
  return {
    ...(data as unknown as RegistrationRecord),
    category_name: cat?.name ?? "Category",
    distance_label: cat?.distance_label ?? "",
    shirt_size_code: shirt?.size_code ?? "",
    shirt_size_label: shirt?.size_label ?? ""
  };
}

export async function markKitClaimed(
  registrationId: string,
  staffUserId?: string
): Promise<RegistrationRecord> {
  const client = getClientOrNull();
  if (!client) {
    return demoMarkKitClaimed(registrationId);
  }

  const nowIso = new Date().toISOString();
  const { data, error } = await client
    .from("registrations")
    .update({
      kit_claimed: true,
      kit_claimed_at: nowIso,
      kit_claimed_by: staffUserId ?? null
    })
    .eq("id", registrationId)
    .eq("status", "approved")
    .select(
      "*, race_categories(name, distance_label), shirt_sizes(size_code, size_label)"
    )
    .single();

  if (error || !data) {
    throw new Error(
      error?.message || "Only approved registrations can claim a race kit."
    );
  }

  const cat = data.race_categories as
    | { name?: string; distance_label?: string }
    | null;
  const shirt = data.shirt_sizes as
    | { size_code?: string; size_label?: string }
    | null;
  return {
    ...(data as unknown as RegistrationRecord),
    category_name: cat?.name ?? "Category",
    distance_label: cat?.distance_label ?? "",
    shirt_size_code: shirt?.size_code ?? "",
    shirt_size_label: shirt?.size_label ?? ""
  };
}

export async function updateEventPlatformFeePaid(
  eventId: string,
  paidPhp: number
): Promise<EventRecord> {
  const client = getClientOrNull();
  if (!client) {
    return demoUpdateEventPlatformFeePaid(eventId, paidPhp);
  }

  const { data, error } = await client
    .from("events")
    .update({ platform_fee_paid_php: Math.max(0, Math.round(paidPhp)) })
    .eq("id", eventId)
    .select("*")
    .single();

  if (error || !data) {
    throw new Error(error?.message || "Could not update settled fee.");
  }

  return data as EventRecord;
}

export async function listOrganizers(): Promise<OrganizerAccount[]> {
  if (!isSupabaseConfigured()) {
    return demoListOrganizers();
  }

  const res = await fetch("/api/admin/organizers", {
    method: "GET",
    cache: "no-store"
  });
  const json = (await res.json()) as {
    organizers?: OrganizerAccount[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || "Could not load organizers.");
  }
  return json.organizers ?? [];
}

export async function createOrganizerAccount(input: {
  full_name: string;
  email: string;
  password: string;
  event_ids: string[];
  must_change_password?: boolean;
}): Promise<OrganizerAccount> {
  if (!isSupabaseConfigured()) {
    return demoCreateOrganizerAccount(input);
  }

  const res = await fetch("/api/admin/organizers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input)
  });
  const json = (await res.json()) as {
    organizer?: OrganizerAccount;
    error?: string;
  };
  if (!res.ok || !json.organizer) {
    throw new Error(json.error || "Could not create organizer login.");
  }
  return json.organizer;
}

export async function updateOrganizerAssignments(
  userId: string,
  eventIds: string[]
): Promise<OrganizerAccount> {
  if (!isSupabaseConfigured()) {
    return demoUpdateOrganizerAssignments(userId, eventIds);
  }

  const res = await fetch("/api/admin/organizers", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ user_id: userId, event_ids: eventIds })
  });
  const json = (await res.json()) as {
    organizer?: OrganizerAccount;
    error?: string;
  };
  if (!res.ok || !json.organizer) {
    throw new Error(json.error || "Could not update organizer assignments.");
  }
  return json.organizer;
}

export async function deleteOrganizerAccount(userId: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    demoDeleteOrganizerAccount(userId);
    return;
  }

  const res = await fetch(
    `/api/admin/organizers?user_id=${encodeURIComponent(userId)}`,
    { method: "DELETE" }
  );
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error || "Could not remove organizer login.");
  }
}

export async function resetOrganizerPassword(
  userId: string,
  newPassword: string,
  mustChangePassword = true
): Promise<void> {
  if (!isSupabaseConfigured()) {
    return;
  }

  const res = await fetch("/api/admin/organizers", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      user_id: userId,
      new_password: newPassword,
      must_change_password: mustChangePassword
    })
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error || "Could not reset organizer password.");
  }
}

export async function updateEventStatus(
  eventId: string,
  status: EventStatus
): Promise<void> {
  const client = getClientOrNull();
  if (!client) {
    demoUpdateEventStatus(eventId, status);
    return;
  }

  const { error } = await client
    .from("events")
    .update({ status })
    .eq("id", eventId);

  if (error) {
    throw new Error(error.message || "Could not update race status.");
  }
}

export async function updateEventFeatured(
  eventId: string,
  isFeatured: boolean,
  featuredOrder: number | null
): Promise<void> {
  const client = getClientOrNull();
  if (!client) {
    throw new Error("Featured races can only be updated while connected to Supabase.");
  }

  const normalizedOrder =
    isFeatured && featuredOrder && featuredOrder >= 1 && featuredOrder <= 3
      ? Math.round(featuredOrder)
      : null;

  const { error } = await client
    .from("events")
    .update({
      is_featured: isFeatured,
      featured_order: normalizedOrder
    })
    .eq("id", eventId);

  if (error) {
    throw new Error(error.message || "Could not update featured status.");
  }
}

export async function deleteEventById(eventId: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    demoDeleteEvent(eventId);
    return;
  }

  const res = await fetch(
    `/api/admin/events?event_id=${encodeURIComponent(eventId)}`,
    { method: "DELETE" }
  );
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error || "Could not delete race.");
  }
}

export async function uploadOnboardingAsset(
  file: File,
  folder: "posters" | "gcash-qr" | "entitlements" | "ids"
): Promise<string> {
  const isPrivateId = folder === "ids";
  const compressed = await compressImage(file, {
    ...(isPrivateId ? RECEIPT_PROOF_PRESET : PUBLIC_ASSET_PRESET),
    includeDataUrl: !getClientOrNull()
  });
  const client = getClientOrNull();
  if (!client) {
    return compressed.dataUrl;
  }

  if (isPrivateId) {
    const filePath = `receipts/onboarding/ids/${crypto.randomUUID()}.${compressed.extension}`;
    const { error } = await client.storage
      .from("race-receipts")
      .upload(filePath, compressed.blob, {
        contentType: compressed.contentType,
        upsert: false
      });

    if (error) {
      throw new Error(`Could not upload ID: ${error.message}`);
    }

    return filePath;
  }

  const filePath = `onboarding/${folder}/${crypto.randomUUID()}.${compressed.extension}`;
  const { error } = await client.storage
    .from("event-assets")
    .upload(filePath, compressed.blob, {
      contentType: compressed.contentType,
      cacheControl: "31536000",
      upsert: false
    });

  if (error) {
    throw new Error(`Could not upload asset: ${error.message}`);
  }

  const { data } = client.storage.from("event-assets").getPublicUrl(filePath);
  return data.publicUrl;
}

export async function submitOnboardingIntake(
  payload: CreateOnboardingPayload
): Promise<{
  eventId: string;
  slug: string;
  submission: OnboardingSubmissionRecord;
}> {
  if (!isSupabaseConfigured()) {
    return demoSubmitOnboarding(payload);
  }

  const res = await fetch("/api/onboarding", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  const json = (await res.json().catch(() => ({}))) as {
    eventId?: string;
    slug?: string;
    submission?: OnboardingSubmissionRecord;
    error?: string;
  };

  if (!res.ok || !json.eventId || !json.slug || !json.submission) {
    throw new Error(json.error || "Could not submit onboarding form.");
  }

  return {
    eventId: json.eventId,
    slug: json.slug,
    submission: json.submission
  };
}

export async function listOnboardingSubmissions(): Promise<
  OnboardingSubmissionRecord[]
> {
  if (!isSupabaseConfigured()) {
    return demoListOnboardingSubmissions();
  }

  const res = await fetch("/api/onboarding", { cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as {
    submissions?: OnboardingSubmissionRecord[];
    error?: string;
  };

  if (!res.ok) {
    throw new Error(json.error || "Could not load onboarding requests.");
  }

  return json.submissions ?? [];
}

export async function updateOnboardingStatus(
  id: string,
  status: OnboardingStatus
): Promise<void> {
  if (!isSupabaseConfigured()) {
    demoUpdateOnboardingStatus(id, status);
    return;
  }

  const res = await fetch("/api/onboarding", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, status })
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error || "Could not update onboarding status.");
  }
}

export async function deleteOnboardingSubmission(id: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    demoDeleteOnboardingSubmission(id);
    return;
  }

  const res = await fetch(
    `/api/onboarding?id=${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error || "Could not delete onboarding submission.");
  }
}

export async function submitDraftReview(
  eventId: string,
  action: "approve" | "request_changes",
  notes?: string
): Promise<void> {
  if (!isSupabaseConfigured()) {
    if (action === "approve") {
      demoUpdateEventStatus(eventId, "published");
    }
    return;
  }

  const res = await fetch("/api/organizer/draft-review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ eventId, action, notes })
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(json.error || "Could not submit draft review.");
  }
}


export async function getExtraApparelAvailability(
  eventId: string
): Promise<ExtraApparelAvailability> {
  const empty: ExtraApparelAvailability = {
    finisher_shirt: {},
    custom_items: {}
  };
  const client = getClientOrNull();
  if (!client || !eventId) {
    return empty;
  }
  try {
    const { data, error } = await client.rpc("get_extra_apparel_availability", {
      p_event_id: eventId
    });
    if (error || !data || typeof data !== "object") {
      return empty;
    }
    const raw = data as Partial<ExtraApparelAvailability>;
    return {
      finisher_shirt:
        raw.finisher_shirt && typeof raw.finisher_shirt === "object"
          ? raw.finisher_shirt
          : {},
      custom_items:
        raw.custom_items && typeof raw.custom_items === "object"
          ? raw.custom_items
          : {}
    };
  } catch {
    return empty;
  }
}
