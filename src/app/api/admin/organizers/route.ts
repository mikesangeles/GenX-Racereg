import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { OrganizerAccount } from "@/lib/types";

type AdminAuthResult =
  | { ok: false; error: NextResponse }
  | { ok: true; supabase: SupabaseClient };

async function assertSuperAdmin(): Promise<AdminAuthResult> {
  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return {
      ok: false,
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
      ok: false,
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
      ok: false,
      error: NextResponse.json(
        { error: "Forbidden. Super Admin access required." },
        { status: 403 }
      )
    };
  }

  return { ok: true, supabase };
}

export async function GET() {
  const auth = await assertSuperAdmin();
  if (!auth.ok) return auth.error;

  const client = auth.supabase;
  const [{ data: profiles, error: pErr }, { data: links, error: lErr }] =
    await Promise.all([
      client
        .from("profiles")
        .select("*")
        .eq("role", "organizer")
        .order("created_at", { ascending: false }),
      client.from("event_organizers").select("event_id, user_id")
    ]);

  if (pErr || lErr) {
    return NextResponse.json(
      { error: pErr?.message || lErr?.message || "Failed to list organizers." },
      { status: 500 }
    );
  }

  const organizers: OrganizerAccount[] = (profiles ?? []).map((p) => ({
    id: p.id as string,
    email: p.email as string,
    full_name: (p.full_name as string) || (p.email as string),
    role: "organizer",
    event_ids: (links ?? [])
      .filter((l) => l.user_id === p.id)
      .map((l) => l.event_id as string),
    created_at: p.created_at as string
  }));

  return NextResponse.json({ organizers });
}

export async function POST(req: Request) {
  const auth = await assertSuperAdmin();
  if (!auth.ok) return auth.error;

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is not set on the server. Add it in Vercel Project Settings to create organizer logins from /admin, or create the user in Supabase Auth Dashboard."
      },
      { status: 503 }
    );
  }

  let body: {
    full_name?: string;
    email?: string;
    password?: string;
    event_ids?: string[];
    must_change_password?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const fullName = (body.full_name ?? "").trim();
  const email = (body.email ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const eventIds = Array.isArray(body.event_ids) ? body.event_ids : [];
  const mustChangePassword = body.must_change_password !== false;

  if (!fullName || !email || password.length < 8) {
    return NextResponse.json(
      { error: "Full name, valid email, and password (8+ chars) are required." },
      { status: 400 }
    );
  }

  const { data: created, error: createErr } =
    await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: "organizer",
        must_change_password: mustChangePassword
      }
    });

  if (createErr || !created.user) {
    return NextResponse.json(
      { error: createErr?.message || "Failed to create organizer account." },
      { status: 400 }
    );
  }

  const userId = created.user.id;
  const { error: upsertErr } = await adminClient.from("profiles").upsert({
    id: userId,
    email,
    full_name: fullName,
    role: "organizer"
  });

  if (upsertErr) {
    return NextResponse.json(
      { error: upsertErr.message },
      { status: 500 }
    );
  }

  if (eventIds.length > 0) {
    const rows = eventIds.map((eventId) => ({
      event_id: eventId,
      user_id: userId
    }));
    const { error: assignErr } = await adminClient
      .from("event_organizers")
      .insert(rows);
    if (assignErr) {
      return NextResponse.json(
        { error: assignErr.message },
        { status: 500 }
      );
    }
  }

  const organizer: OrganizerAccount = {
    id: userId,
    email,
    full_name: fullName,
    role: "organizer",
    event_ids: eventIds,
    created_at: new Date().toISOString()
  };

  return NextResponse.json({ organizer }, { status: 201 });
}

