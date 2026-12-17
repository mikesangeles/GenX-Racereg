import { NextResponse } from "next/server";
import { getRacePassByCode } from "@/lib/data-service";
import {
  getGmailConfig,
  sendRegistrationEmail,
  type EmailNotificationType
} from "@/lib/email";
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

  if (type === "approved" || type === "rejected") {
    const {
      data: { user }
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    // Verify this authenticated user can manage the registration via RLS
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

  const pass = await getRacePassByCode(registrationCode, eventSlug, supabase);
  if (!pass) {
    return NextResponse.json(
      { error: "Registration not found." },
      { status: 404 }
    );
  }

  try {
    const origin = new URL(req.url).origin;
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
