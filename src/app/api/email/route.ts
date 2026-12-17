import { NextResponse } from "next/server";
import { getRacePassByCode } from "@/lib/data-service";
import {
  getGmailConfig,
  sendRegistrationEmail,
  type EmailNotificationType
} from "@/lib/email";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface EmailRequestBody {
  type?: EmailNotificationType;
  registrationCode?: string;
  eventSlug?: string;
}

export async function POST(req: Request) {
  const gmail = getGmailConfig();
  if (!gmail.configured) {
    return NextResponse.json({
      ok: true,
      sent: false,
      skipped: true,
      reason: "Gmail SMTP not configured."
    });
  }

  const supabase = await createServerSupabaseClient();
  if (!supabase) {
    return NextResponse.json({
      ok: true,
      sent: false,
      skipped: true,
      reason: "Running in Demo Mode."
    });
  }

  let body: EmailRequestBody;
  try {
    body = (await req.json()) as EmailRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const type = body.type;
  const registrationCode = (body.registrationCode ?? "").trim().toUpperCase();
  const eventSlug = (body.eventSlug ?? "").trim() || undefined;

  if (
    !type ||
    !["submitted", "approved", "rejected"].includes(type) ||
    !registrationCode
  ) {
    return NextResponse.json(
      { error: "Valid type and registrationCode are required." },
      { status: 400 }
    );
  }

  const adminClient = createAdminSupabaseClient();

  if (type === "approved" || type === "rejected") {
    const authHeader = req.headers.get("authorization") || "";
    const bearerToken = authHeader.toLowerCase().startsWith("bearer ")
      ? authHeader.slice(7).trim()
      : "";

    const authClient = adminClient ?? supabase;
    const {
      data: { user }
    } = bearerToken
      ? await authClient.auth.getUser(bearerToken)
      : await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in again." },
        { status: 401 }
      );
    }

    if (adminClient) {
      const [{ data: profile }, { data: regRow }] = await Promise.all([
        adminClient
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle(),
        adminClient
          .from("registrations")
          .select("id, event_id")
          .eq("registration_code", registrationCode)
          .maybeSingle()
      ]);

      if (!regRow) {
        return NextResponse.json(
          { error: "Registration not found." },
          { status: 404 }
        );
      }

      const isSuperAdmin = profile?.role === "super_admin";
      if (!isSuperAdmin) {
        const { data: linkRow } = await adminClient
          .from("event_organizers")
          .select("id")
          .eq("event_id", regRow.event_id)
          .eq("user_id", user.id)
          .maybeSingle();

        if (!linkRow) {
          return NextResponse.json(
            { error: "Forbidden for this event." },
            { status: 403 }
          );
        }
      }
    } else {
      const { data: allowedRow } = await supabase
        .from("registrations")
        .select("id")
        .eq("registration_code", registrationCode)
        .maybeSingle();

      if (!allowedRow) {
        return NextResponse.json(
          { error: "Forbidden or registration not found." },
          { status: 403 }
        );
      }
    }
  }

  const pass = await getRacePassByCode(
    registrationCode,
    eventSlug,
    adminClient ?? supabase
  );
  if (!pass) {
    return NextResponse.json(
      { error: "Registration not found." },
      { status: 404 }
    );
  }

  try {
    const forwardedHost = req.headers.get("x-forwarded-host");
    const host = forwardedHost || req.headers.get("host");
    const proto =
      req.headers.get("x-forwarded-proto") ||
      (host?.includes("localhost") ? "http" : "https");
    const origin = host ? `${proto}://${host}` : new URL(req.url).origin;
    const result = await sendRegistrationEmail(type, pass, origin);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    console.error(
      "[GenX-Racereg] Failed sending Gmail notification:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      {
        ok: false,
        sent: false,
        error:
          err instanceof Error
            ? err.message
            : "Could not send confirmation email."
      },
      { status: 500 }
    );
  }
}
