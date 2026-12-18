import { NextRequest, NextResponse } from "next/server";
import { sendDraftReviewNotificationEmail } from "@/lib/email";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();

  if (!supabase || !admin) {
    return NextResponse.json(
      { error: "Supabase is not configured. Running in Demo Mode." },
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
    eventId?: string;
    action?: "approve" | "request_changes";
    notes?: string;
  } | null;

  if (!body?.eventId || !body?.action) {
    return NextResponse.json(
      { error: "eventId and action are required." },
      { status: 400 }
    );
  }

  if (body.action === "request_changes" && !body.notes?.trim()) {
    return NextResponse.json(
      { error: "Please describe the changes you need." },
      { status: 400 }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const isSuperAdmin = profile?.role === "super_admin";
  if (!isSuperAdmin) {
    const { data: link } = await supabase
      .from("event_organizers")
      .select("event_id")
      .eq("event_id", body.eventId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!link) {
      return NextResponse.json(
        { error: "Forbidden. You are not assigned to this event." },
        { status: 403 }
      );
    }
  }

  const { data: event, error: evErr } = await admin
    .from("events")
    .select("id, title, slug, status")
    .eq("id", body.eventId)
    .maybeSingle();

  if (evErr || !event) {
    return NextResponse.json({ error: "Event not found." }, { status: 404 });
  }

  if (body.action === "approve") {
    const { error: updErr } = await admin
      .from("events")
      .update({ status: "published" })
      .eq("id", body.eventId);

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 400 });
    }

    await admin
      .from("onboarding_submissions")
      .update({ status: "published" })
      .eq("event_id", body.eventId);
  }

  await sendDraftReviewNotificationEmail({
    action: body.action,
    eventTitle: event.title as string,
    eventSlug: event.slug as string,
    organizerEmail: user.email || "organizer",
    notes: body.notes?.trim(),
    requestOrigin: req.nextUrl.origin
  }).catch(() => {
    // Non-blocking notification
  });

  return NextResponse.json({
    ok: true,
    status: body.action === "approve" ? "published" : event.status
  });
}
