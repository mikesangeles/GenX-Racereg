import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const SPOTLIGHT_BUCKET = "spotlight-cards";
const SIGNED_URL_TTL_SECONDS = 300; // 5 minutes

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

  return { ok: true as const, admin };
}

export async function GET(req: NextRequest) {
  const eventId = req.nextUrl.searchParams.get("eventId")?.trim();
  if (!eventId) {
    return NextResponse.json({ error: "eventId is required." }, { status: 400 });
  }

  const auth = await authorizeEventStaff(eventId);
  if (!auth.ok) return auth.response;

  const [{ data: rows, error: rowsErr }, { data: regs }, { data: cats }] =
    await Promise.all([
      auth.admin
        .from("spotlight_submissions")
        .select(
          "id, event_id, registration_id, card_type, storage_path, social_handle, consent_version, consent_given_at, featured_at, revoked_at, status"
        )
        .eq("event_id", eventId)
        .order("consent_given_at", { ascending: false }),
      auth.admin
        .from("registrations")
        .select("id, full_name, display_nickname, category_id, bib_number")
        .eq("event_id", eventId),
      auth.admin
        .from("race_categories")
        .select("id, name")
        .eq("event_id", eventId)
    ]);

  if (rowsErr) {
    return NextResponse.json({ error: rowsErr.message }, { status: 400 });
  }

  const catMap = new Map((cats ?? []).map((c) => [c.id, c.name]));
  const regMap = new Map((regs ?? []).map((r) => [r.id, r]));

  const submissions = await Promise.all(
    (rows ?? []).map(async (row) => {
      const reg = regMap.get(row.registration_id);
      let signedUrl: string | null = null;
      if (row.storage_path) {
        const { data: signed } = await auth.admin.storage
          .from(SPOTLIGHT_BUCKET)
          .createSignedUrl(row.storage_path, SIGNED_URL_TTL_SECONDS);
        signedUrl = signed?.signedUrl ?? null;
      }
      return {
        id: row.id,
        card_type: (row.card_type === "checkin" ? "checkin" : "sendoff") as
          | "sendoff"
          | "checkin",
        status: row.status as "pending" | "featured" | "revoked",
        display_name: reg?.display_nickname?.trim() || reg?.full_name || "Runner",
        category_name: reg?.category_id ? catMap.get(reg.category_id) ?? "—" : "—",
        bib_number: reg?.bib_number ?? null,
        social_handle: row.social_handle,
        consent_version: row.consent_version,
        consent_given_at: row.consent_given_at,
        featured_at: row.featured_at,
        revoked_at: row.revoked_at,
        has_image: Boolean(row.storage_path),
        signed_url: signedUrl
      };
    })
  );

  const pendingCount = submissions.filter((s) => s.status === "pending").length;

  return NextResponse.json({
    ok: true,
    pendingCount,
    submissions
  });
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    eventId?: string;
    submissionId?: string;
    action?: "mark_featured" | "revoke";
  } | null;

  const eventId = String(body?.eventId ?? "").trim();
  const submissionId = String(body?.submissionId ?? "").trim();
  const action = body?.action;

  if (!eventId || !submissionId || (action !== "mark_featured" && action !== "revoke")) {
    return NextResponse.json(
      { error: "eventId, submissionId, and valid action are required." },
      { status: 400 }
    );
  }

  const auth = await authorizeEventStaff(eventId);
  if (!auth.ok) return auth.response;

  const { data: row, error: findErr } = await auth.admin
    .from("spotlight_submissions")
    .select("id, event_id, storage_path, status")
    .eq("id", submissionId)
    .eq("event_id", eventId)
    .maybeSingle();

  if (findErr || !row) {
    return NextResponse.json(
      { error: "Spotlight submission not found." },
      { status: 404 }
    );
  }

  if (row.storage_path) {
    await auth.admin.storage.from(SPOTLIGHT_BUCKET).remove([row.storage_path]);
  }

  const nowIso = new Date().toISOString();
  const updatePayload =
    action === "mark_featured"
      ? {
          status: "featured",
          featured_at: nowIso,
          storage_path: null
        }
      : {
          status: "revoked",
          revoked_at: nowIso,
          storage_path: null
        };

  const { error: updErr } = await auth.admin
    .from("spotlight_submissions")
    .update(updatePayload)
    .eq("id", row.id);

  if (updErr) {
    return NextResponse.json(
      { error: updErr.message || "Could not update spotlight submission." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    ...updatePayload
  });
}