export async function PATCH(req: Request) {
  const auth = await assertSuperAdmin();
  if (!auth.ok) return auth.error;

  const client = auth.supabase;
  let body: {
    user_id?: string;
    event_ids?: string[];
    new_password?: string;
    must_change_password?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const userId = (body.user_id ?? "").trim();
  if (!userId) {
    return NextResponse.json({ error: "user_id is required." }, { status: 400 });
  }

  if (typeof body.new_password === "string") {
    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      return NextResponse.json(
        {
          error:
            "SUPABASE_SERVICE_ROLE_KEY is not set on the server. Add it in Vercel Project Settings to reset organizer passwords."
        },
        { status: 503 }
      );
    }
    const nextPassword = body.new_password;
    if (nextPassword.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters." },
        { status: 400 }
      );
    }
    const { error: resetErr } = await adminClient.auth.admin.updateUserById(
      userId,
      {
        password: nextPassword,
        user_metadata: {
          must_change_password: body.must_change_password !== false
        }
      }
    );
    if (resetErr) {
      return NextResponse.json({ error: resetErr.message }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  const eventIds = Array.isArray(body.event_ids) ? body.event_ids : [];

  const { error: delErr } = await client
    .from("event_organizers")
    .delete()
    .eq("user_id", userId);
  if (delErr) {
    return NextResponse.json({ error: delErr.message }, { status: 500 });
  }

  if (eventIds.length > 0) {
    const { error: insErr } = await client.from("event_organizers").insert(
      eventIds.map((eventId) => ({
        event_id: eventId,
        user_id: userId
      }))
    );
    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }
  }

  const { data: profile, error: profErr } = await client
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (profErr || !profile) {
    return NextResponse.json(
      { error: profErr?.message || "Organizer profile not found." },
      { status: 404 }
    );
  }

  const organizer: OrganizerAccount = {
    id: profile.id as string,
    email: profile.email as string,
    full_name: (profile.full_name as string) || (profile.email as string),
    role: "organizer",
    event_ids: eventIds,
    created_at: profile.created_at as string
  };

  return NextResponse.json({ organizer });
}

export async function DELETE(req: Request) {
  const auth = await assertSuperAdmin();
  if (!auth.ok) return auth.error;

  const adminClient = createAdminSupabaseClient();
  if (!adminClient) {
    return NextResponse.json(
      {
        error:
          "SUPABASE_SERVICE_ROLE_KEY is not set on the server. Add it in Vercel Project Settings to remove organizer logins."
      },
      { status: 503 }
    );
  }

  const url = new URL(req.url);
  let userId = (url.searchParams.get("user_id") ?? "").trim();

  if (!userId) {
    try {
      const body = (await req.json()) as { user_id?: string };
      userId = (body.user_id ?? "").trim();
    } catch {
      // Ignore empty body
    }
  }

  if (!userId) {
    return NextResponse.json(
      { error: "user_id is required." },
      { status: 400 }
    );
  }

  const { data: profile, error: profErr } = await adminClient
    .from("profiles")
    .select("id, role")
    .eq("id", userId)
    .maybeSingle();

  if (profErr) {
    return NextResponse.json({ error: profErr.message }, { status: 500 });
  }
  if (profile?.role === "super_admin") {
    return NextResponse.json(
      { error: "Cannot delete a super_admin account." },
      { status: 403 }
    );
  }

  const { error: unassignErr } = await adminClient
    .from("event_organizers")
    .delete()
    .eq("user_id", userId);
  if (unassignErr) {
    return NextResponse.json({ error: unassignErr.message }, { status: 500 });
  }

  await adminClient
    .from("registrations")
    .update({ approved_by: null })
    .eq("approved_by", userId);

  await adminClient
    .from("registrations")
    .update({ kit_claimed_by: null })
    .eq("kit_claimed_by", userId);

  const { error: profDelErr } = await adminClient
    .from("profiles")
    .delete()
    .eq("id", userId);
  if (profDelErr) {
    return NextResponse.json({ error: profDelErr.message }, { status: 500 });
  }

  const { error: authDelErr } = await adminClient.auth.admin.deleteUser(userId);
  if (authDelErr) {
    return NextResponse.json({ error: authDelErr.message }, { status: 500 });
  }

  return NextResponse.json({ ok: true, deleted_user_id: userId });
}
