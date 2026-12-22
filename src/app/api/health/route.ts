import { NextResponse } from "next/server";
import { getGmailConfig } from "@/lib/email";
import {
  getSupabasePublicConfig,
  sanitizeEnvValue
} from "@/lib/supabase/client";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getSupabasePublicConfig();
  const serviceRolePresent =
    sanitizeEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY).length > 0;
  const emailCfg = getGmailConfig();
  const emailConfigured = emailCfg.configured;

  let urlHost: string | null = null;
  if (config.urlValid) {
    try {
      urlHost = new URL(config.url).host;
    } catch {
      urlHost = null;
    }
  }

  const envSummary = {
    url_present: config.urlPresent,
    url_valid: config.urlValid,
    url_host: urlHost,
    anon_key_present: config.anonKeyPresent,
    service_role_present: serviceRolePresent,
    email_configured: emailConfigured,
    email_provider: emailCfg.provider
  };

  if (!config.configured) {
    return NextResponse.json({
      ok: true,
      service: "GenX-Racereg",
      brand: "GEN-X RUNNING",
      mode: "demo",
      env: envSummary,
      db: {
        ok: false,
        published_events: 0,
        error:
          config.urlPresent || config.anonKeyPresent
            ? "Supabase env vars are incomplete or NEXT_PUBLIC_SUPABASE_URL is not a valid https:// URL."
            : "Supabase env vars not set (running in Demo Mode)."
      }
    });
  }

  try {
    const supabase = await createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json({
        ok: false,
        service: "GenX-Racereg",
        brand: "GEN-X RUNNING",
        mode: "supabase",
        env: envSummary,
        db: {
          ok: false,
          published_events: 0,
          error: "Could not initialize server Supabase client."
        }
      });
    }

    const { count, error, status } = await supabase
      .from("events")
      .select("id", { count: "exact" })
      .eq("status", "published")
      .limit(1);

    if (error) {
      return NextResponse.json({
        ok: false,
        service: "GenX-Racereg",
        brand: "GEN-X RUNNING",
        mode: "supabase",
        env: envSummary,
        db: {
          ok: false,
          published_events: 0,
          status,
          code: error.code ?? null,
          error: error.message || `Database error (HTTP ${status})`
        }
      });
    }

    return NextResponse.json({
      ok: true,
      service: "GenX-Racereg",
      brand: "GEN-X RUNNING",
      mode: "supabase",
      env: envSummary,
      db: {
        ok: true,
        published_events: count ?? 0,
        status,
        code: null,
        error: null
      }
    });
  } catch (err) {
    return NextResponse.json({
      ok: false,
      service: "GenX-Racereg",
      brand: "GEN-X RUNNING",
      mode: "supabase",
      env: envSummary,
      db: {
        ok: false,
        published_events: 0,
        error: err instanceof Error ? err.message : "Database check failed."
      }
    });
  }
}
