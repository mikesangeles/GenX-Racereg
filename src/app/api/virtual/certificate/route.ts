import { NextRequest, NextResponse } from "next/server";
import { normalizeCertificateLayout } from "@/lib/certificate";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = new Map<string, string>([
  ["image/png", "png"],
  ["image/jpeg", "jpg"],
  ["image/webp", "webp"]
]);

function extractEventAssetsPath(urlOrPath: string): string | null {
  const clean = urlOrPath.trim();
  if (!clean) return null;
  const marker = "/event-assets/";
  const idx = clean.indexOf(marker);
  if (idx === -1) return null;
  const after = clean.slice(idx + marker.length).split("?")[0];
  return after ? decodeURIComponent(after) : null;
}

async function authorizeVirtualEventStaff(eventId: string) {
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

  const { data: ev } = await admin
    .from("events")
    .select("id, event_type, certificate_template_url")
    .eq("id", eventId)
    .maybeSingle();

  if (!ev || ev.event_type !== "virtual") {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Custom e-certificates are available for Virtual Run events only." },
        { status: 400 }
      )
    };
  }

  return { ok: true as const, admin, event: ev };
}

export async function POST(req: NextRequest) {
  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const eventId = String(formData.get("eventId") ?? "").trim();
  const file = formData.get("file") as File | null;
  if (!eventId || !file) {
    return NextResponse.json(
      { error: "eventId and template image file are required." },
      { status: 400 }
    );
  }

  const auth = await authorizeVirtualEventStaff(eventId);
  if (!auth.ok) return auth.response;

  const ext = ALLOWED_TYPES.get(file.type);
  if (!ext) {
    return NextResponse.json(
      { error: "Please upload a PNG, JPG, or WebP image." },
      { status: 400 }
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Certificate template image must be 5 MB or smaller." },
      { status: 400 }
    );
  }

  const bytes = await file.arrayBuffer();
  const filePath = `certificates/${eventId}/${Date.now()}.${ext}`;

  const { error: uploadErr } = await auth.admin.storage
    .from("event-assets")
    .upload(filePath, Buffer.from(bytes), {
      contentType: file.type,
      cacheControl: "31536000",
      upsert: false
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: uploadErr.message || "Could not upload template image." },
      { status: 400 }
    );
  }

  const { data: pubData } = auth.admin.storage
    .from("event-assets")
    .getPublicUrl(filePath);
  const publicUrl = pubData.publicUrl;

  const { error: updErr } = await auth.admin
    .from("events")
    .update({
      certificate_template_url: publicUrl,
      updated_at: new Date().toISOString()
    })
    .eq("id", eventId);

  if (updErr) {
    await auth.admin.storage.from("event-assets").remove([filePath]).catch(() => null);
    return NextResponse.json(
      { error: updErr.message || "Could not save template URL." },
      { status: 400 }
    );
  }

  // Clean up previous template file under certificates/<eventId>/ (best-effort)
  if (auth.event.certificate_template_url) {
    const oldPath = extractEventAssetsPath(auth.event.certificate_template_url);
    if (oldPath && oldPath.startsWith(`certificates/${eventId}/`)) {
      await auth.admin.storage.from("event-assets").remove([oldPath]).catch(() => null);
    }
  }

  return NextResponse.json({
    ok: true,
    certificate_template_url: publicUrl
  });
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as {
    eventId?: string;
    certificate_layout?: unknown;
    removeTemplate?: boolean;
  } | null;

  const eventId = String(body?.eventId ?? "").trim();
  if (!eventId) {
    return NextResponse.json(
      { error: "eventId is required." },
      { status: 400 }
    );
  }

  const auth = await authorizeVirtualEventStaff(eventId);
  if (!auth.ok) return auth.response;

  const normalizedLayout = normalizeCertificateLayout(body?.certificate_layout);
  const patch: Record<string, unknown> = {
    certificate_layout: normalizedLayout,
    updated_at: new Date().toISOString()
  };

  if (body?.removeTemplate) {
    patch.certificate_template_url = null;
    if (auth.event.certificate_template_url) {
      const oldPath = extractEventAssetsPath(auth.event.certificate_template_url);
      if (oldPath && oldPath.startsWith(`certificates/${eventId}/`)) {
        await auth.admin.storage.from("event-assets").remove([oldPath]).catch(() => null);
      }
    }
  }

  const { error: updErr } = await auth.admin
    .from("events")
    .update(patch)
    .eq("id", eventId);

  if (updErr) {
    return NextResponse.json(
      { error: updErr.message || "Could not save certificate settings." },
      { status: 400 }
    );
  }

  return NextResponse.json({
    ok: true,
    certificate_template_url: body?.removeTemplate
      ? null
      : auth.event.certificate_template_url,
    certificate_layout: normalizedLayout
  });
}
