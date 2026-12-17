import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "./client";

const noStoreFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store" });

export async function createServerSupabaseClient(): Promise<SupabaseClient | null> {
  const config = getSupabasePublicConfig();

  if (!config.configured) {
    if (config.urlPresent || config.anonKeyPresent) {
      console.warn(
        `[GenX-Racereg] Incomplete or invalid Supabase configuration (urlPresent=${config.urlPresent}, urlValid=${config.urlValid}, anonKeyPresent=${config.anonKeyPresent}). Falling back cleanly.`
      );
    }
    return null;
  }

  try {
    const cookieStore = await cookies();

    return createServerClient(config.url, config.anonKey, {
      global: {
        fetch: noStoreFetch
      },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(
          cookiesToSet: Array<{
            name: string;
            value: string;
            options?: Record<string, unknown>;
          }>
        ) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Safe no-op when called from a Server Component
          }
        }
      }
    });
  } catch (err) {
    console.error(
      "[GenX-Racereg] Failed to initialize server Supabase client:",
      err instanceof Error ? err.message : "Unknown error"
    );
    return null;
  }
}
