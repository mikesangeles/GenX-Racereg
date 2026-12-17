import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig, sanitizeEnvValue } from "./client";

export function createAdminSupabaseClient(): SupabaseClient | null {
  const config = getSupabasePublicConfig();
  const serviceKey = sanitizeEnvValue(process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!config.urlValid || !serviceKey) {
    return null;
  }

  try {
    return createClient(config.url, serviceKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false
      }
    });
  } catch (err) {
    console.error(
      "[GenX-Racereg] Failed to initialize admin Supabase client:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return null;
  }
}
