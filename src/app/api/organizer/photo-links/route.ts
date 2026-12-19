import { NextRequest, NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { cleanPhotoLinks } from "@/lib/types";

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
    photoLinks?: unknown;
  } | null;

  if (!body?.eventId) {
    return NextResponse.json({ error: "eventId is required." }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  if (profile?.role !== "super_admin") {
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

  const photoLinks = cleanPhotoLinks(body.photoLinks).slice(0, 10);
  const { error } = await admin
    .from("events")
    .update({ photo_links: photoLinks })
    .eq("id", body.eventId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, photoLinks });
}
