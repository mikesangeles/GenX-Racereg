import { NextResponse } from "next/server";
import { getGmailConfig, sendPasswordResetEmail } from "@/lib/email";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  let body: { email?: string };
  try {
    body = (await req.json()) as { email?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const email = (body.email ?? "").trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  const adminClient = createAdminSupabaseClient();
  const gmail = getGmailConfig();

  if (!adminClient || !gmail.configured) {
    return NextResponse.json({ ok: true, fallback: true });
  }

  const { data, error } = await adminClient.auth.admin.generateLink({
    type: "recovery",
    email
  });

  if (error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("not found") || msg.includes("unable to find")) {
      return NextResponse.json(
        { error: "No organizer or admin account found for that email." },
        { status: 404 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const hashedToken = data.properties?.hashed_token;
  if (!hashedToken) {
    return NextResponse.json({ ok: true, fallback: true });
  }

  const forwardedHost = req.headers.get("x-forwarded-host");
  const host = forwardedHost || req.headers.get("host");
  const proto =
    req.headers.get("x-forwarded-proto") ||
    (host?.includes("localhost") ? "http" : "https");
  const origin = host ? `${proto}://${host}` : new URL(req.url).origin;

  try {
    await sendPasswordResetEmail(email, hashedToken, origin);
    return NextResponse.json({ ok: true, sent: true, mode: "gmail" });
  } catch (err) {
    console.error(
      "[GenX-Racereg] Failed sending password reset email:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Could not send password reset email."
      },
      { status: 500 }
    );
  }
}
