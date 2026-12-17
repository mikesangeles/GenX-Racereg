import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface SupabasePublicConfig {
  url: string;
  anonKey: string;
  urlPresent: boolean;
  urlValid: boolean;
  anonKeyPresent: boolean;
  configured: boolean;
}

export function sanitizeEnvValue(raw?: string): string {
  const trimmed = (raw ?? "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'") && trimmed.length >= 2)
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = sanitizeEnvValue(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = sanitizeEnvValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const urlPresent = url.length > 0;
  const urlValid = isValidHttpUrl(url);
  const anonKeyPresent = anonKey.length > 0;

  return {
    url,
    anonKey,
    urlPresent,
    urlValid,
    anonKeyPresent,
    configured: urlValid && anonKeyPresent
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicConfig().configured;
}

const noStoreFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store" });

let browserClient: SupabaseClient | null = null;

export function createBrowserSupabaseClient(): SupabaseClient | null {
  if (typeof window === "undefined") {
    return null;
  }

  const { configured, url, anonKey } = getSupabasePublicConfig();
  if (!configured) {
    return null;
  }

  if (!browserClient) {
    try {
      browserClient = createBrowserClient(url, anonKey, {
        global: {
          fetch: noStoreFetch
        }
      });
    } catch (err) {
      console.error(
        "[GenX-Racereg] Failed to initialize browser Supabase client:",
        err instanceof Error ? err.message : "Unknown error"
      );
      return null;
    }
  }
  return browserClient;
}
